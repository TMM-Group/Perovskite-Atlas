#!/usr/bin/env python3
"""Create SolarChemDX's public recipe index and an on-demand sample of full J–V scans.

Python 3.10+, standard library. Use a new cache directory for each live snapshot.
  python scripts/import_solar.py --cache ../solar --fetch --per-group 16
  python scripts/import_solar.py --cache ../solar
  python scripts/import_solar.py --cache ../solar --input public-summaries.zip

The offline cache contains Explore pages in list/<page>.json and redacted
/device/<id>/summary responses in public/<id>.json.gz. --input also accepts
these JSON objects directly, as arrays, or in a ZIP of JSON files. To guard
against restricted group exports, each summary MUST match a record in the
complete public Explore snapshot. Account-specific exports are unsupported.
No credentials, metadata from free-text notes or original file names are used.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import gzip
import json
import math
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen
from zipfile import ZipFile

BASE = 'https://solar.chemdx.org'
DEST = Path(__file__).resolve().parents[1] / 'public' / 'expanded'
CHUNK_LIMIT = 750_000
INPUT_LIMIT = 96_000_000
PROCESSES = {
    'surface': 'Surface treatment', 'etl_treat': 'ETL treatment', 'etl_dope': 'ETL dopants',
    'pv_solvent': 'Solvents', 'antisolvent': 'Antisolvent', 'additive': 'Additives',
    'pv_treat': 'Absorber treatment', 'htl_treat': 'HTL treatment', 'htl_dope': 'HTL dopants',
    'buffer': 'Buffer',
}
NUMERIC = {
    'molarity': 'Molarity (M)', 'spin_rpm': 'Spin (rpm)', 'spin_s': 'Spin (s)',
    'anneal_c': 'Annealing (°C)', 'anneal_min': 'Annealing (min)',
    'cells': 'Cells reported', 'median_pce': 'Median PCE (%)',
}
INDEX_KEYS = ('sid', 'public', 'group_name', 'arch', 'kind', 'network_raw', 'mat_tokens',
              'types', 'best_pce', 'best_voc', 'best_jsc', 'best_ff', *NUMERIC)


def encode(obj):
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def packed(obj):
    return gzip.compress(encode(obj), compresslevel=9, mtime=0)


def numeric(v):
    return type(v) in (int, float) and math.isfinite(v)


def check_public(obj, key):
    if obj.get('public') != 2 or not re.fullmatch(r'[A-Za-z0-9_.-]+', obj.get(key) or ''):
        raise ValueError('Expected an explicitly public SolarChemDX record')


def get(path):
    # Guest access only. Stop on errors (including rate limits). Resume using the cache.
    req = Request(BASE + path, headers={'Accept': 'application/json', 'Accept-Encoding': 'gzip',
                                        'User-Agent': 'Perovskite-Atlas/1.0'})
    time.sleep(0.5)
    with urlopen(req, timeout=60) as response:
        data = response.read(INPUT_LIMIT + 1)
        if len(data) > INPUT_LIMIT or response.geturl() != req.full_url:
            raise ValueError('Unexpected SolarChemDX response')
        if response.headers.get('Content-Encoding') == 'gzip':
            data = gzip.decompress(data)
        return json.loads(data)


def remember(cache, doc):
    """Keep only allowlisted fields from a public Explore page or device summary."""
    if 'results' in doc:
        page = int(doc['page'])
        saved = {name: doc[name] for name in ('page', 'total', 'per_page')}
        for source in doc['results']:
            check_public(source, 'sid')
        saved['results'] = [{k: row.get(k) for k in INDEX_KEYS} for row in doc['results']]
        (cache / 'list' / f'{page}.json').write_bytes(encode(saved))
        return
    check_public(doc, 'id')
    if 'measurement_data' not in doc:
        raise ValueError('Expected public /device/{id}/summary JSON')
    raw = (doc['measurement_data'] or {}).get('JV')
    if not raw:
        return
    jv = {name: raw.get(name) for name in ('kind', 'total_series', 'limited', 'downsampled')}
    best = (doc.get('best') or {}).get('key')
    jv['series'] = []
    for item in raw.get('series', []):
        series = {k: item.get(k) for k in ('dir', 'downsampled', 'original_points')}
        for axis in ('x', 'y'):
            series[axis] = {k: item[axis][k] for k in ('unit', 'values')}
        series['best'] = item.get('best') is True or bool(best and item.get('key') == best)
        jv['series'].append(series)
    output = {'id': doc['id'], 'public': 2, 'group': doc['group'], 'measurement_data': {'JV': jv}}
    (cache / 'public' / (doc['id'] + '.json.gz')).write_bytes(packed(output))


def load_input(cache, path):
    def ingest(blob):
        if len(blob) > INPUT_LIMIT:
            raise ValueError('Input JSON too large')
        doc = json.loads(blob)
        for item in doc if isinstance(doc, list) else [doc]:
            remember(cache, item)

    if path.suffix.lower() == '.zip':
        with ZipFile(path) as z:
            entries = [e for e in z.infolist() if e.filename.lower().endswith('.json')]
            # A device export may also carry a top-level manifest. Import only data members.
            if any(e.filename.startswith('records/') for e in entries):
                entries = [e for e in entries if e.filename.startswith(('records/', 'list/'))]
            if not entries or sum(e.file_size for e in entries) > 2_000_000_000:
                raise ValueError('Invalid JSON archive size')
            for e in entries:
                with z.open(e) as stream:
                    ingest(stream.read(INPUT_LIMIT + 1))
    else:
        with (gzip.open if path.suffix == '.gz' else open)(path, 'rb') as stream:
            ingest(stream.read(INPUT_LIMIT + 1))


def listing(cache, fetch):
    rows = {}
    total, per, i = None, None, 1
    while total is None or (i - 1) * per < total:
        page = cache / 'list' / f'{i}.json'
        if fetch and not page.exists():
            remember(cache, get(f'/explore/search?public_only=1&per=48&page={i}&sort=pce_desc'))
        doc = json.loads(page.read_bytes())
        if total is None:
            total, per = doc['total'], doc['per_page']
        if (doc['page'], doc['total'], doc['per_page']) != (i, total, per) or per <= 0:
            raise ValueError(f'Inconsistent public listing on page {i}')
        for row in doc['results']:
            check_public(row, 'sid')
            if row['sid'] in rows:
                raise ValueError(f'Duplicate record on page {i}')
            rows[row['sid']] = row
        i += 1
    if not rows or len(rows) != total:
        raise ValueError('Incomplete public Explore listing')
    return rows


def sample(rows, limit):
    buckets = defaultdict(list)
    for r in rows.values():
        if 'JV' in r['types'] and (r.get('cells') or 0) > 0:
            buckets[(r['group_name'], r['kind'], r['arch'])].append(r)
    ids = set()
    for group in buckets.values():
        ranked = sorted(group, key=lambda a: (-a['cells'], a['sid']))
        ids.update(r['sid'] for r in ranked[:limit])
        # Include the best PCE in each stratum even if the record contains few cells.
        reported = [r for r in group if numeric(r.get('best_pce'))]
        if limit and reported:
            ids.add(max(reported, key=lambda r: r['best_pce'])['sid'])
    return ids


def metadata(row):
    raw = row.get('network_raw') or {}
    info = {'Architecture': row.get('arch'), 'Device type': (row.get('kind') or '').replace('_', ' '),
            'Substrate': raw.get('substrate'), 'ETL': raw.get('ETL'), 'Absorber': raw.get('absorber'),
            'HTL': raw.get('HTL'), 'Electrode': raw.get('electrode')}
    tokens = defaultdict(list)
    for token in row.get('mat_tokens') or []:
        k, _, value = token.partition('|')
        if k in PROCESSES and value and value not in tokens[k]:
            tokens[k].append(value)
    info.update({name: '; '.join(tokens[k]) for k, name in PROCESSES.items()})
    info.update({name: row[key] for key, name in NUMERIC.items() if numeric(row.get(key))})
    info['Measurements'] = ', '.join(row.get('types') or [])
    info = {k: v for k, v in info.items() if numeric(v) or (isinstance(v, str) and v.strip())}
    out = {'id': row['sid'], 'group': row['group_name'], 'info': info, 'count': 0}
    for metric in ('pce', 'voc', 'jsc', 'ff'):
        value = row.get('best_' + metric)
        if numeric(value):
            out[metric] = value
    return out


def curves(source, row):
    raw = json.loads(gzip.decompress(source.read_bytes()))
    check_public(raw, 'id')
    if raw['id'] != row['sid'] or raw['group'] != row['group_name'] or 'JV' not in row['types']:
        raise ValueError('Summary does not match the public listing')
    jv = raw['measurement_data']['JV']
    if (jv.get('kind') != 'curves' or jv.get('limited') or jv.get('downsampled')
            or jv.get('total_series') != len(jv.get('series', []))):
        raise ValueError(f"{row['sid']} missing or incomplete J–V data")
    scans = []
    for i, s in enumerate(jv['series'], 1):
        x, y = s['x']['values'], s['y']['values']
        units = (s['x']['unit'], s['y']['unit'])
        if units not in (('V', 'A/cm2'), ('V', 'mA/cm2')):
            raise ValueError(f"{row['sid']} unknown J–V units {units}")
        if s.get('downsampled') or len(x) != len(y) or len(x) != s['original_points'] or len(x) < 2:
            raise ValueError(f"{row['sid']} incomplete J–V series {i}")
        if not all(map(numeric, x)) or not all(map(numeric, y)):
            raise ValueError(f"{row['sid']} invalid J–V point in series {i}")
        if units[1] == 'A/cm2':
            y = [float(f'{v * 1000:.15g}') for v in y]
        direction = {'forward': 'Forward', 'reverse': 'Reverse'}.get(s.get('dir'), 'Scan')
        label = f'{direction} · {i}' + (' (best)' if s.get('best') else '')
        scans.append({'label': label, 'points': list(zip(x, y))})
    scans.sort(key=lambda s: not s['label'].endswith('(best)'))
    return scans


def build(rows, cache, dest, ids, limit=None):
    index = {sid: metadata(r) for sid, r in rows.items()}
    chunks, pending = {}, []
    weights = scans_total = points_total = 0

    def flush(records):
        if not records:
            return
        data = packed(records)
        if len(data) > CHUNK_LIMIT:
            if len(records) == 1:
                raise ValueError('Device exceeds the per-chunk size limit')
            split = len(records) // 2
            flush(records[:split])
            flush(records[split:])
            return
        name = f'solar/{len(chunks)+1:04d}.json.gz'
        chunks[name] = data
        for r in records:
            index[r['id']].update(count=len(r['scans']), chunk=name)

    for sid in sorted(ids):
        scans = curves(cache / 'public' / (sid + '.json.gz'), rows[sid])
        if not scans:
            raise ValueError(f'{sid} has no J–V data')
        scans_total += len(scans)
        points_total += sum(len(s['points']) for s in scans)
        record = {'id': sid, 'scans': scans}
        size = len(gzip.compress(encode(record), compresslevel=3, mtime=0))
        if weights + size > CHUNK_LIMIT:
            flush(pending)
            pending, weights = [], 0
        pending.append(record)
        weights += size
    flush(pending)

    notice = {
        'source': 'SolarChemDX, Korea Research Institute of Chemical Technology (KRICT)',
        'credit': 'Contributing groups retain ownership. See each original device page for full credit.',
        'groups': dict(sorted(Counter(r['group'] for r in index.values()).items())),
        'license': 'CC BY 4.0', 'license_url': 'https://creativecommons.org/licenses/by/4.0/',
        'source_url': BASE + '/', 'api': BASE + '/api', 'device': BASE + '/device/{id}',
        'listing': BASE + '/explore/search?public_only=1&per=48&page={page}&sort=pce_desc',
        'summary': BASE + '/device/{id}/summary',
        'scope': 'Public records including films and modules. A record can cover multiple cells and scans.',
        'counting': 'Counts refer to source series entries. Repeated point sequences are preserved under their original records.',
        'changes': 'Selected recipe fields and source-reported best metrics. All measurement_data.JV.series points in the source order and API precision. A/cm² converted to mA/cm², voltage in V. Scan labels use direction, source ordinal and best flag. No personal fields.',
        'selection': (f'Up to {limit} J–V records per group, device type and architecture. '
                      'Ranked by number of cells reported, with source ID as a tiebreaker. '
                      'Add the highest PCE record in each stratum when available.'
                      if limit else 'Record count and chunk fields identify the bundled subset.'),
        'selection_replay': 'Use --ids-from solar.json.gz to reproduce this scan selection against the public listing.',
        'records': len(rows), 'records_with_jv': sum('JV' in r['types'] for r in rows.values()),
        'records_with_pce': sum('pce' in r for r in index.values()),
        'records_tagged_stability': sum('Stability' in r['types'] for r in rows.values()),
        'bundled_records': len(ids), 'scans': scans_total, 'points': points_total,
    }
    payload = packed(list(index.values()))
    size = sum(map(len, chunks.values())) + len(payload)
    if size > 35_000_000:
        raise ValueError('Publication size limit exceeded. Reduce the selection.')
    (dest / 'solar').mkdir(exist_ok=True, parents=True)
    for name, data in chunks.items():
        (dest / name).write_bytes(data)
    (dest / 'solar.json.gz').write_bytes(payload)
    (dest / 'solar-notice.json').write_text(json.dumps(notice, ensure_ascii=False, indent=2) + '\n',
                                            encoding='utf-8')
    for old in (dest / 'solar').glob('[0-9][0-9][0-9][0-9].json.gz'):
        if old.relative_to(dest).as_posix() not in chunks:
            old.unlink()
    print(f'{len(rows)} records, {len(ids)} with {scans_total} scans ({points_total} points), '
          f'{len(chunks)} chunks, {size} compressed bytes')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cache', type=Path, required=True)
    ap.add_argument('--dest', type=Path, default=DEST)
    ap.add_argument('--input', type=Path, action='append', default=[])
    ap.add_argument('--fetch', action='store_true', help='Retrieve missing public pages and selected summaries')
    choice = ap.add_mutually_exclusive_group()
    choice.add_argument('--per-group', type=int, help='Largest reported cell counts per group, type and architecture, plus each PCE leader')
    choice.add_argument('--ids-from', type=Path, help='Replay the scan selection from a solar.json.gz index')
    args = ap.parse_args()
    for folder in ('list', 'public'):
        (args.cache / folder).mkdir(parents=True, exist_ok=True)
    for path in args.input:
        load_input(args.cache, path)
    rows = listing(args.cache, args.fetch)
    limit = None
    if args.ids_from:
        ids = {r['id'] for r in json.loads(gzip.decompress(args.ids_from.read_bytes())) if r['count']}
    elif args.per_group is not None or args.fetch:
        limit = 16 if args.per_group is None else args.per_group
        if limit < 0:
            ap.error('--per-group must be nonnegative')
        ids = sample(rows, limit)
    else:
        ids = {f.name[:-8] for f in (args.cache / 'public').glob('*.json.gz')}
    if ids - rows.keys():
        raise ValueError('Selected ID is absent from the public listing')
    if args.fetch:
        for sid in sorted(ids):
            if not (args.cache / 'public' / (sid + '.json.gz')).exists():
                remember(args.cache, get('/device/' + sid + '/summary'))
    build(rows, args.cache, args.dest, ids, limit)


if __name__ == '__main__':
    main()
