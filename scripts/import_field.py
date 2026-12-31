#!/usr/bin/env python3
"""Import the 18 HZB CSVs for Perovskite Atlas, preserving every measured J–V.

    python scripts/import_field.py /path/to/cache --download
    python scripts/import_field.py /path/to/cache             # verified local files

Sources (HZB Data Service, all CC0 1.0):
  Farias-Basulto et al. (2025), https://doi.org/10.5442/ND000012
  Chakar et al. (2025), https://doi.org/10.5442/ND000013
  Erdil et al. (2026), https://doi.org/10.5442/ND000015

Each ID groups traces by study, test and cell or environmental logger. A repeated
cell name need not denote the same device across tests or temperatures. Do not
sum groups as unique devices. The ND000015 PL imaging archives are excluded.
Raw power is weather dependent. No efficiencies or lifetimes are inferred.

Environmental logs overlap. Exact date, time and irradiance coincidences:
ND12/13: 430,346. ND12/15: 1,076,720. ND13/15: 328,833. Keep each log with
its original experiment. Never count these as independent weather stations.
"""
import argparse
import gzip
import hashlib
import json
import shutil
import urllib.request
from pathlib import Path

import pandas as pd


# Dataset, filename, SHA256. Never silently replace an input with a new revision.
FILES = [
    (12, "IV_measurements_at_standard_test_conditions.csv", "f0ef0a957a17723afa3b494b8c2d4d419d40f9e2d4833f4d8ee5618b7e312660"),
    (12, "mpp_data_merged.csv", "0660414b8738a8587c5e77fcf8a87bbd2d1650cbed873073a38984b7a9383d12"),
    (13, "indoor_jvs.csv", "1054cab93f098197432a2633e46cce8eca73f768ac012c21c3af8dddbe0e2211"),
    (13, "irradiance_and_cell_temp.csv", "76c30c67fe79a47f59021655238958e619c87b617211c603bcbe7982a050304f"),
    (13, "outdoor_jvs.csv", "54916d022e850828a280c6cb72f5e0e292bbcbf5b998603e8ccaa589cac9d4e8"),
    (13, "outdoor_mpp_d1_p1.csv", "f1631f1442be4774a055eb70301cc89ed8a10b2562c24b3782e55b892c22bce5"),
    (13, "outdoor_mpp_d1_p2.csv", "9061afbebfb6bda8db94526dcd1d828ef61d990111bf320215606667cfb9c076"),
    (13, "outdoor_mpp_d1_p4.csv", "959dd8f7ce5c97d0e874c668727653517b9c994c26ede1d3a74546e2c0fcbc8d"),
    (15, "cell1_1sun_mpp_28C.csv", "c6147c458d7dbe1d299397f57f85d922903250b2044826486ee9094775bf2194"),
    (15, "cell1_2p3sun_mpp_35C.csv", "d8befbdda283c10494659e587ead6fc9a7c2ce3d0813e5a6d6ee8137577de9e8"),
    (15, "cell1_outdoor_mpp.csv", "1ec75caadfa13478fc5a9154d23cf508acfc3f2a5e2c07d81e7c604fd5b87852"),
    (15, "cell2_1sun_mpp_28C.csv", "dc08f42cdb9f878f21e292fdd46685620cc759fa99bc67ce43f97503e45fa3ae"),
    (15, "cell2_2p3sun_mpp_35C.csv", "468b00d91c59991f7dee6d55d1b9087b1984cc426b8e659b9e395464a7a140c7"),
    (15, "cell2_outdoor_mpp.csv", "b79d27fa050adf93fbcc13fce2e83ac847df7395923ab98200eafc95876ce146"),
    (15, "cell3_outdoor_mpp.csv", "08a89f4fa0e8ec4aa5037fba1e8fb9769a3cb6f4914fb08f8792d48923a2001c"),
    (15, "indoor_aging_ivs_encapsulated_cells.csv", "96342dbe8574dd27098d5cbe51469ee5f1c203425d800b8245965f6cf0e35e91"),
    (15, "outdoor_cell_temp.csv", "051c7e9aa8b4a890b8b56145a5a95a56492d4912a7181508b2a0452eb454763e"),
    (15, "outdoor_irradiance.csv", "84444f0c49989dd5275cb2b07e2db12321cabe1a6fdce4c27f92017dd64c4f04"),
]
CREDITS = {12: "Farias-Basulto et al. (2025)", 13: "Chakar et al. (2025)", 15: "Erdil et al. (2026)"}
JV_X, JV_Y = "Voltage (V)", "Current density (mA cm⁻²)"
MPP_Y = ("Power (mW)", "Voltage (V)", "Current (mA)")
MPP_COLUMNS = ("Pmpp (mW)", "Vmpp (V)", "Impp (mA)")
DAY = "Elapsed time (days)"
INFERRED = "V, mA and mW inferred from the reported scales and V × I. The source omits unit labels."


