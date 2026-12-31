#!/usr/bin/env python3
"""Import both experimental Hartono accelerated-cycle datasets (Python 3.10+).

  python scripts/import_life.py --download
  python scripts/import_life.py --v1 dataset.zip --v2 dataset_SAM.zip

Inputs are published Zenodo ZIP files, not analysis scripts. No code from
the archives is run. Both archives are checksum-pinned. Sources and changes
are recorded in life-mppt-notice.json next to the compact display index.
"""
from __future__ import annotations

import argparse
from collections import Counter
import csv
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import re
import struct
from urllib.parse import quote
from urllib.request import urlopen
from zipfile import ZipFile

DEST = Path(__file__).resolve().parents[1] / 'public' / 'expanded'
RECORDS = {'v1': '10902908', 'v2': '21242242'}
CHECKSUMS = {'v1': 'bb7a4b88f810966a929cb6032da2b2e0',
             'v2': 'cf33b7094f22cfc14cc10870db2eac55'}
ARCHIVE_SHA256 = {
    'v1': '368290890bf313bf1b057b834caeb1f5552a763634cca180845edbff42b9779d',
    'v2': '7e69d7f6c1d1d49b7d4e44b99bf540a2db2f43834fb4d0180b60ef32fd25b683'
}
AUTHORS = {
    "v1": [
        "Hartono, Noor Titan Putri",
        "Musiienko, Artem",
        "Erdil, Ulas",
        "Loghman Nia, Zahra",
        "Khenkin, Mark",
        "Köbler, Hans",
        "Beckedahl, Johannes",
        "Ruske, Florian",
        "Schlatmann, Rutger",
        "Ulbrich, Carolin",
        "Abate, Antonio"
    ],
    "v2": [
        "Hartono, Noor Titan Putri",
        "Musiienko, Artem",
        "Erdil, Ulas",
        "Morita, Kazuki",
        "Gries, Thomas William",
        "Liu, Wentao",
        "Duan, Yanyan",
        "Thiesbrummel, Jarla",
        "AKIN KARA, DUYGU",
        "Zhang, Zhong",
        "Hill, Siddha",
        "Tang, Ying",
        "Loghman Nia, Zahra",
        "Köbler, Hans",
        "Beckedahl, Johannes",
        "Khenkin, Mark",
        "Unger, Eva",
        "Schlatmann, Rutger",
        "Lang, Felix",
        "Ulbrich, Carolin",
        "Li, Meng",
        "Abate, Antonio"
    ]
}
# Author analysis revisions for the exact datasets. The original v1 device
# grouping at 35 C differs from the subset used in the later v2 analysis.
CODE = 'https://github.com/noortitan/AcceleratedCyclePSCs/tree/'
REVISIONS = {'v1': 'dc52584414d84efdae589ab421a68da69989cf5d',
             'v2': '1c8a3bd7e4be8434c188bb6bec713b73eca27aec'}
# Nominal illuminated hours per cycle, and authors' gap thresholds in hours.
CYCLE = {25: (12, 2), 35: (6, 1.5), 45: (3, 1.5), 55: (1.5, 1), 65: (0.75, 0.5)}
MAX_FILE = 320_000_000
MAX_CHUNK = 960_000


def encode(data):
    return json.dumps(data, allow_nan=False, separators=(',', ':'), ensure_ascii=False).encode()


def packed(data):
    return gzip.compress(encode(data), compresslevel=9, mtime=0)


def download(version):
    root = 'https://zenodo.org/api/records/' + RECORDS[version]
    with urlopen(root, timeout=60) as r:
        record = json.load(r)
    if str(record['id']) != RECORDS[version]:
        raise ValueError('Unexpected Zenodo version')
    zipped = [f for f in record['files'] if f['key'].lower().endswith('.zip')]
    if len(zipped) != 1:
        raise ValueError(f'{version}: expected one data ZIP, got {len(zipped)}')
    f = zipped[0]
    with urlopen(root + '/files/' + quote(f['key'], safe='') + '/content', timeout=240) as r:
        data = r.read(MAX_FILE + 1)
    if len(data) != f['size'] or f['checksum'] != 'md5:' + hashlib.md5(data, usedforsecurity=False).hexdigest():
        raise ValueError(f'{version}: Zenodo checksum or length mismatch')
    return data


