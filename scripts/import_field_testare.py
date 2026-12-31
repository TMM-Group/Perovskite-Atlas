#!/usr/bin/env python3
"""TESTARE outdoor mini-module I–V measurements for Perovskite Atlas.

V. Paraskeva et al. (2026). Data_Diurnal Changes and Machine Learning Analysis
of Perovskite Modules Based on Two Years of Outdoor Monitoring. Zenodo, v1.
https://doi.org/10.5281/zenodo.20923161 · https://creativecommons.org/licenses/by/4.0/
Experimental methods: https://doi.org/10.1021/acsenergylett.4c01943

    python scripts/import_field_testare.py /directory/with/four/source/zips

Read the archives in place. Uses the published filenames or the numbered
aliases from the Atlas Zenodo workflow. Verify every file before processing.
"""
import argparse
import gzip
import hashlib
import json
import math
import re
from collections import defaultdict
from datetime import datetime, time
from statistics import median
from pathlib import Path
from zipfile import ZipFile


def encode(value):
    data = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    return gzip.compress(data.encode(), compresslevel=6, mtime=0)


def archives(directory):
    found = {}
    for path in directory.glob("*.zip"):
        if not (path.name.startswith("20923161-") or path.name in FILES):
            continue
        with path.open("rb") as handle:
            digest = hashlib.file_digest(handle, "md5").hexdigest()
        name = next((key for key, checksum in FILES.items() if digest == checksum), None)
        if name is None:
            raise ValueError(f"Failed checksum for TESTARE archive {path.name}: {digest}")
        found[name] = path
    missing = set(FILES) - found.keys()
    if missing:
        raise ValueError(f"Missing Zenodo 20923161 archives: {sorted(missing)}")
    return sorted(found.items())


FILES = {
    "ETL1_A 2021.zip": "7a5b7dad69cdff7850dbf76457c0563f",
    "ETL1_A 2022.zip": "5eb9af47a3a5b60c67ec01f9b60e491f",
    "ETL2_A.zip": "89e11901d80b4c10b9669a88e17d184a",
    "ETL2_B.zip": "170aed1d5499fd2706f5db0103aced95",
}

# Unit conventions follow the experiment. The logged I–V arrays use A and V,
# and the corresponding Pmax is reported in W. Retain source signs and units.
METRICS = {
    "Pmax": "Peak power (W)",
    "GNI": "Irradiance (W m⁻²)",
    "Voc": "Open-circuit voltage (V)",
    "Isc": "Short-circuit current (A)",
    "Vmp": "MPP voltage (V)",
    "Imp": "MPP current (A)",
    "Ambient": "Ambient temperature (°C)",
}
CREDIT = "V. Paraskeva et al. (2026) · TESTARE · Zenodo 10.5281/zenodo.20923161 · CC BY 4.0"


def measurement(z, name):
    # The logger writes a trailing comma before the end of the conditions object.
    return json.loads(re.sub(rb",\s*}", b"}", z.read(name)))


def read_groups(z):
    groups = defaultdict(dict)
    for name in sorted(n for n in z.namelist() if n.endswith(".json")):
        obj = measurement(z, name)
        conditions = obj["Measurement Conditions"]
        device = obj["Measurement Settings"]["Device ID"]
        stamp = datetime.fromisoformat(conditions["Timestamp"])
        values = obj["IV Results"]
        row = {k: values[k] for k in ("Pmax", "Voc", "Isc", "Vmp", "Imp")}
        row.update(GNI=conditions["2AP GNI_1s"], Ambient=conditions["2AP T_amb_1m"])
        group = groups[device, stamp.year]
        if stamp in group or not all(map(math.isfinite, row.values())):
            raise ValueError(f"Duplicate timestamp or non-finite observation: {name}")
        group[stamp] = dict(row, name=name)
    return groups


def time_series(rows, stamps, days):
    zero = stamps[0].replace(hour=0, minute=0, second=0)
    # 8 decimal places in hours recover the exact second when rounded.
    elapsed = [round((t - zero).total_seconds() / 3600, 8) for t in stamps]
    traces = []
    for key in ("Pmax", "GNI"):
        points = [(x, rows[t][key]) for x, t in zip(elapsed, stamps, strict=True)]
        traces.append(dict(label=f"{key} · all logged scans", x="Elapsed time (h)",
                           y=METRICS[key], points=points, gap=1))
    for key, unit in METRICS.items():
        points = [((d - zero.date()).days, round(median(rows[t][key] for t in ts), 7))
                  for d, ts in days.items()]
        traces.append(dict(label=f"{key} · daily median", x="Elapsed time (days)",
                           y=unit, points=points, gap=2))
    return traces