def verify(path, expected):
    with path.open("rb") as file:
        digest = hashlib.sha256()
        for block in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(block)
    if digest.hexdigest() != expected:
        raise ValueError(f"Unexpected SHA-256 for {path.name}: {digest.hexdigest()}")


def prepare(cache, download):
    cache.mkdir(parents=True, exist_ok=True)
    for study, name, expected in FILES:
        path = cache / name
        if not path.exists():
            if not download:
                raise FileNotFoundError(f"Missing {name}. Use --download or provide all 18 source files.")
            url = f"https://data.helmholtz-berlin.de/pub/ND{study:06d}/{name}"
            print(f"Downloading {url}", flush=True)
            temp = path.with_suffix(".part")
            with urllib.request.urlopen(url, timeout=180) as response, temp.open("wb") as f:
                shutil.copyfileobj(response, f)
            verify(temp, expected)
            temp.replace(path)
        else:
            verify(path, expected)


def trace(label, x, y, points):
    result = dict(label=label, x=x, y=y, points=list(points))
    # The plotter breaks lines at one or more missing days or logged hours.
    if x in (DAY, "Logged time (h)"):
        result["gap"] = 2
    return result


def record(study, key, label, info, traces):
    source = f"ND{study:06d}"
    info.update({"Credit": CREDITS[study] + " · HZB Data Service · CC0 1.0", "DOI": f"10.5442/{source}"})
    return dict(id=f"{source}-{key}", source=source, label=label, info=info,
                count=len(traces), ivCount=sum(t["x"] == JV_X for t in traces), traces=traces)


def scan_series(rows, indoor=False, encapsulated=False):
    """Sort measurements by acquisition time. Preserve raw V/J signs and point order."""
    directions = {"FOR": "forward", "REV": "reverse", "forward": "forward",
                  "reverse": "reverse", "dark": "dark"}
    time = "exposure_time (h)" if encapsulated else "meas_time"
    v, j = ("V (V)", "J (mA/cm2)") if encapsulated else ("v", "j")
    rows = rows.sort_values([time, "scan"], key=lambda s:
                            s.map(directions).map({"forward": 0, "reverse": 1, "dark": 2})
                            if s.name == "scan" else s)
    scans, peaks = [], {"forward": [], "reverse": []}
    for at, direction, volts, density in rows[[time, "scan", v, j]].itertuples(index=False, name=None):
        direction = directions[direction]
        stamp = f"{at:g} h" if indoor or encapsulated else at
        pairs = list(zip(json.loads(volts), json.loads(density), strict=True))
        scans.append(trace(f"J–V · {stamp} · {direction}", JV_X, JV_Y, pairs))
        if indoor:
            peak = max(u * current for u, current in pairs if u >= 0)
            peaks[direction].append((at, round(peak, 8)))
    for direction, points in peaks.items():
        if points:
            scans.append(trace(f"Sampled peak · {direction}", "Aging time (h)",
                               "Power density (mW cm⁻²)", points))
    return scans


def date_keys(frame, european=False):
    # Group on recorded calendar dates, with no local timezone conversions.
    return frame.iloc[:, 0].str[:11 if european else 10]


def dated(frame, european=False):
    frame.index = pd.to_datetime(frame.index, format="%d-%b-%Y" if european else "%Y-%m-%d")
    return frame.sort_index()


def daily_max(frame, european=False):
    return dated(frame.iloc[:, 1:].replace(-999, float("nan")).groupby(
        date_keys(frame, european), sort=False).max(), european)


def at_peak(frame, cols, european=False):
    """The first row of each day's maximum logged power, preserving paired V and I."""
    by_date = frame.groupby(date_keys(frame, european), sort=False)
    indices = by_date[cols[0]].idxmax().dropna().astype(int)
    selected = frame.loc[indices.values, list(cols)].copy()
    selected.index = indices.index
    return dated(selected, european)


