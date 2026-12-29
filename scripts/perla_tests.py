"""Export selected structured facts from PERLA v2, independent of Atlas devices.

The unique observation key is (doi, test_id, checkpoint_id). A checkpoint can
be qualitative, a baseline, a timed reading, an interval or a reported lifetime.
Empty cells mean no value was normalized. No endpoints are interpolated.
Source IDs are scoped to their paper and are never mapped to Atlas IDs.
"""

import csv
import hashlib
import json
import re
from pathlib import Path

RELEASE_SHA = "f42515a15a6d4a4f0bbe9eea9728abf6cb52d2c881ead54e138929bd8242d538"
SOURCE = (
    "https://github.com/lamalab-org/perla-extract/tree/"
    "f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2/"
)
FIELDS = """doi test_id checkpoint_id link_status source_family_id source_device_id organic_cell_control
time_kind time_h time_qualifier bending_cycles
t80_h t80_qualifier t50_h t50_qualifier t50_followup_h t50_followup_qualifier
t84_h extrapolated_t90_h extrapolated_t90_qualifier
pce_retention_pct retention_qualifier retention_reference retention_kind
initial_pce_pct pce_pct voc_V jsc_mA_cm2 ff_pct
temperature_C temperature_qualifier temperature_plus_minus_C
humidity_pct humidity_qualifier humidity_plus_minus_pct humidity_max_pct
irradiance_mW_cm2 readout_irradiance_mW_cm2 illumination_suns illumination_qualifier atmosphere encapsulated
source release citation source_url""".split()
HOURS = {"d": 24, "days": 24, "h": 1, "hours": 1, "min": 1 / 60, "s": 1 / 3600}
RETENTION = {
    "retained initial pce",
    "pce retention",
    "initial pce retained",
    "pce retained relative to initial value",
    "initial pce retention",
    "pce retention rate",
    "initial-pce retention",
    "retained original pce",
    "retained initial efficiency",
    "average pce retention rate",
    "initial-efficiency retention",
    "retained maximum pce",
    "average pce retained",
    "retained pce threshold",
    "fraction of initial pce maintained",
    "retained pce",
    "retained efficiency",
}
PERFORMANCE = {
    "pce": "pce_pct",
    "η": "pce_pct",
    "pce after mpp tracking": "pce_pct",
    "initial pce": "initial_pce_pct",
    "pce at test start": "initial_pce_pct",
    "initial efficiency": "initial_pce_pct",
    "voc": "voc_V",
    "jsc": "jsc_mA_cm2",
    "ff": "ff_pct",
}
TEMP = {
    "temperature",
    "thermal stress temperature",
    "averaged temperature",
    "hot-plate temperature",
    "heating temperature",
    "aging temperature",
    "thermal aging temperature",
    "photostability temperature",
    "average temperature",
    "continuous-heating temperature",
    "device temperature",
    "temperature condition",
}