def select_loops(days):
    # Prefer a day close to Wednesday for comparing morning and afternoon.
    # Repeated selections of the same acquisition count once. No weather,
    # performance or minimum-current filter is applied to the selection.
    weeks = defaultdict(list)
    for d in days:
        weeks[d.isocalendar()[:2]].append(d)
    chosen = {days[min(days)][0], days[max(days)][-1]}
    for dates in weeks.values():
        d = min(dates, key=lambda day: (abs(day.weekday() - 2), day))
        for hour in (9, 15):
            target = datetime.combine(d, time(hour))
            chosen.add(min(days[d], key=lambda stamp: (abs(stamp - target), stamp)))
    return sorted(chosen)


def make_group(z, archive, device, year, rows):
    stamps = sorted(rows)
    days = defaultdict(list)
    for t in stamps:
        days[t.date()].append(t)
    traces = time_series(rows, stamps, days)
    selected = select_loops(days)
    for stamp in selected:
        row = rows[stamp]
        raw = measurement(z, row["name"])["IV Results"]
        points = list(zip(raw["Voltage"], raw["Current"], strict=True))
        if len(points) < 2:
            raise ValueError(f"Incomplete voltage sweep in {row['name']}")
        # One trace is the entire stored I–V loop. Do not reorder either branch.
        traces.append(dict(label=f"I–V · {stamp} · {row['GNI']:.0f} W/m²",
                           x="Voltage (V)", y="Current (A)", points=points))
    sample_period = median((b - a).total_seconds() for a, b in zip(stamps, stamps[1:]))
    info = {
        "Module": device, "Year": year, "File": archive,
        "Day zero": stamps[0].date().isoformat(), "Last date": stamps[-1].date().isoformat(),
        "Days logged": len(days), "Logged scans": len(stamps),
        "Timing": "From 00:00 on day zero, as logged. No UTC offset in the source.",
        "Median interval (s)": sample_period,
        "All scans": "Reported Pmax and 2AP GNI_1s. Includes zeros and outliers. No interpolation.",
        "I–V selection": "First and last, plus scans nearest 09:00 and 15:00 on the logged day nearest Wednesday in each ISO week. Earlier ties. Each trace keeps the full loop.",
        "Daily medians": "Computed separately from logged measurements. Weather and sampling frequency vary.",
        "Device IDs": ("ETL1_A contains IMEC_A68G and IMEC_A68J. Each is kept separate across years."
                       if archive.startswith("ETL1") else "Yearly groups with the same device ID form a single logger history."),
        "Study window": "Archive dates may extend beyond the two-year analysis in the article.",
        "Credit": CREDIT, "License": "https://creativecommons.org/licenses/by/4.0/",
    }
    group = f"TESTARE-{device}-{year}"
    index = dict(id=group, source="TESTARE", label=f"{device} · {year} · {archive.split('.')[0].split()[0]}",
                 info=info, traces=[], count=len(traces), ivCount=len(selected),
                 chunk=f"outdoor/{device}-{year}.json.gz")
    return index, encode({group: traces})


def build(directory, out):
    index, chunks = [], {}
    for archive, path in archives(directory):
        with ZipFile(path) as z:
            for (device, year), rows in sorted(read_groups(z).items()):
                group, data = make_group(z, archive, device, year, rows)
                index.append(group)
                chunks[group["chunk"]] = data
                print(group["id"], len(rows), group["ivCount"], len(data), flush=True)
    if len(chunks) != 11 or sum(r["info"]["Logged scans"] for r in index) != 105147:
        raise ValueError("Unexpected TESTARE coverage")
    index.sort(key=lambda r: (r["info"]["Module"], r["info"]["Year"]))
    chunks["outdoor.json.gz"] = encode(index)
    size = sum(map(len, chunks.values()))
    if size > 3_000_000:
        raise ValueError(f"TESTARE release size {size} exceeds 3 MB")
    (out / "outdoor").mkdir(exist_ok=True, parents=True)
    for name, content in chunks.items():
        (out / name).write_bytes(content)
    print(f"{len(index)} groups, {sum(r['count'] for r in index)} traces, "
          f"{sum(r['ivCount'] for r in index)} complete I–V loops, {size} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="Original Zenodo 20923161 ZIP directory")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "public" / "expanded")
    args = parser.parse_args()
    build(args.directory, args.out)