def line(series, origin, label, y):
    points = [((when - origin).days, value) for when, value in series.dropna().items()]
    return trace(label, DAY, y, points)


def peak_lines(peak, origin, prefix=""):
    labels = ("Daily peak MPP power", "Voltage at daily peak", "Current at daily peak")
    return [line(peak[col], origin, prefix + label, unit)
            for col, label, unit in zip(peak, labels, MPP_Y, strict=True)]


def weather_lines(maxima, origin):
    return [line(maxima.iloc[:, 0], origin, "Daily maximum irradiance", "Irradiance (W m⁻²)"),
            line(maxima.iloc[:, 1], origin, "Daily maximum back temperature", "Temperature (°C)")]


def interval(daily):
    return {"Day zero": daily.index.min().date().isoformat(),
            "Last date": daily.index.max().date().isoformat(), "Days logged": len(daily)}


def tandem(cache):
    name = "mpp_data_merged.csv"
    frame = pd.read_csv(cache / name)
    traces = []
    for device in ("Tandem", "CIGS"):
        columns = [f"{code}mpp_{device}" for code in "PVI"]
        peak = at_peak(frame, columns, european=True)
        if device == "Tandem":
            origin = peak.index[0]
            info = interval(peak)
        else:
            # Reference installed in April. First CIGS reading above 1 mW is on 19 April.
            peak = peak.loc["2023-04-19":]
        traces.extend(peak_lines(peak, origin, f"{device} · "))
    weather = daily_max(frame[["Time", "irradiance", "temperature"]], european=True)
    traces.extend(weather_lines(weather, origin))
    curves = "IV_measurements_at_standard_test_conditions.csv"
    table = pd.read_csv(cache / curves, sep=";", encoding="latin1", skiprows=2, header=None)
    # Column 2 duplicates column 0 despite its header. The last unlabeled column is U×J.
    if not table[0].equals(table[2]):
        raise ValueError("The after-fabrication voltage axes changed")
    for x, y, label in ((0, 1, "After fabrication"), (0, 3, "After fabrication · rev"),
                        (5, 6, "Before encapsulation"), (8, 9, "After encapsulation"),
                        (11, 12, "1 min light soak"), (14, 15, "1 min light soak · 780 filter"),
                        (17, 18, "Relaxed back"), (20, 21, "1 min filtered light soak"),
                        (23, 24, "1 min light soak · 2"), (26, 27, "10 min light soak")):
        traces.append(trace("J–V · " + label, JV_X, JV_Y, table[[x, y]].dropna().values.tolist()))
    info.update({"Files": f"{name}, {curves}", "MPPT rows": len(frame), "MPPT units": INFERRED,
                 "J–V": "Tandem measured indoors at STC, before and after encapsulation.",
                 "Reference": "CIGS shown from 2023-04-19, the first day above 1 mW.",
                 "Weather": "Each daily maximum is computed separately. Irradiance overlaps ND000013 and ND000015."})
    return record(12, "tandem", "Berlin · Perovskite/CIGS tandem + CIGS reference", info, traces)


def outdoor(cache, study):
    if study == 13:
        cells = ("D1_P1", "D1_P2", "D1_P4")
        columns = ("Pmax", "Vmax", "Imax")
        measurements = pd.read_csv(cache / "outdoor_jvs.csv")
        weather_files = ["irradiance_and_cell_temp.csv"]
    else:
        cells = ("cell1", "cell2", "cell3")
        columns = MPP_COLUMNS
        weather_files = ["outdoor_irradiance.csv", "outdoor_cell_temp.csv"]
    for cell in cells:
        name = f"outdoor_mpp_{cell.lower()}.csv" if study == 13 else f"{cell}_outdoor_mpp.csv"
        frame = pd.read_csv(cache / name)
        peak = at_peak(frame, columns)
        info = {**interval(peak), "MPPT rows": len(frame), "File": name}
        lines = peak_lines(peak, peak.index[0])
        if study == 13:
            info.update({"MPPT units": INFERRED, "J–V file": "outdoor_jvs.csv",
                         "J–V": "STC simulator (1 sun, 25 °C) · original current sign."})
            lines.extend(scan_series(measurements.loc[measurements.cell_id == cell]))
        yield record(study, f"outdoor-{cell}", f"Outdoor MPPT · {cell}", info, lines)
    weather = pd.concat([daily_max(pd.read_csv(cache / file)) for file in weather_files], axis=1).sort_index()
    info = {**interval(weather), "Files": ", ".join(weather_files),
            "Processing": "Independent daily maxima. Missing or −999 sensor readings omitted."}
    info["Overlap"] = "The HZB experiments share some irradiance readings."
    yield record(study, "weather", "Outdoor · shared environmental record", info,
                 weather_lines(weather, weather.index[0]))


