"""PCE models with paper-level validation and a compact browser export.

Run after build_design.py. Pass the checksum-pinned historical/raw.csv or use
the original archive. The public Parquet file alone lacks fabrication fields.
"""

from build_design import (
    ROOT,
    KEYS,
    GroupKFold,
    pd,
    np,
    argparse,
    json,
    hashlib,
    Path,
    cohort,
    r2_score,
    mean_absolute_error,
    root_mean_squared_error,
)
from fetch_sources import PDP_SHA, PDP_URL
import re
import tempfile
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from catboost import CatBoostRegressor
from lightgbm import LGBMRegressor

FILES = ROOT / "public/curves"
SOURCE = ROOT / "public/data/atlas-v1.parquet"
# Each numeric feature has a dedicated missing code. In multi-step procedures
# only a single unambiguous scalar in the final step is accepted.
NUM = {
    "area": ("Active area", "cm²", 0.0002, 1063),
    "gap": ("Band gap", "eV", 1.16, 3.1),
    "thickness": ("Absorber thickness", "nm", 20, 40000),
    "temperature": ("Annealing temperature", "°C", 10, 550),
    "time": ("Annealing time", "min", 0, 780),
}
CAT = {
    "substrate": "Substrate",
    "contact": "Back contact",
    "deposition": "Deposition",
    "solvent": "Solvent",
    "air": "Deposition atmosphere",
    "quench": "Quenching medium",
    "additives": "Absorber additives",
    "etlAdd": "ETL additives",
    "htlAdd": "HTL additives",
}
ARCHIVE = {
    "Ref_ID": "source_id",
    "Substrate_stack_sequence": "substrate",
    "Backcontact_stack_sequence": "contact",
    "ETL_additives_compounds": "etlAdd",
    "HTL_additives_compounds": "htlAdd",
    "Perovskite_thickness": "thickness",
    "Perovskite_deposition_procedure": "deposition",
    "Perovskite_deposition_solvents": "solvent",
    "Perovskite_deposition_quenching_media": "quench",
    "Perovskite_deposition_synthesis_atmosphere": "air",
    "Perovskite_deposition_thermal_annealing_temperature": "temperature",
    "Perovskite_deposition_thermal_annealing_time": "time",
}
TOKENS = {
    "composition": [
        "FA",
        "MA",
        "Sn",
        "Pb",
        "Br",
        "Cl",
        "Cs",
        "I",
        "Rb",
        "Ag",
        "Sb",
        "Ge",
        "Bi",
        "SCN",
        "BA",
        "PEA",
    ],
    "etl": [
        "TiO2",
        "PCBM",
        "C60",
        "SnO2",
        "ZnO",
        "BCP",
        "LiF",
        "-c",
        "-np",
        "-mp",
        " | ",
        "SAM",
        "MgO",
        "Al2O3",
    ],
    "htl": ["Spiro", "PEDOT", "PTAA", "NiO", "P3HT", "Cu", " | ", "MeO", "SAM", "MoO3"],
}


