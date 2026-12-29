"""Build the Atlas snapshot without transferring paper text or evidence excerpts."""

from pathlib import Path
import sys, csv, math, re, json, hashlib
from collections import Counter, defaultdict
from compositions import composition_fields
from stability import stability_fields
from perla_tests import export_tests
import pyarrow as pa
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data"
OUT.mkdir(exist_ok=True, parents=True)
HASH = "e722ded60e6162a47b00746c6215498dcf0ce9dd004703fd01ab560dfc213ba2"
BENCH = "f4302f916cd66ea8bfdba3427bcab340ff4696f6"


def clean(s):
    v = str(s or "").replace("\ufeff", "").strip()
    return (
        None
        if v.lower() in ("not_reported", "-", "unknown", "na", "nan", "n/a", "")
        else v
    )


def num(v, lo=0, hi=math.inf):
    try:
        x = float(v)
        return x if math.isfinite(x) and lo <= x <= hi else None
    except (ValueError, TypeError):
        return None


def boolval(v):
    return {"false": False, "true": True}.get(str(v).lower())


def doi(s):
    s = re.sub("^https?://(dx[.])?doi[.]org/", "", (clean(s) or "").lower())
    return s if re.fullmatch(r"10[.]\d{4,9}/\S+", s) else None


def arc(a):
    return {"nip": "n-i-p", "pin": "p-i-n"}.get(
        str(a).replace("-", "").lower(), "Other"
    )


def standard(r, entry=None):
    g = r.get
    j = lambda k: g("JV_" + k)
    p = lambda k: g("Perovskite_" + k)
    ff = num(j("default_FF"), 0, 1)
    dt = clean(g("Ref_publication_date"))
    spec = clean(j("light_spectra"))
    return dict(
        id="PDP-" + str(g("Ref_ID")),
        source="PDP",
        dataset="NOMAD" if entry else "PDP v1.0.1",
        source_id=entry or str(g("Ref_ID")),
        sample=clean(g("Ref_internal_sample_id")),
        **composition_fields(r),
        short=clean((p("composition_short_form") or "").replace("nan", "")),
        architecture=arc(g("Cell_architecture")),
        design=clean(g("Cell_architecture")),
        pce=num(j("default_PCE"), 0, 100),
        voc=num(j("default_Voc")),
        jsc=num(j("default_Jsc")),
        ff=round(ff * 100, 7) if ff is not None else None,
        gap=num(p("band_gap"), 0.01, 10),
        gap_basis=clean(p("band_gap_estimation_basis")),
        etl=clean(g("ETL_stack_sequence")),
        htl=clean(g("HTL_stack_sequence")),
        stack=clean(g("Cell_stack_sequence")),
        additives=clean(p("additives_compounds")),
        year=int(dt[:4]) if dt and dt[:4].isnumeric() else None,
        doi=doi(g("Ref_DOI_number")),
        author=clean(g("Ref_lead_author")),
        journal=clean(g("Ref_journal")),
        area=num(g("Cell_area_measured")),
        flexible=boolval(g("Cell_flexible")),
        semitransparent=boolval(g("Cell_semitransparent")),
        lead_free=boolval(p("composition_leadfree")),
        module=boolval(g("Module")),
        spectra="AM 1.5" if spec and spec.lower() == "am 1.5" else spec,
        intensity=num(j("light_intensity")),
        certified=boolval(j("certified_values")),
        scan=clean(j("default_PCE_scan_direction")),
        **stability_fields(r),
        linked=None,
        license="CC BY 4.0",
    )


def extra(e):
    a = e["archive"]
    assert a["metadata"]["license"] == "CC BY 4.0"
    ref = a["data"]["ref"]
    assert (
        not str(ref.get("extraction_method")).startswith("LLM")
        and ref.get("name_of_person_entering_the_data") != "LLM Extraction"
    )
    labels = {
        "cell": "Cell",
        "ref": "Ref",
        "perovskite": "Perovskite",
        "jv": "JV",
        "etl": "ETL",
        "htl": "HTL",
        "stability": "Stability",
    }
    return standard(
        {
            prefix + "_" + k: v
            for sect, prefix in labels.items()
            for k, v in a["data"].get(sect, {}).items()
        },
        e["entry_id"],
    )