def accelerated(cache):
    name = "indoor_jvs.csv"
    for (temp, cell), rows in pd.read_csv(cache / name).groupby(["temp", "cell_id"]):
        scans = scan_series(rows, indoor=True)
        info = {"File": name, "Aging and scans": f"≈1.3 suns · {temp} °C",
                "Last scan (h)": int(rows.meas_time.max()),
                "Trend": "Maximum sampled V × J at V ≥ 0 per scan. Original signs and order retained."}
        yield record(13, f"indoor-{temp}-{cell}", f"Indoor · {temp} °C · {cell}", info, scans)


def encapsulated(cache):
    name = "indoor_aging_ivs_encapsulated_cells.csv"
    table = pd.read_csv(cache / name)
    # The two 2.3-sun MPP cell names in the source include a trailing space.
    for key, rows in table.groupby(table.cell_id.str.strip()):
        cell, light, bias, temp = key.split("_")
        light = {"1sun": "1 sun", "2p3sun": "2.3 suns"}[light]
        condition = f"{light} · {bias.upper()} · {temp[:-1]} °C"
        info = {"File": name, "Aging": condition, "Last exposure (h)": int(rows["exposure_time (h)"].max()),
                "J–V": "Encapsulated cells · STC forward/reverse and dark scans by exposure time."}
        scans = scan_series(rows, encapsulated=True)
        if bias == "mpp":
            frame = pd.read_csv(cache / f"{key}.csv")
            hourly = frame[list(MPP_COLUMNS)].groupby(frame.hours.astype(int)).median().round(8)
            info.update({"MPPT file": f"{key}.csv", "MPPT rows": len(frame),
                         "Timing": "MPPT uses logged hours including interruptions. J–V uses exposure hours."})
            for col, unit in zip(MPP_COLUMNS, MPP_Y, strict=True):
                scans.append(trace(f"Hourly median · {col}", "Logged time (h)", unit, hourly[col].dropna().items()))
        yield record(15, f"indoor-{key}", f"Indoor · {condition} · {cell}", info, scans)


def records(cache):
    yield tandem(cache)
    yield from outdoor(cache, 13)
    yield from accelerated(cache)
    yield from outdoor(cache, 15)
    yield from encapsulated(cache)


def encode(value):
    body = json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
    return gzip.compress(body, compresslevel=6, mtime=0)


def build(cache, output):
    folder = output / "field"
    folder.mkdir(exist_ok=True, parents=True)
    index, chunk, chunk_num, total = [], {}, 1, 0
    observed, points = {}, 0
    for item in records(cache):
        group, source, traces = item["id"], item["source"], item["traces"]
        if any(not t["points"] for t in traces) or len(set(t["label"] for t in traces)) != len(traces):
            raise ValueError(f"Empty or ambiguous trace in {group}")
        points += sum(len(t["points"]) for t in traces)
        observed[source] = observed.get(source, 0) + item["ivCount"]
        size = len(encode(traces))
        if chunk and (total + size > 720_000 or len(chunk) >= 15):
            (folder / f"{chunk_num:04}.json.gz").write_bytes(encode(chunk))
            chunk, chunk_num, total = {}, chunk_num + 1, 0
        chunk[group] = traces
        total += size
        item.update(traces=[], chunk=f"field/{chunk_num:04}.json.gz")
        index.append(item)
    if observed != {"ND000012": 10, "ND000013": 9989, "ND000015": 216}:
        raise ValueError(f"Unexpected J–V counts: {observed}")
    if len(index) != 96 or len({r["id"] for r in index}) != len(index):
        raise ValueError("Unexpected or duplicate study groups")
    (folder / f"{chunk_num:04}.json.gz").write_bytes(encode(chunk))
    (output / "field.json.gz").write_bytes(encode(index))
    print(f"{len(index)} groups, {chunk_num} chunks, {points:,} points, {observed} J–V scans")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="Directory for the 18 original HZB CSVs")
    parser.add_argument("--download", action="store_true", help="Fetch missing CSVs from HZB")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "public" / "expanded")
    args = parser.parse_args()
    prepare(args.cache, args.download)
    build(args.cache, args.out)