def read(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != PDP_SHA:
        raise ValueError("Expected PDP 1.0.1 from " + PDP_URL)
    raw = pd.read_csv(source, usecols=list(ARCHIVE), dtype=str).rename(columns=ARCHIVE)
    data = cohort(SOURCE, ["source_id", "area", "gap", "additives"])
    data = data.merge(raw, on="source_id", how="left", validate="1:1", indicator=True)
    assert data._merge.eq("both").all()
    for k in CAT:
        data[k] = data[k].fillna("").str.strip().replace("Unknown", "")
    for k in NUM:
        if k not in ("area", "gap"):
            v = data[k].str.split(">>").str[-1].str.strip()
            data[k] = pd.to_numeric(v.where(v.str.fullmatch(r"\d+\.?\d*")), errors="coerce")
        assert data[k].dropna().between(*NUM[k][2:]).all(), k
    return data


def schema(train):
    # The one-hot vocabulary is learned independently on each fold.
    vocab = {}
    for k in KEYS + list(CAT):
        freq = train.loc[train[k].ne(""), k].value_counts()
        vocab[k] = list(freq[freq >= 12].head(50 if k in KEYS else 24).index)
    return [
        *[(k, "has", t) for k, v in TOKENS.items() for t in v],
        *[(k, "eq", t) for k, vs in vocab.items() for t in vs],
        *[(k, "num", "") for k in NUM],
    ], vocab


def encode(frame, features):
    def column(k, op, t):
        if op == "has":
            return frame[k].str.contains(t, regex=False)
        if op == "eq":
            return frame[k].eq(t)
        return pd.to_numeric(frame[k], errors="coerce").fillna(-1)

    return np.column_stack([column(*item) for item in features]).astype(np.float32)


def fit(kind, x, y):
    if kind == "cat":
        model = CatBoostRegressor(
            iterations=285,
            depth=6,
            learning_rate=0.115,
            loss_function="Huber:delta=2.5",
            random_seed=21,
            verbose=False,
            allow_writing_files=False,
            thread_count=3,
            l2_leaf_reg=5,
        )
    elif kind == "lgb":
        model = LGBMRegressor(
            n_estimators=190,
            objective="regression_l1",
            num_leaves=18,
            min_child_samples=40,
            reg_lambda=5,
            learning_rate=0.08,
            n_jobs=2,
            verbosity=-1,
            random_state=21,
        )
    elif kind == "ridge":
        model = make_pipeline(StandardScaler(), Ridge(alpha=700, solver="cholesky"))
    else:
        raise ValueError(kind)
    return model.fit(x, y)


def dump(model, kind, x):
    # Normalize both tree formats to nodes [index, cut, left, right].
    # Oblivious CatBoost trees are represented by splits and leaf arrays.
    if kind == "cat":
        with tempfile.TemporaryDirectory() as t:
            p = Path(t) / "model.json"
            model.save_model(str(p), format="json")
            raw = json.loads(p.read_text())
        scale, bias = raw["scale_and_bias"]
        trees = []
        v = np.full(len(x), bias[0], dtype=float)
        for tr in raw["oblivious_trees"]:
            splits = [[s["float_feature_index"], s["border"]] for s in tr["splits"]]
            leaves = [round(a * scale, 10) for a in tr["leaf_values"]]
            ix = sum((x[:, k] > cut).astype(int) << j for j, (k, cut) in enumerate(splits))
            v += np.array(leaves)[ix]
            trees.append([splits, leaves])
        out = dict(bias=bias[0], oblivious=trees)
    elif kind == "lgb":

        def node(nd):
            if "leaf_value" in nd:
                return round(nd["leaf_value"], 10)
            assert nd["decision_type"] == "<="
            return [
                nd["split_feature"],
                nd["threshold"],
                node(nd["left_child"]),
                node(nd["right_child"]),
            ]

        def walk(nd, ix):
            if isinstance(nd, float):
                v[ix] += nd
            else:
                k, c, l, r = nd
                mask = x[ix, k].astype(float) <= c
                walk(l, ix[mask])
                walk(r, ix[~mask])

        trees = [node(t["tree_structure"]) for t in model.booster_.dump_model()["tree_info"]]
        v = np.zeros(len(x))
        for tr in trees:
            walk(tr, np.arange(len(x)))
        out = dict(bias=0, trees=trees)
    else:
        scl, linear = model[0], model[1]
        weights = linear.coef_ / scl.scale_
        bias = float(linear.intercept_ - scl.mean_ @ weights)
        v = bias + x @ weights
        out = dict(bias=bias, weights=weights.tolist())
    ref = model.predict(x)
    assert np.max(abs(v - ref)) < 0.00015, (kind, np.max(abs(v - ref)))
    return out


def write(name, body):
    (FILES / name).write_text(
        json.dumps(body, allow_nan=False, separators=(",", ":"), ensure_ascii=False) + "\n"
    )


def main(path):
    d = read(path)
    y = d.pce.to_numpy()
    old = json.loads((FILES / "design.json").read_text())
    held = json.loads((FILES / "design-parity.json").read_text())
    assert old["dataSha256"] == hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    indices = old["designs"]
    # Same ordering as the stable design links in v1.3.
    keyframe = pd.DataFrame(indices)[KEYS]
    keys = pd.MultiIndex.from_frame(keyframe)

    spec, vocab = schema(d)
    columns = [dict(key=k, label=a, unit=u, low=lo, high=hi) for k, (a, u, lo, hi) in NUM.items()]
    columns.extend(dict(key=k, label=v, options=vocab[k]) for k, v in CAT.items())
    # These presets are for interactive use only. They never enter validation.
    # Pick one actual device for each stack, without using its PCE. Prefer
    # records with many reported inputs and common values for that stack.
    fields = list(NUM) + list(CAT)
    profile = d[KEYS + fields].copy()
    for k in CAT:
        profile[k] = profile[k].where(profile[k].isin(vocab[k]), "")
    group = profile.groupby(KEYS)
    score = np.zeros(len(d))
    for k in NUM:
        rank = group[k].rank(pct=True)
        score += (1.0 - abs(rank - 0.5)).fillna(0.0).to_numpy()
    for k in CAT:
        support = profile.groupby(KEYS + [k])[k].transform("size") / group[k].transform("size")
        score += np.where(profile[k].ne(""), 0.5 + 0.5 * support, 0.0)
    selected = profile.assign(score=score).groupby(KEYS).score.idxmax().reindex(keys)
    source_rows = d.loc[selected, ["source_id", "doi"]]
    refs = [{"id": "PDP-" + a, "doi": b} for a, b in source_rows.itertuples(index=False, name=None)]
    presets = profile.loc[selected, fields].fillna("")
    assert len(presets) == len(keys)
    assert pd.MultiIndex.from_frame(d.loc[selected, KEYS]).equals(keys)
    common = {key: old[key] for key in ["source", "license", "dataSha256", "records", "papers"]}
    common.update(
        archiveSha256=PDP_SHA,
        changes="Atlas matched process fields by PDP ID, fitted models and computed held-out predictions.",
    )
    write(
        "pce-inputs.json",
        dict(**common, fields=columns, presets=presets.values.tolist(), refs=refs, features=spec),
    )
    configs = [
        (
            "cat",
            "CatBoost",
            "Symmetric boosted trees with Huber loss reduce the influence of large errors.",
        ),
        ("lgb", "LightGBM", "Boosted trees trained to minimize absolute error."),
        (
            "ridge",
            "Ridge + process",
            "A regularized linear model with standardized material and process features.",
        ),
    ]
    predictions = {kind: np.full(len(y), np.nan) for kind, _, _ in configs}
    measured, base, folds = np.array(held["points"]).T
    assert np.array_equal(measured, y)
    for i, (train, test) in enumerate(GroupKFold(5).split(d, y, d.doi), 1):
        assert set(d.doi.iloc[train]).isdisjoint(d.doi.iloc[test]) and (folds[test] == i).all()
        x = encode(d, schema(d.iloc[train])[0])
        for kind, _, _ in configs:
            predictions[kind][test] = fit(kind, x[train], y[train]).predict(x[test])
        print("fold", i, flush=True)
    choices = []
    x = encode(d, spec)
    presets.index = keyframe.index
    samples = pd.concat([keyframe, presets], axis=1)
    for kind, name, desc in configs + [
        (
            "base",
            "Ridge · stack only",
            "The original four-field model with pairwise material interactions. It ignores all process settings.",
        )
    ]:
        pred = base if kind == "base" else predictions[kind]
        assert np.isfinite(pred).all()
        m = dict(
            id=kind,
            name=name,
            n=len(y),
            mae=round(float(mean_absolute_error(y, pred)), 6),
            rmse=round(float(root_mean_squared_error(y, pred)), 6),
            r2=round(float(r2_score(y, pred)), 6),
            model="pce-" + kind + ".json" if kind != "base" else "design.json",
            validation="pce-" + kind + "-oof.json" if kind != "base" else "design-parity.json",
            description=desc,
        )
        print(m, flush=True)
        choices.append(m)
        if kind == "base":
            continue
        trained = fit(kind, x, y)
        body = dump(trained, kind, x)
        table = d[KEYS + ["doi"]].assign(pred=pred).groupby(KEYS + ["doi"]).pred.mean()
        summary = table.groupby(level=KEYS).mean().reindex(keys).round(3).to_list()
        expected = trained.predict(encode(samples, spec)).round(6).tolist()
        write(
            m["model"],
            dict(
                **common, **m, **body, estimates=summary, presetChecks=expected, inputs="pce-inputs.json"
            ),
        )
        write(
            m["validation"],
            dict(
                **common,
                **m,
                columns=held["columns"],
                points=[[v, round(float(z), 4), int(f)] for v, z, f in zip(y, pred, folds)],
            ),
        )
    add_blend(choices)


def add_blend(choices):
    # Fixed equal weights. Combining the two sets of predictions never uses
    # the outcome of an individual validation device to choose its weight.
    def get(name):
        return json.loads((FILES / name).read_text())

    cat, lgb = (get("pce-" + key + ".json") for key in ["cat", "lgb"])
    p, q = (np.array(get(m["validation"])["points"]) for m in (cat, lgb))
    assert np.array_equal(p[:, [0, 2]], q[:, [0, 2]])
    values = (p + q) / 2
    y, z, _ = values.T
    entry = dict(
        id="blend",
        name="Tree ensemble",
        n=len(z),
        model="pce-blend.json",
        validation="pce-blend-oof.json",
        description="Equal-weight average of CatBoost and LightGBM with fabrication inputs.",
        mae=round(float(mean_absolute_error(y, z)), 6),
        rmse=round(float(root_mean_squared_error(y, z)), 6),
        r2=round(float(r2_score(y, z)), 6),
    )
    common = {
        k: cat[k]
        for k in ["source", "license", "dataSha256", "records", "papers", "archiveSha256", "changes"]
    }
    both = {
        k: ((np.array(cat[k]) + np.array(lgb[k])) / 2).round(7).tolist()
        for k in ("estimates", "presetChecks")
    }
    write(
        entry["model"],
        dict(
            **common,
            **entry,
            **both,
            bias=cat["bias"] + lgb["bias"],
            oblivious=cat["oblivious"],
            trees=lgb["trees"],
            factor=0.5,
            inputs="pce-inputs.json",
        ),
    )
    write(
        entry["validation"],
        dict(
            **common,
            **entry,
            columns=["measuredPCE", "predictedPCE", "fold"],
            points=[[obs, round(float(pred), 5), int(fold)] for obs, pred, fold in values],
        ),
    )
    write("pce-index.json", sorted(choices + [entry], key=lambda r: r["mae"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Path to historical/raw.csv")
    main(parser.parse_args().archive)