def metric(o):
    fields = {}
    for m in o.get("metrics", []):
        n = re.sub("[^a-zη]", "", m["name"].lower())
        v = num(m.get("value_number"))
        unit = (m.get("unit") or "").lower().replace(" ", "")
        if v is None:
            continue
        if n in ("voc", "opencircuitvoltage") and unit in ("mv", "v"):
            fields["voc"] = v / 1000 if unit == "mv" else v
        if (
            n in ("jsc", "shortcircuitcurrentdensity")
            and unit.startswith("ma")
            and "cm" in unit
        ):
            fields["jsc"] = v
        if n in ("pce", "efficiency", "powerconversionefficiency", "η") and unit in (
            "%",
            "",
        ):
            fields["pce"] = num(v, 0, 100)
        if n in ("ff", "fillfactor") and unit in ("%", ""):
            fields["ff"] = num(round(v * 100, 6) if not unit and v <= 1 else v, 0, 100)
        if (
            n in ("illuminationintensity", "lightintensity")
            and unit.startswith("mw")
            and "cm" in unit
        ):
            fields["intensity"] = v
    return fields


def formula(v):
    if not v:
        return None
    v = v.replace("neat ", "").replace(
        "mixed halide (CH3NH3PbI3 -xClx) perovskite precursor", "CH3NH3PbI3-xClx"
    )
    v = v.split(" perovskite layer,")[0]
    if v.lower() in ("perovskite", "perovskite layer", "perovskite film"):
        return None
    if re.search("[a-z]{4}", v):
        return v if len(v) < 66 else None
    return re.sub(r"[{}\s_]", "", v).replace("CH3NH3", "MA")