def _safe(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def _quantity(metric):
    """Honor qualifiers even if the source also provides a numeric value."""
    raw = metric["raw_value"].strip().lower()
    if raw == "not reached":
        return None, "not_reached"
    qualifier = "reported"
    for pattern, kind in (
        (r"^(?:>|more than|over|above)", "gt"),
        (r"^(?:<|less than|below)", "lt"),
        (r"^(?:first\s+)?(?:[≈~∼]|around|about|approximately|ca\.)", "approx"),
    ):
        if re.search(pattern, raw):
            qualifier = kind
            break
    value = metric["value_number"]
    if value is None:
        # Only accept single positive scalar values from the reviewed release.
        numbers = re.findall(r"\d+(?:\.\d+)?", raw)
        if len(numbers) != 1:
            return None, None
        value = float(numbers[0])
    return value, qualifier


def _time(row, metric):
    name = metric["name"].lower()
    raw = metric["raw_value"].lower()
    row["time_kind"] = re.sub(r"[^a-z0-9]+", "_", name)
    if raw in ("fresh", "initial"):
        row["time_kind"] = "baseline"
    elif metric["unit"] == "cycles":
        row["bending_cycles"] = metric["value_number"]
    elif metric["unit"] in HOURS:
        value, qualifier = _quantity(metric)
        if value is not None:
            hours = round(value * HOURS[metric["unit"]], 10)
            row.update(time_h=hours, time_qualifier=qualifier)
            if "t80" in name.replace(" ", ""):
                row.update(t80_h=hours, t80_qualifier=qualifier)


def _outcome(row, metric):
    name = metric["name"].lower()
    raw = metric["raw_value"].lower()
    value, qualifier = _quantity(metric)
    if name in ("t80", "t50"):
        row[name + "_h"] = value
        row[name + "_qualifier"] = qualifier
    elif name == "measurement time for unreached t50":
        row.update(t50_followup_h=value, t50_followup_qualifier=qualifier)
    elif name == "t84":
        row["t84_h"] = value
    elif name == "linearly extrapolated t90":
        row.update(extrapolated_t90_h=value, extrapolated_t90_qualifier=qualifier)
    elif name in RETENTION and value is not None:
        text = name + " " + raw
        reference = "unspecified"
        if "peak" in text or "maximum" in text:
            reference = "peak"
        elif "initial" in text or "original" in text:
            reference = "initial"
        kind = (
            "threshold"
            if "threshold" in name
            else "average" if "average" in name else "reported"
        )
        row.update(
            pce_retention_pct=value,
            retention_qualifier=qualifier,
            retention_reference=reference,
            retention_kind=kind,
        )
    elif name in PERFORMANCE and value is not None:
        if name == "ff" and not metric["unit"]:
            value = round(value * 100, 8)
        row[PERFORMANCE[name]] = value


def _condition(row, metric):
    name = metric["name"].lower()
    raw = metric["raw_value"].lower()
    unit = (metric["unit"] or "").lower()
    value, qualifier = _quantity(metric)
    if name in TEMP or name in ("relative humidity", "humidity"):
        temp = name in TEMP
        label = "temperature" if temp else "humidity"
        suffix = "_C" if temp else "_pct"
        if temp and "room temperature" in raw:
            row["temperature_qualifier"] = "room_temperature"
            return
        if not unit:
            return
        pair = re.search(r"(\d+)\s*(±|-|~)\s*(\d+)", raw)
        if pair:
            value = int(pair[1])
            if pair[2] == "±":
                row[label + "_plus_minus" + suffix] = int(pair[3])
                qualifier = "plus_minus"
            elif not temp:
                row["humidity_max_pct"] = int(pair[3])
                qualifier = "range_min"
        if value is not None:
            row[label + suffix] = value
            row[label + "_qualifier"] = qualifier
    elif (
        name
        in (
            "illumination intensity",
            "white led lamp irradiance",
            "illumination power",
            "light intensity",
        )
        and "mw" in unit
        and "cm" in unit
    ):
        row["irradiance_mW_cm2"] = value
    elif name == "illumination":
        sun = re.search(r"([~∼≈]?)\s*(\d+(?:\.\d+)?)\s*[- ]\s*sun", raw)
        if sun:
            row.update(
                illumination_suns=float(sun[2]),
                illumination_qualifier="approx" if sun[1] else "reported",
            )
    elif name in ("atmosphere", "exposure atmosphere"):
        if "nitrogen" in raw or re.search(r"n\s*2", raw):
            row["atmosphere"] = "N2"
        elif "air" in raw:
            row["atmosphere"] = "air"
        elif "ambient" in raw:
            row["atmosphere"] = "ambient"
    elif name == "encapsulation":
        if raw.startswith(("without", "unencapsulated")):
            row["encapsulated"] = "no"
        elif raw.startswith("encapsulated"):
            row["encapsulated"] = "yes"


def export_tests(folder: Path, out: Path):
    """Write one CSV row per stability checkpoint and return the row count."""
    manifest = (folder / "release.json").read_bytes()
    if hashlib.sha256(manifest).hexdigest() != RELEASE_SHA:
        raise ValueError(
            "Unreviewed PERLA release. Check field mappings before export."
        )
    release = json.loads(manifest)
    rows = []
    seen = set()
    for paper in release["papers"]:
        path = folder / paper["path"] / "ground_truth.json"
        study = json.loads(path.read_bytes())
        canonical = (
            json.dumps(study, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
            + "\n"
        )
        if (
            hashlib.sha256(canonical.encode()).hexdigest()
            != paper["ground_truth_sha256"]
        ):
            raise ValueError(f"PERLA checksum mismatch in {path}")
        doi = paper["paper_id"].replace("--", "/", 1).lower()
        for test in study["stability_tests"]:
            for point in test["checkpoints"]:
                key = (doi, test["test_id"], point["checkpoint_id"])
                if key in seen:
                    raise ValueError(f"Duplicate observation {key}")
                seen.add(key)
                row = dict(
                    doi=doi,
                    test_id=test["test_id"],
                    checkpoint_id=point["checkpoint_id"],
                    link_status=test["link_status"],
                    source_family_id=test["family_id"],
                    source_device_id=test["device_id"],
                    organic_cell_control=(
                        "yes"
                        if "organic solar cell" in test["specimen_label"].lower()
                        else "no"
                    ),
                    source="PERLA Extract v2",
                    release=release["release"],
                    citation="Shabih et al. 10.48550/arXiv.2601.17807",
                    source_url=SOURCE + paper["path"],
                )
                if point["time"]:
                    _time(row, point["time"])
                for condition in test["conditions"] + point["conditions"]:
                    _condition(row, condition)
                # Daily JV readout conditions do not imply continuous exposure.
                if test["test_id"] in (
                    "stability-control-month",
                    "stability-modified-month",
                ):
                    row["readout_irradiance_mW_cm2"] = row.pop("irradiance_mW_cm2")
                for metric in point["outcomes"]:
                    _outcome(row, metric)
                rows.append(row)
    with out.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        for row in rows:
            writer.writerow({key: _safe(value) for key, value in row.items()})
    return len(rows)
