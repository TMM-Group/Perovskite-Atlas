#!/usr/bin/env python3
"""Build Perovskite Atlas MPPT data with Python 3.10+ (standard library).

Full: python build_age.py --pickle 20230303_mySeriesDrop.pkl --out age
      python build_age.py --download --out age
      python build_age.py --archive-mirror --out age
Companion statistics only: python build_age.py --summary-only --out age

The optional --csv and --license paths allow offline companion inputs.
No pickle object is deserialized. Only fixed-length numeric buffers from the
checksum-pinned archive are read. Each trace is checked against the authors'
independently published summary and the cadence of its timestamp index.
"""

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import pickletools
import struct
from pathlib import Path
from urllib.request import urlopen

COUNT, SAMPLES, HOURS, CHUNK = 2245, 900, 150, 50
ZENODO = 'https://zenodo.org/records/8185883/files/20230303_mySeriesDrop.pkl?download=1'
MIRROR = ('https://raw.githubusercontent.com/TMM-Group/Perovskite-Atlas/'
          'c641157975a55b7b12528d02da569e9c67e8f71f/sources/zenodo-8185883/'
          '20230303_mySeriesDrop.pkl')
ARCHIVE_SHA = '217867a67eb7f5ac9481ca81eea00326578e62c1441be31f791654ed6a4f1a18'
MD5 = '0984467a38e7181c51e77a355bdc0a1f'
COMMIT = '0fa4045fdeda2fc8d012aa0d40291ac182ded0f8'
PVKSOM = f'https://raw.githubusercontent.com/noortitan/PvkSOM/{COMMIT}/'
CSV_SHA = 'af976e30e43059ec431facac110fa485a062aecdcafc38ebbbcd440407d55546'
LICENSE_SHA = '7f3f62647d6d370f2565203899fe5db849478a1443a5e5158df7cb444267bf1f'
DOI = 'https://doi.org/10.5281/zenodo.8185883'
NOTICE = f"""Perovskite Solar Cells Ageing Dataset v1.0 (2023)
Noor Titan Putri Hartono, Hans Köbler, Paolo Graniero, Mark Khenkin,
Rutger Schlatmann, Carolin Ulbrich and Antonio Abate.
Zenodo. {DOI}
CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Study https://doi.org/10.1038/s41467-023-40585-3
Original file 20230303_mySeriesDrop.pkl
Zenodo MD5 {MD5}
Atlas SHA-256 {ARCHIVE_SHA}
Byte-identical archive {MIRROR}

Atlas uses the original zero-based series indices. When provided, the MPPT
traces reproduce the authors' cleaned, resampled and gap-interpolated PCE
values in percent, converted to compressed JSON. Calendar timestamps are
omitted. Samples correspond to 10-minute bins 1 to 900 of a nominal 150 h
window. Elapsed time from the first retained sample is i / 6 hours for
zero-based index i = 0 through 899, spanning 0 to 149 h 50 min.
No further smoothing, interpolation or normalization has been applied.

The index selects and renames companion PvkSOM fields. Peak PCE is the mean
of the three highest readings. Final PCE is reading 900. Relative loss is
100 times (peak - final) divided by peak. PCE and loss use percent units.
The index also contains Atlas calculations from the first sample. The first
reading is stored in first and final retention (%) in retained. m80 and m95
are elapsed minutes to the first reading at or below 80% or 95% of that
baseline. A null means the threshold was not reached in this window. Later
recovery is possible. These fields do not represent author-reported lifetimes
or identify devices in other datasets.
{PVKSOM}dataset/PCE_df_grouping.csv
https://github.com/noortitan/PvkSOM/blob/{COMMIT}/20230227_degradation_analysis_revision_10_cleaned.ipynb

"""


def verified(path, url, digest, limit=1_000_000):
    with (path.open('rb') if path else urlopen(url, timeout=120)) as stream:
        payload = stream.read(limit + 1)
    if len(payload) > limit:
        raise ValueError(f'Unexpected size for {url}')
    if hashlib.sha256(payload).hexdigest() != digest:
        raise ValueError(f'SHA-256 mismatch for {url}')
    # Confirm Zenodo's published transfer checksum in addition to SHA-256.
    if digest == ARCHIVE_SHA and hashlib.md5(payload, usedforsecurity=False).hexdigest() != MD5:
        raise ValueError(f'Zenodo checksum mismatch for {url}')
    return payload


