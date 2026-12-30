"""Reproduce local inference and held-out MPPT model comparison.

Run after build_age, build_forecast, build_retention and both teacher scripts:
    python scripts/build_retention_models.py --teacher ../tabicl.npz --tabdpt ../tabdpt.npz

Baseline, fitted models and scores all use the same trace IDs and five blocks.
Models were compared on this benchmark. It is not a prospective evaluation.
"""

import argparse
import hashlib
import json
import os
import tempfile
from pathlib import Path

os.environ["OPENBLAS_NUM_THREADS"] = "1"
from build_forecast import (
    BLOCK,
    FOLDS,
    ROOT,
    EARLY,
    N,
    BINS_PER_HOUR,
    np,
    load,
    features,
    metrics,
    HistGradientBoostingRegressor,
    sklearn,
)
from build_retention import pack
import catboost
import lightgbm
from sklearn.metrics import r2_score, root_mean_squared_error


def enhanced(early, x):
    """Trends, detrended variation and fluctuations derived from the initial 24 h."""
    hour = early.reshape(-1, 24, BINS_PER_HOUR).mean(axis=-1)
    # Guard the divisor for a trace that has fallen to zero by 24 h.
    last = np.maximum(hour[:, -1], 0.001)
    r = 100 * hour / last[:, None]
    cols = [
        x,
        last,
        hour.max(axis=1),
        r[:, [1, 5, 11, 17, 20, 22]],
        r.max(axis=1),
        r.min(axis=1),
        (100 - r[:, 11]) - (r[:, 11] - r[:, 0]),
    ]
    for j in (4, 8, 12, 18, 24):
        h = r[:, -j:]
        t = np.arange(j) - (j - 1) / 2
        slope = (h @ t) / (t @ t)
        residual = h - slope[:, None] * t
        d = np.diff(h, axis=1)
        cols.extend(
            [slope, residual.std(axis=1), np.abs(d).mean(axis=1), np.abs(d).max(axis=1), d.std(axis=1)]
        )
    for j in (36, 72, 144):
        d = np.abs(np.diff(early[:, -j:], axis=1))
        avg, peak = d.mean(axis=1), d.max(axis=1)
        cols.extend([avg, peak, avg / last, peak / last, np.median(d, axis=1) / last])
    return np.column_stack(cols)


def cat_export(reg):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "cat.json"
        reg.save_model(str(path), format="json")
        model = json.loads(path.read_text())
    trees = []
    for tree in model["oblivious_trees"]:
        splits = []
        for split in tree["splits"]:
            assert split["split_type"] == "FloatFeature"
            splits.append([split["float_feature_index"], split["border"]])
        trees.append([splits, tree["leaf_values"]])
    scale, bias = model["scale_and_bias"]
    assert scale == 1 and len(bias) == 1
    return dict(kind="cat", trees=trees, intercept=bias[0], version=catboost.__version__)


def lgb_export(reg):
    def flatten(tree, nodes):
        if "leaf_value" in tree:
            nodes.append(tree["leaf_value"])
            return
        assert tree["decision_type"] == "<="
        branch = [tree["split_feature"], tree["threshold"], len(nodes) + 1]
        nodes.append(branch)
        flatten(tree["left_child"], nodes)
        branch.append(len(nodes))
        flatten(tree["right_child"], nodes)

    trees = []
    for tree in reg.booster_.dump_model()["tree_info"]:
        nodes = []
        flatten(tree["tree_structure"], nodes)
        trees.append(nodes)
    return dict(kind="lgb", trees=trees, intercept=0, version=lightgbm.__version__)


def scores(y, pred, naive):
    return dict(
        **metrics(y, pred, naive),
        rmse=round(root_mean_squared_error(y, pred), 4),
        r2=round(r2_score(y, pred), 8),
    )


def write(name, obj):
    payload = json.dumps(obj, allow_nan=False, separators=(",", ":")) + "\n"
    (ROOT / name).write_text(payload, encoding="utf-8")


