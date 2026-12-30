#!/usr/bin/env python3
"""Extract numerical J–V and EQE series from the pinned Cambridge data deposit.

Usage: python build_cam.py [--archive 'all data.zip'] [-o cambridge.json]
Python 3.9+ standard library. The MIT license for the code does not cover
the extracted data. Kim et al., DOI 10.17863/CAM.120938, CC BY-NC 4.0.
"""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import struct
from urllib.request import urlopen
import zipfile


SOURCE = {
    "doi": "10.17863/CAM.120938",
    "title": 'Research data supporting: "Molecular Dipole Buffer Layer Enabling Compact Interfaces in Perovskite Solar Cells"',
    "authors": [
        "Danbi Kim", "Chieh-Szu Huang", "Weidong Xu", "LingXin Meng",
        "Euidae Jung", "Yoomi Ahn", "Eunhye Yang", "Yang Lu", "Hongsuk Suh",
        "Sung Herum Park", "Samuel Stranks", "Bo Ram Lee",
    ],
    "year": 2025,
    "publisher": "Apollo - University of Cambridge Repository",
    "license": "CC BY-NC 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-nc/4.0/",
    "articleDoi": "10.1021/acsenergylett.5c02004",
    "landingPage": "https://www.repository.cam.ac.uk/items/bc1c6570-a413-4126-92e9-904d3bbcfed9",
    "archive": "all data.zip",
    "download": "https://api.repository.cam.ac.uk/server/api/core/bitstreams/256e7783-c6ed-4453-814d-5093a9a81384/content",
    "sha256": "10ea4d4ca626473ed0422fc554f2b76719ef8a0ac05b5e94363cb992464c2d09",
    "changes": (
        "Perovskite Atlas selected worksheet columns, decoded the numerical values "
        "and converted them to JSON. Configuration names follow the source legends. "
        "No smoothing, resampling, clipping or polarity changes. "
        "Configuration labels do not establish individual device identity across measurements."
    ),
}

# The OPJU files are specific to this deposit. Check the archive hash before
# looking up any worksheet addresses. Read numerical columns only.
JV = {"A": 315, "B": 638, "C": 1033, "D": 1422}
EQE = {
    "A": 319, "B": 553, "D": 1804, "F": 3045, "H": 4278, "J": 5523,
    "L": 6764, "N": 8012, "P": 9255, "R": 10501,
}
# Source graph legends: J–V traces 1, 2, 3 and EQE layer 1 traces 1, 4, 9.
JV_GROUPS = {"B": "PCBM-only", "C": "BCP/PCBM", "D": "BTI-N/PCBM"}
EQE_GROUPS = {"B": "PCBM-only", "H": "BCP/PCBM", "R": "BTI-N/PCBM"}
JV_COMMENTS = {"B": "wo", "C": "BCP", "D": "IBTZ"}


def column(data, name, offset, count):
    """Read a column of double-precision numbers from its FPC stream."""
    if name.encode() not in data[offset-60:offset] or data[offset-1] != 12:
        raise ValueError(f"Unexpected header for {name}")
    if count not in (29, 71):
        raise ValueError(f"Unsupported column length {count}")
    header = b"\x1d\x00\x39\x0c" if count == 29 else b"\x47\x00\x8d\x01\x0c"
    if data[offset-len(header):offset] != header:
        raise ValueError(f"Unexpected row count for {name}")
    # Each pair of successive values shares a pair of four-bit tags.
    # Each tag specifies a prediction method and a residual byte count.
    mask = (1 << 64) - 1
    fcm, dfcm = {}, {}
    previous = h = g = 0
    values = []
    for i in range(count):
        if i % 2 == 0:
            tags = data[offset]
            offset += 1
        tag = tags & 15 if i % 2 == 0 else tags >> 4
        size = (0, 1, 2, 3, 5, 6, 7, 8)[tag & 7]
        residual = int.from_bytes(data[offset:offset+size], "little")
        offset += size
        predicted = previous + dfcm.get(g, 0) if tag & 8 else fcm.get(h, 0)
        bits = (predicted ^ residual) & mask
        fcm[h] = bits
        h = ((h << 6) ^ (bits >> 48)) & 4095
        delta = (bits - previous) & mask
        dfcm[g] = delta
        g = ((g << 2) ^ (delta >> 40)) & 4095
        previous = bits
        value, = struct.unpack("<d", bits.to_bytes(8, "little"))
        if not math.isfinite(value):
            raise ValueError(f"Non-finite data in {name}")
        values.append(value)
    return values