def summaries(payload):
    reader = csv.DictReader(io.StringIO(payload.decode('utf-8')))
    rows = sorted((dict(id=int(r['']), peak=float(r['PCE_before']),
                        end=float(r['PCE_after']), loss=float(r['PCE_delta']))
                   for r in reader), key=lambda r: r['id'])
    if [r['id'] for r in rows] != list(range(COUNT)):
        raise ValueError('Expected each PvkSOM row 0 to 2244 exactly once')
    for r in rows:
        if not (0 < r['peak'] < 100 and 0 <= r['end'] < 100 and
                abs(100 * (1 - r['end'] / r['peak']) - r['loss']) < 0.00001):
            raise ValueError(f'Invalid PvkSOM statistics at row {r["id"]}')
    return rows


def is_time(raw):
    # pandas date indexes store signed little-endian ticks. Accept ns, us,
    # ms or s storage, with an exact 10-minute cadence between all samples.
    ticks = struct.unpack(f'<{SAMPLES}q', raw)
    step = ticks[1] - ticks[0]
    return (step in (600, 600_000, 600_000_000, 600_000_000_000)
            and all(t == ticks[0] + step * i for i, t in enumerate(ticks)))


def traces(payload, rows):
    """Read plain numeric data only, ignoring all pickle instructions."""
    curves, timestamps = [], 0
    for op, arg, _ in pickletools.genops(payload):
        if op.name not in ('BYTEARRAY8', 'BINBYTES', 'BINBYTES8'):
            continue
        if len(arg) != SAMPLES * 8:
            continue
        if is_time(arg):
            timestamps += 1
            continue
        i = len(curves)
        y = struct.unpack(f'<{SAMPLES}d', arg)
        if i >= len(rows) or not all(map(math.isfinite, y)):
            raise ValueError(f'Unexpected buffer or non-finite PCE at {i}')
        top = sum(sorted(y)[-3:]) / 3
        if not (abs(top - rows[i]['peak']) < 1e-6 and
                abs(y[-1] - rows[i]['end']) < 1e-6):
            raise ValueError(f'Check curve {i}, top-three mean {top}, '
                             f'final {y[-1]}, expected {rows[i]}')
        curves.append(y)
    if timestamps != len(rows) or len(curves) != len(rows):
        raise ValueError(f'Expected {len(rows)} verified pairs, got '
                         f'{len(curves)} curves and {timestamps} time arrays')
    return curves


def encode(value):
    return json.dumps(value, allow_nan=False, separators=(',', ':')).encode()


def export(out, rows, curves, license_text):
    out.mkdir(parents=True, exist_ok=True)
    if curves:
        assert len(curves) == len(rows)
        for row, y in zip(rows, curves):
            assert y[0] > 0
            row.update(first=y[0], retained=100*y[-1]/y[0])
            for level in [80, 95]:
                row[f'm{level}'] = next((i*10 for i, v in enumerate(y)
                                         if v <= y[0]*level/100), None)
    index = dict(credit='N. T. P. Hartono et al. (2023), Perovskite Solar Cells Ageing Dataset v1.0',
                 license='https://creativecommons.org/licenses/by/4.0/', notice='NOTICE.txt',
                 changes='Atlas added first PCE, final retention and first threshold times in minutes relative to the first sample. Companion summary under BSD-2-Clause, see NOTICE.txt.',
                 source=DOI, companion=PVKSOM+'dataset/PCE_df_grouping.csv',
                 count=len(rows), hours=HOURS, samples=SAMPLES if curves else 0,
                 chunkSize=CHUNK, rows=rows)
    for start in range(0, len(curves), CHUNK):
        block = gzip.compress(encode(curves[start:start+CHUNK]), compresslevel=6, mtime=0)
        if len(block) >= 1_800_000:
            raise ValueError('Unexpectedly large curve block')
        (out / f'{start // CHUNK:03}.json.gz').write_bytes(block)
    (out / 'NOTICE.txt').write_bytes(NOTICE.encode() + license_text)
    (out / 'index.json').write_bytes(encode(index))
    print(f'Wrote {len(rows)} statistics, {len(curves)} complete traces to {out}')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument('--pickle', type=Path)
    source.add_argument('--download', action='store_true')
    source.add_argument('--archive-mirror', action='store_true')
    source.add_argument('--summary-only', action='store_true')
    p.add_argument('--csv', type=Path)
    p.add_argument('--license', type=Path)
    p.add_argument('--out', type=Path, default=Path('age'))
    args = p.parse_args()
    rows = summaries(verified(args.csv, PVKSOM+'dataset/PCE_df_grouping.csv', CSV_SHA))
    license_text = verified(args.license, PVKSOM+'LICENSE', LICENSE_SHA)
    curves = []
    if not args.summary_only:
        url = MIRROR if args.archive_mirror else ZENODO
        curves = traces(verified(args.pickle, url, ARCHIVE_SHA, 40_000_000), rows)
    export(args.out, rows, curves, license_text)


if __name__ == '__main__':
    main()