def metadata(path, version):
    temp = re.search(r'(?i)MPPT_filtered_(25|35|45|55|65)C/', path)
    if not temp:
        raise ValueError(f'Unrecognized MPPT temperature directory: {path}')
    temperature = int(temp[1])
    parts = Path(path).stem.split('_')
    dev, px = int(parts[2]), int(parts[4])
    if not (0 <= dev < 8 and 0 <= px < 6):
        raise ValueError(f'Unexpected device or pixel number in {path}')
    if version == 'v1':
        if temperature == 65:
            raise ValueError('Unexpected experiment in v1')
        groups = ('NiOx-SAM', 'NiOx', 'NiOx', 'NiOx-SAM', 'SAM', 'SAM', 'SAM', 'SAM')
        layer = groups[(dev + (4 if temperature == 35 else 0)) % 8]
    else:
        layer = 'SAM'
    label = f'H{version[1:]}-{temperature}C-D{dev + 1}-P{px + 1}'
    return label, temperature, layer


def read_points(stream, name):
    """Keep source time, skip non-finite pairs and stably order by elapsed time."""
    table = csv.DictReader(io.TextIOWrapper(stream, encoding='utf-8-sig', newline=''))
    if not {'Duration_h', 'MPPT_EFF'}.issubset(table.fieldnames or []):
        raise ValueError(f'{name}: unexpected columns {table.fieldnames}')
    points, skipped, inversions = [], 0, 0
    digest = hashlib.sha256()
    for row in table:
        if not row['Duration_h'] or not row['MPPT_EFF']:
            skipped += 1
            continue
        t, y = float(row['Duration_h']), float(row['MPPT_EFF'])
        if not math.isfinite(t) or not math.isfinite(y):
            skipped += 1
            continue
        if points and t < points[-1][0]:
            inversions += 1
        if t < 0:
            raise ValueError(f'{name}: negative elapsed hours')
        points.append((t, y))
    if inversions:
        points.sort(key=lambda p: p[0])
    for t, y in points:
        digest.update(struct.pack('<dd', t, y))
    if len(points) < 2 or points[-1][0] <= points[0][0]:
        raise ValueError(f'{name}: insufficient observations')
    return points, skipped, digest.hexdigest(), inversions


def preview(points, gap, target=1800):
    """Select observed points only. Keep each cycle's boundaries and extrema.

    Additional buckets preserve cycle detail. Ensure that removing intermediate
    points cannot introduce false light/dark breaks at the gap threshold.
    """
    breaks = [0] + [i for i in range(1, len(points)) if points[i][0] - points[i-1][0] >= gap]
    edges = breaks + [len(points)]
    out = []
    for start, stop in zip(edges, edges[1:]):
        n = stop - start
        buckets = max(1, round(n * target / (4 * len(points))))
        stride = max(1, math.ceil(n / buckets))
        ix = set()
        for a in range(start, stop, stride):
            b = min(stop, a + stride)
            ix.update((a, b-1, min(range(a, b), key=lambda i: points[i][1]),
                       max(range(a, b), key=lambda i: points[i][1])))
        last = start
        for i in sorted(ix):
            if points[i][0] - points[last][0] >= gap:
                for j in range(last+1, i+1):
                    if points[j][0] - points[last][0] >= gap:
                        last = j-1
                        out.append(points[last])
            out.append(points[i])
            last = i
    return out, len(breaks)