def check_jv(x, y, col):
    # Compare derived quantities against rows in the source worksheet preview
    # for columns B/C. The D column has no corresponding summary rows.
    expected = {
        "B": (22.06245789, 1.11778479, 0.73264463, 18.06780789),
        "C": (23.10564211, 1.16106416, 0.79681789, 21.37633947),
    }
    crossings = [v - a * (w-v)/(b-a)
                 for v, w, a, b in zip(x, x[1:], y, y[1:]) if a < 0 <= b]
    if len(crossings) != 1 or not all(-30 <= j <= 30 for j in y):
        raise ValueError(f"Unexpected J–V profile in column {col}")
    voc = crossings[0]
    jsc = -y[x.index(0)]
    maximum = max(-v*j for v, j in zip(x, y))
    ff = maximum / (voc*jsc)
    if not (1 < voc < 1.2 and 20 < jsc < 26 and 0.70 < ff < 0.85):
        raise ValueError(f"J–V summary outside expected range in column {col}")
    summary = (jsc, voc, ff, maximum)
    if col in expected and any(abs(a-b) > 1e-6 for a, b in zip(summary, expected[col])):
        raise ValueError(f"J–V summary differs from source in column {col}")


def build(payload):
    if hashlib.sha256(payload).hexdigest() != SOURCE["sha256"]:
        raise ValueError("Unexpected archive checksum. Recheck the deposit and column map.")
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        jv = archive.read("all data/all data/JV.opju")
        eqe = archive.read("all data/all data/EQE.opju")
    volts = column(jv, "JV_A", JV["A"], 29)
    nm = column(eqe, "Book1_A", EQE["A"], 71)
    if volts != [i/20 for i in range(-4, 25)] or nm != list(range(300, 1001, 10)):
        raise ValueError("Unexpected voltage or wavelength grid")
    if eqe.count(b"EQE\r\n%") != 9 or jv.count(b"Current density\r\nmA cm") != 3:
        raise ValueError("Unexpected units or number of profiles")
    curves = []
    for col, group in JV_GROUPS.items():
        y = column(jv, "JV_" + col, JV[col], 29)
        check_jv(volts, y, col)
        curves.append({
            "id": "cam-jv-" + col.lower(), "kind": "jv", "label": group, "group": group,
            "source": f"JV.opju / JV / Sheet1 / A, {col}",
            "x": volts, "y": y, "xUnit": "V", "yUnit": "mA/cm²",
            "notes": (
                "Simulated AM 1.5G, 100 mW/cm², N₂, Keithley 2400. "
                "Signed current density as deposited. Photocurrent is negative. "
                f"Source column comment: {JV_COMMENTS[col]}."
            ),
        })
    # The even-numbered columns of Book1 are labelled EQE (%). The intervening
    # columns contain integrated current, not independent EQE measurements.
    for col in "BHRDFJLNP":
        group = EQE_GROUPS.get(col)
        y = column(eqe, "Book1_" + col, EQE[col], 71)
        if not (-3 <= min(y) <= 0 and 70 < max(y) < 100):
            raise ValueError(f"Unexpected EQE range in column {col}")
        notes = "Monochromatic xenon light, Keithley 2400. "
        if not group:
            notes += "The source legend gives no configuration for this column. "
        if col == "R":
            notes += "Negative values from 820 nm onward are retained as deposited."
        if col == "J":
            # Book2 has no EQE unit label. It reproduces this series at a
            # different scale except at 300 nm and is not counted separately.
            other = column(eqe, "Book2_B", 12027, 71)
            if any(abs(a - 100*b) > 1e-9 for a, b in zip(y[1:], other[1:])):
                raise ValueError("Unexpected Book2 series")
            notes += "The 300 nm value follows Book1. Book2 B differs at 300 nm."
        curves.append({
            "id": "cam-eqe-" + col.lower(), "kind": "eqe",
            "label": group or f"Book1 · column {col}", "group": group or "Unspecified",
            "source": f"EQE.opju / Book1 / Sheet1 / A, {col}",
            "x": nm, "y": y, "xUnit": "nm", "yUnit": "%", "notes": notes.strip(),
        })
    return {**SOURCE, "curves": curves}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, help="Read the downloaded archive offline")
    parser.add_argument("-o", "--output", type=Path, default=Path("cambridge.json"))
    args = parser.parse_args()
    if args.archive:
        payload = args.archive.read_bytes()
    else:
        with urlopen(SOURCE["download"], timeout=90) as response:
            payload = response.read()
    result = build(payload)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, allow_nan=False,
                                      separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(result['curves'])} curves written to {args.output}")


if __name__ == "__main__":
    main()