def benchmark(folder, meta, counts):
    for i, paper in enumerate(
        json.loads((folder / "release.json").read_text())["papers"], 1
    ):
        paperdoi = paper["paper_id"].replace("--", "/", 1).lower()
        d = json.loads((folder / paper["path"] / "ground_truth.json").read_text())
        digest = hashlib.sha256(
            (
                json.dumps(d, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
                + "\n"
            ).encode()
        ).hexdigest()
        assert digest == paper["ground_truth_sha256"]
        families = {f["family_id"]: f for f in d["device_families"]}
        for j, dev in enumerate(d["individual_devices"], 1):
            counts["reviewed_input"] += 1
            f = families.get(dev["family_id"])
            if not f:
                counts["unassigned"] += 1
                continue
            design = f.get("architecture") or ""
            if (
                "bulk heterojunction organic" in design
                or "single-junction crystalline silicon" in design
            ):
                counts["controls"] += 1
                continue
            obs = [
                o
                for o in d["performance_observations"]
                if o["device_id"] == dev["device_id"]
                and o["measurement_type"] in ("jv_scan", "certified_measurement")
            ]

            # One observation, never a best-of-column composite.
            def rank(o):
                m = metric(o)
                return (
                    "pce" in m,
                    o["measurement_type"] == "jv_scan",
                    o["scan_direction"] == "reverse",
                    len(m),
                )

            o = max(obs, key=rank, default={})
            m = metric(o)
            if not m.keys() & {"pce", "jsc", "voc", "ff"}:
                counts["no_jv"] += 1
                continue

            def material(role):
                return clean(
                    " | ".join(
                        dict.fromkeys(
                            l.get("material") or ""
                            for l in f["layers"]
                            if l["role"] == role
                        )
                    )
                )

            gaps = {
                prop["value_number"]
                for a in f["absorbers"]
                for prop in a["properties"]
                if prop["unit"] == "eV"
                and prop["value_number"]
                and (
                    "gap" in prop["name"].lower()
                    or "Optical Eg".lower() == prop["name"].lower()
                )
            }
            forms = [
                formula((a.get("formula") or {}).get("raw_value"))
                for a in f["absorbers"]
            ]
            comp = " | ".join(dict.fromkeys(x for x in forms if x)) or formula(
                material("absorber")
            )
            r = standard({})
            r.update(
                id=f"PERLA-{i:02}-{j:03}",
                source="PERLA",
                dataset="PERLA Extract v2",
                source_id=dev["device_id"],
                sample=o.get("observation_id"),
                composition=comp,
                composition_raw=" | ".join(
                    dict.fromkeys(
                        a["formula"]["raw_value"]
                        for a in f["absorbers"]
                        if (a.get("formula") or {}).get("raw_value")
                    )
                )
                or material("absorber"),
                composition_note=(
                    "No absorber specified for this device in the PERLA reference set."
                    if not comp
                    else (
                        "Descriptive label only. The reference set does not specify exact ratios."
                        if comp
                        in ("Caesium formamidinium perovskite", "1D/3D perovskite")
                        else (
                            "Reported halide coefficients total 1. No factor of 3 was added."
                            if comp == "Cs0.25FA0.75PbI0.8Br0.2"
                            else None
                        )
                    )
                ),
                architecture=arc(f["polarity"]),
                design="Tandem" if "tandem" in design else clean(f["polarity"]),
                module=True if "module" in design else None,
                scan=clean(o.get("scan_direction")),
                certified=(
                    True
                    if o.get("measurement_type") == "certified_measurement"
                    else None
                ),
                stack=clean(f["full_stack_raw"]),
                etl=material("electron_transport_layer"),
                htl=material("hole_transport_layer"),
                doi=paperdoi,
                gap=next(iter(gaps)) if len(gaps) == 1 else None,
                gap_basis="PERLA absorber" if len(gaps) == 1 else None,
                license="PERLA Extract · MIT repository",
                **m,
            )
            for k in ("author", "journal", "year"):
                r[k] = meta.get(paperdoi, {}).get(k)
            yield r


def build(cache):
    path = cache / "historical/raw.csv"
    assert hashlib.sha256(path.read_bytes()).hexdigest() == HASH
    with path.open(encoding="utf-8-sig") as fp:
        rows = [standard(r) for r in csv.DictReader(fp)]
    assert len(rows) == 42443
    counts = Counter()
    for name in ("extras", "missing"):
        j = json.loads((cache / "work" / "v1.1" / name).read_text())
        assert len(j["data"]) == j["pagination"]["total"]
        rows.extend(extra(e) for e in j["data"])
    bydoi = defaultdict(list)
    for r in rows:
        if r["doi"]:
            bydoi[r["doi"]].append(r)
    meta = json.loads((cache / "work/crossref.json").read_text())
    for r in benchmark(cache / "perlaBench", meta, counts):
        candidates = bydoi[r["doi"]]
        keys = ("pce", "voc", "jsc", "ff")
        matched = [
            s
            for s in candidates
            if all(
                r[k] != None and s[k] != None and abs(r[k] - s[k]) < 1.0e-6
                for k in keys
            )
            and (
                r["architecture"] == s["architecture"]
                or "Other" in (r["architecture"], s["architecture"])
            )
        ]
        if len(matched) == 1 and not matched[0]["linked"]:
            matched[0]["linked"] = r["id"] + " / " + r["source_id"]
            counts["linked"] += 1
        else:
            rows.append(r)
    assert len({r["id"] for r in rows}) == len(rows)
    # Split the display categories after matching to preserve the v1.0 link rule.
    for r in rows:
        if r["architecture"] == "Other" and r["design"] is None:
            r["architecture"] = "Unspecified"
    table = pa.Table.from_pylist(rows)
    table = table.set_column(
        table.schema.get_field_index("year"),
        "year",
        pa.array([r["year"] for r in rows], type=pa.int32()),
    )
    table = table.replace_schema_metadata(
        {
            "title": "Perovskite Atlas 1.1",
            "sources": "Jacobsson et al. 10.1038/s41560-021-00941-3 / 10.5281/zenodo.5837035, NOMAD CC BY 4.0. Shabih et al. 10.48550/arXiv.2601.17807, perla-extract "
            + BENCH,
            "units": "pce and ff %, voc V, jsc mA/cm2, gap eV, area cm2, intensity mW/cm2, t80 duration t95 ts80 te80 h, temperature deg C, humidity %",
            "changes": "Selected fields, units, identifiers, scan selection and duplicate linking by TMM Group. See https://github.com/TMM-Group/Perovskite-Atlas",
        }
    )
    out = OUT / "atlas-v1.parquet"
    pq.write_table(table, out, compression="snappy", write_statistics=True)
    checkpoints = OUT / "perla-stability.csv"
    n = export_tests(cache / "perlaBench", checkpoints)
    assert n == 208
    manifest = {
        "perla_stability": {
            "file": checkpoints.name,
            "checkpoints": n,
            "sha256": hashlib.sha256(checkpoints.read_bytes()).hexdigest(),
        },
        "version": "1.1.0",
        "accessed": "2026-12-30",
        "coverage": {
            "stability_measured": sum(r["stability"] is True for r in rows),
            "measured_with_t80": sum(
                r["stability"] is True and r["t80"] is not None for r in rows
            ),
            "measured_with_t95": sum(
                r["stability"] is True and r["t95"] is not None for r in rows
            ),
            "measured_with_duration": sum(
                r["stability"] is True and r["duration"] is not None for r in rows
            ),
            "missing_composition": sum(not r["composition"] for r in rows),
        },
        "records": len(rows),
        "publications": len(set(r["doi"] for r in rows if r["doi"])),
        "datasets": dict(Counter(r["dataset"] for r in rows)),
        "perla_audit": dict(counts),
        "columns": table.column_names,
        "bytes": out.stat().st_size,
        "sha256": hashlib.sha256(out.read_bytes()).hexdigest(),
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(manifest)


if __name__ == "__main__":
    build(Path(sys.argv[1]))