def import_zip(version, raw):
    if len(raw) > MAX_FILE:
        raise ValueError(f'{version}: unexpected archive size')
    md5 = hashlib.md5(raw, usedforsecurity=False).hexdigest()
    sha256 = hashlib.sha256(raw).hexdigest()
    if md5 != CHECKSUMS[version] or sha256 != ARCHIVE_SHA256[version]:
        raise ValueError(f'{version}: archive checksum mismatch')
    result, source_counts = [], Counter()
    with ZipFile(io.BytesIO(raw)) as z:
        files = sorted((f for f in z.infolist()
                        if f.filename.lower().endswith('.csv')
                        and not any(s.startswith(('.', '__MACOSX')) for s in f.filename.split('/'))),
                       key=lambda f: f.filename)
        if not files or len(files) > 1000 or sum(f.file_size for f in files) > 3_000_000_000:
            raise ValueError(f'{version}: unexpected number or size of CSV files')
        for f in files:
            label, temperature, layer = metadata(f.filename, version)
            with z.open(f) as stream:
                points, skipped, digest, inversions = read_points(stream, f.filename)
            cyc, gap = CYCLE[temperature]
            selected, count = preview(points, gap)
            source_counts[temperature] += 1
            row = dict(id=label, version=version, temperature=temperature, layer=layer,
                       gap=gap, duration=round(points[-1][0], 7), count=len(selected),
                       info={'Data DOI': '10.5281/zenodo.' + RECORDS[version],
                             'File': f.filename, 'Light per cycle (h)': cyc,
                             'Segments': count, 'Original valid readings': len(points),
                             'Missing readings': skipped, 'Displayed readings': len(selected),
                             'Source time inversions': inversions})
            result.append((row, selected, digest))
    high = sorted(max(v for t, v in p) for _, p, _ in result)
    median_peak = high[len(high)//2]
    # MPPT_EFF is already a percentage in both pinned datasets.
    if not 1 <= median_peak <= 50:
        raise ValueError(f'{version}: check MPPT_EFF units, median peak {median_peak}')
    for row, series, _ in result:
        for i, (t, y) in enumerate(series):
            series[i] = [round(t, 7), round(y, 5)]
    meta = dict(doi='10.5281/zenodo.'+RECORDS[version], year=2024 if version == 'v1' else 2026,
                authors=AUTHORS[version], deviceAssignment=CODE+REVISIONS[version], md5=md5,
                sha256=sha256, bytes=len(raw), csvByCelsius=dict(source_counts),
                effToPercentMultiplier=1)
    return result, meta


def export(arrays, sources, out):
    """Write independent, directly addressable display blocks and index."""
    if not arrays:
        raise ValueError('No MPPT traces')
    index, duplicates, chunks, seen = [], [], {}, {}
    used = set()
    def write_block(rows):
        block = packed({entry['id']: series for entry, series in rows})
        if len(block) > MAX_CHUNK:
            if len(rows) == 1:
                raise ValueError('One trace exceeds the display block budget')
            mid = len(rows)//2
            write_block(rows[:mid])
            write_block(rows[mid:])
            return
        key = f'life/{len(chunks)+1:04d}.json.gz'
        chunks[key] = block
        for entry, series in rows:
            index.append({**entry, 'chunk': key})
    rows = []
    for entry, series, digest in sorted(arrays, key=lambda item: item[0]['id']):
        if digest in seen:
            duplicates.append({'file': entry['info']['File'], 'version': entry['version'],
                               'sameReadingsAs': seen[digest]})
            continue
        if entry['id'] in used:
            raise ValueError(f'Duplicate label {entry["id"]}')
        seen[digest] = entry['id']
        used.add(entry['id'])
        rows.append((entry, series))
    for start in range(0, len(rows), 40):
        write_block(rows[start:start+40])
    notice = dict(title='Accelerated Perovskite Solar Cells Ageing Dataset',
                  authors='Noor Titan Putri Hartono et al.', license='CC BY 4.0',
                  licenseUrl='https://creativecommons.org/licenses/by/4.0/',
                  sources=sources, traces=len(index), identicalReadings=duplicates,
                  changes='Atlas uses author-filtered per-pixel files, with one-based D and P labels. '
                          'Duration_h and MPPT_EFF are shown in hours and percent. '
                          'The time axis is elapsed time, including the dark phases. '
                          'No extrapolation, smoothing, cycle collapsing or model fitting. '
                          'Layer names follow device mappings from the corresponding author code. '
                          'For v1, Ulas maps to SAM, Zahra-Batch1 to NiOx-SAM and Zahra-Batch2 to NiOx. '
                          'Non-finite pairs are omitted. Pairs are stably ordered by Duration_h. '
                          'Display samples retain cycle boundaries '
                          'and bucket extrema rounded to 7 decimals in hours and 5 in percent. '
                          'Use the original CSVs for quantitative analysis.')
    (out / 'life').mkdir(parents=True, exist_ok=True)
    for name, payload in chunks.items():
        (out / name).write_bytes(payload)
    (out/'life-mppt.json.gz').write_bytes(packed(index))
    (out/'life-mppt-notice.json').write_text(json.dumps(notice, indent=2)+'\n')
    print(f'{len(index)} MPPT traces, {len(chunks)} display blocks, {len(duplicates)} duplicates')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--v1', type=Path, help='Zenodo 10902908 ZIP')
    cli.add_argument('--v2', type=Path, help='Zenodo 21242242 ZIP')
    cli.add_argument('--download', action='store_true', help='Read any missing ZIP from Zenodo')
    cli.add_argument('--out', type=Path, default=DEST)
    args = cli.parse_args()
    arrays, sources = [], {}
    for version in RECORDS:
        path = getattr(args, version)
        if not path and not args.download:
            cli.error('Supply --v1 and --v2 or --download')
        payload = path.read_bytes() if path else download(version)
        rows, sources[version] = import_zip(version, payload)
        arrays.extend(rows)
    export(arrays, sources, args.out)


if __name__ == '__main__':
    main()