def build(path, tabdpt):
    matrix = load(ROOT / "age")
    ids, ref, naive, base = features(matrix[:, :EARLY])
    early = matrix[ids, :EARLY]
    actual = 100 * matrix[ids, -1] / ref
    x = enhanced(early, base)
    end = base[:, 8]  # 24th hourly mean, percent of first hour
    mult = np.maximum(end, 10)
    groups = ids // BLOCK
    teachers = {
        "distill": dict(
            name="TabICLv2",
            source="https://huggingface.co/jingang/TabICL",
            license="https://opensource.org/license/bsd-3-clause",
            checkpoint="tabicl-regressor-v2-20260212.ckpt",
        ),
        "dpt": dict(
            name="TabDPT v1.3",
            source="https://huggingface.co/Layer6/TabDPT",
            license="https://www.apache.org/licenses/LICENSE-2.0",
            checkpoint="tabdpt1_3.safetensors",
        ),
    }
    targets = {}
    for key, source in [("distill", path), ("dpt", tabdpt)]:
        with np.load(source, allow_pickle=False) as result:
            assert np.array_equal(ids, result["ids"])
            labels = result["targets"]
        assert labels.shape == (FOLDS + 1, len(ids))
        for fold, row in enumerate(labels):
            assert np.array_equal(np.isfinite(row), groups != fold)
        teachers[key].update(scores(actual, labels[-1], naive))
        targets[key] = labels
    template = json.loads((ROOT / "forecast.json").read_text())
    prior = np.array([row for row in template["rows"] if row is not None])
    assert np.array_equal(ids, [i for i, row in enumerate(template["rows"]) if row])
    np.testing.assert_allclose(prior[:, 1], actual, atol=0.000051, rtol=0)
    baseline = json.loads((ROOT / "retention.json").read_text())
    common = {
        k: baseline[k]
        for k in ("source", "license", "n", "early", "binsPerHour", "samples", "minReference", "maxPce")
    }
    index = [
        dict(
            id="hist",
            name="Histogram gradient boosting",
            model="retention.json",
            validation="forecast.json",
            description="The original 80-tree model estimates the change from the last reading at 24 h.",
            **scores(actual, prior[:, 0], naive),
        )
    ]
    algorithms = [
        (
            "cat",
            "CatBoost",
            "200 symmetric trees estimate relative change from the final hourly mean. Huber loss reduces sensitivity to large errors.",
        ),
        (
            "lgb",
            "LightGBM",
            "100 trees estimate the change from the final hourly mean by minimizing absolute error.",
        ),
        (
            "distill",
            "TabICL distillation",
            "An 80-tree student uses 70% TabICLv2 predictions and 30% measurements as training targets. Only the student runs in the browser.",
        ),
        (
            "dpt",
            "TabDPT distillation",
            "An 80-tree student uses 70% TabDPT v1.3 predictions and 30% measurements as training targets. Only the student runs in the browser.",
        ),
    ]
    for key, name, description in algorithms:
        pred = np.full_like(actual, np.nan)
        rows = [None] * N
        folds = []
        student = key in teachers
        for fold in range(FOLDS + 1):
            train = groups != fold
            query = ~train if fold < FOLDS else train
            if key == "cat":
                target = np.clip((actual - end) / mult, -1, 1)
                reg = catboost.CatBoostRegressor(
                    iterations=200,
                    depth=5,
                    learning_rate=0.07,
                    l2_leaf_reg=3,
                    random_seed=42,
                    loss_function="Huber:delta=0.1",
                    thread_count=2,
                    verbose=False,
                    allow_writing_files=False,
                ).fit(x[train], target[train])
                raw = end[query] + mult[query] * reg.predict(x[query])
            elif key == "lgb":
                target = actual - end
                reg = lightgbm.LGBMRegressor(
                    n_estimators=100,
                    num_leaves=13,
                    learning_rate=0.05,
                    objective="mae",
                    n_jobs=1,
                    verbosity=-1,
                ).fit(x[train], target[train])
                raw = end[query] + reg.booster_.predict(x[query], num_threads=1)
            else:
                # No outer held-out trace supplies a label to the teacher or student.
                target = 0.7 * targets[key][fold, train] + 0.3 * actual[train] - naive[train]
                reg = HistGradientBoostingRegressor(
                    loss="absolute_error",
                    max_leaf_nodes=7,
                    max_iter=80,
                    random_state=333,
                    early_stopping=False,
                ).fit(x[train], target)
                raw = naive[query] + reg.predict(x[query])
            values = np.maximum(0, raw)
            if fold < FOLDS:
                pred[query] = values
                folds.append(
                    dict(
                        firstId=fold * BLOCK,
                        lastId=(fold + 1) * BLOCK - 1,
                        **scores(actual[query], values, naive[query]),
                    )
                )
        assert np.isfinite(pred).all() and len(values) == len(ids)
        for i, a, b, c, d in zip(ids, pred, actual, naive, ref):
            rows[int(i)] = [round(float(v), 4) for v in (a, b, c, d)]
        if key == "cat":
            state = cat_export(reg)
        elif key == "lgb":
            state = lgb_export(reg)
        else:
            state = dict(
                kind="distill",
                intercept=float(reg._baseline_prediction.item()),
                trees=[pack(tree) for (tree,) in reg._predictors],
                version=sklearn.__version__,
            )
        bounds = [x.min(axis=0).tolist(), x.max(axis=0).tolist()]
        signature = ",".join(str(round(p * 100000)) for p in values).encode()
        digest = hashlib.sha256(signature).hexdigest()
        extra = {"teacher": teachers[key]} if student else {}
        report = scores(actual, pred, naive)
        choice = dict(
            id=key,
            name=name,
            model=f"ret-{key}.json",
            validation=f"ret-{key}-validation.json",
            description=description,
            **report,
            **extra,
        )
        index.append(choice)
        print(name, report, digest, flush=True)
        write(
            choice["model"],
            dict(
                **common,
                name=name,
                changes="Atlas fitted this model to processed MPPT traces. " + description,
                bounds=bounds,
                **state,
                **extra,
            ),
        )
        write(
            choice["validation"],
            {
                **template,
                **report,
                **extra,
                "model": name,
                "description": description,
                "rows": rows,
                "folds": folds,
            },
        )
    write("ret-index.json", sorted(index, key=lambda row: row["mae"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--teacher", type=Path, required=True)
    parser.add_argument("--tabdpt", type=Path, required=True)
    args = parser.parse_args()
    build(args.teacher, args.tabdpt)
