#!/usr/bin/env python3
"""Build the perovskite T80 index from Peng and Kyaw, Zenodo 22158454.

    python scripts/import_life_t80.py --download
    python scripts/import_life_t80.py --zip C1_Reproducibility_Package_Candidate_v42.zip
    python scripts/import_life_t80.py --zip local.zip --inspect

Only data tables from the checksum-pinned CC BY 4.0 release are read. This
script never executes archived code or extracts its contents to the disk.
"""
from __future__ import annotations

import argparse
from collections import Counter
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import re
from urllib.request import urlopen
from zipfile import ZipFile

DEST = Path(__file__).resolve().parents[1] / 'public' / 'expanded'
DOI = '10.5281/zenodo.22158454'
SOURCE = 'C1_Reproducibility_Package_Candidate_v42.zip'
SHA256 = '435fa8251ec5c9d939f2b029a2c90dd3761f7579fe55756eaf88758059bd5366'
URL = 'https://zenodo.org/records/22158454/files/' + SOURCE + '?download=1'


ROOT = 'C1_Reproducibility_Package_Candidate_v42/data/'
TABLES = {
    'Development': ('development/empirical_t80_training_records_v1.jsonl', 366, 101),
    'Renewal': ('enhancements/perovskite_external_renewal/strict_t80_external_records_v2.jsonl', 57, 21),
    'External': ('external/strict_t80_external_records_v1.jsonl', 15, 5)
}
PROTOCOL = {
    'mode': 'Test mode', 'standard_reported': 'Protocol standard',
    'temperature_c': 'Temperature (°C)', 'temperature_note': 'Temperature note',
    'relative_humidity_pct': 'Relative humidity (%)', 'relative_humidity_note': 'Humidity note',
    'illumination': 'Illumination', 'illumination_intensity': 'Light intensity',
    'atmosphere': 'Atmosphere', 'encapsulation': 'Encapsulation',
    'bias_or_tracking': 'Bias or tracking', 'time_origin': 'Time origin'
}
# The six rows for this paper omit its DOI. Matched by exact title against
# https://api.crossref.org/works/10.1039/D4EE00666F, retrieved 2027-01-01.
CROSSREF = '10.1039/d4ee00666f'
TITLE = ('Suppressing charge recombination in a methylammonium-free wide-bandgap '
         'perovskite film for high-performance and stable perovskite solar cells')


def bounds(e):
    """Retain all four source status codes and their two bounds.

    t80/censored cover only exact and right-censored observations. The left
    and interval cases require bounds, so their scalar fields remain null.
    """
    status, lo, hi = e['status'], e['lower_time_h'], e['upper_time_h']
    valid = (
        e['name'] == 'T80' and e['threshold_retention'] == .8 and not e['extrapolated']
        and e['reference_basis'] == 'source_initial' and math.isfinite(lo)
        and e['upper_is_infinite'] == (hi is None) and (hi is None or math.isfinite(hi))
        and (
            (status == 'right_censored' and hi is None and lo > 0)
            or (status == 'left_censored' and lo == 0 and hi > 0)
            or (status == 'interval_event' and 0 <= lo < hi)
            or (status == 'exact_event' and 0 < lo == hi)
        )
    )
    if not valid:
        raise ValueError(f'Invalid T80 endpoint {e}')
    single = status in ('right_censored', 'exact_event')
    return dict(status=status, lower=lo, upper=hi, t80=lo if single else None,
                censored=(status == 'right_censored') if single else None)


def source_location(value):
    """Only document type and page/figure coordinates, without narrative notes."""
    position = re.split(r'[:;]| explicit | embedded ', value, maxsplit=1)[0]
    if not re.match(r'^(?:(?:Main|SI) )?(?:PDF pp?\.\d|DOCX paragraph \d)', position):
        raise ValueError('Unexpected source coordinate')
    return position.strip()


def build(z):
    rows, sources, seen = [], {}, set()
    for cohort, (path, size, studies) in TABLES.items():
        sources[cohort] = ROOT+path
        with z.open(ROOT+path) as f:
            table = [json.loads(line) for line in f if line.strip()]
        if len(table) != size or len({r['paper_id'] for r in table}) != studies:
            raise ValueError(f'{cohort}: unexpected number of papers or records')
        by_paper = {r['paper_id']: (r['doi'], r['title']) for r in table if r['doi']}
        papers = set()
        for i, r in enumerate(table, 1):
            e, p, a = r['endpoint'], r['protocol'], r['arm']
            if r['curation'].get('duplicate_of_endpoint_id') or not r['decision'].startswith('INCLUDE_EMPIRICAL'):
                raise ValueError(f'Unexpected duplicate or excluded source {r["record_id"]}')
            doi, title = r['doi'], r['title']
            provenance = None
            if not doi and r['paper_id'] == 'DL-PAPER-0327':
                doi, title = by_paper[r['paper_id']]
                provenance = 'Paper ID matched to primary records in the same cohort'
            if not doi and r['paper_id'] == 'DL-PAPER-0970' and title == TITLE:
                doi, provenance = CROSSREF, 'Crossref exact title match by Atlas'
            if not doi or not re.fullmatch(r'10\.\d{4,9}/\S+', doi):
                raise ValueError(f'Unexpected source DOI for {r["paper_id"]}')
            papers.add(doi.lower())
            info = {
                'Paper': title, 'Source location': source_location(r['source_evidence']['source_coordinate']),
                'Test arm': a['label_verbatim'] or a['identity_raw'],
                'Role': a['role'] if a['role'] != 'not_used_as_model_feature' else None,
                'Reference': 'Source initial efficiency', 'Derivation': e['derivation_state'],
                'Source record': r['record_id'], 'Paper ID': r['paper_id'],
                'DOI provenance': provenance
            }
            for column, label in PROTOCOL.items():
                value = p.get(column)
                if isinstance(value, list):
                    value = '–'.join(map(str, value))
                if value not in (None, '', 'not_reported', 'unknown'):
                    info[label] = value
            info = {k: v for k, v in info.items() if v is not None and v != ''}
            rows.append(dict(id=f'PSC-{cohort[0]}{i:03d}', cohort=cohort, doi=doi, info=info, **bounds(e)))
        if len(papers) != studies or papers & seen:
            raise ValueError(f'{cohort}: overlapping papers or DOI mismatch')
        seen.update(papers)
    if len({r['info']['Source record'] for r in rows}) != len(rows):
        raise ValueError('A source record was imported more than once')
    return rows, sources


def inspect(z):
    for path in sorted(z.namelist()):
        if path.lower().endswith('.jsonl') and 'opv' not in path.lower():
            with z.open(path) as f:
                first = json.loads(f.readline())
                print(path, 1 + sum(1 for _ in f), sorted(first.keys()))


def export(rows, sources, out):
    if len(set(row['id'] for row in rows)) != len(rows):
        raise ValueError('T80 record IDs must be unique')
    payload = json.dumps(rows, allow_nan=False, ensure_ascii=False, separators=(',', ':')).encode()
    counts = Counter(row['cohort'] for row in rows)
    censored = Counter(row['cohort'] for row in rows if row['censored'] is True)
    notice = dict(
        title='Evidence-pipeline benchmark for literature-trained perovskite solar-cell stability prediction',
        authors='Xiangkai Peng and Aung Ko Ko Kyaw', year=2026,
        copyright='Copyright (C) 2026 Peng Xiangkai and Aung Ko Ko KYAW',
        license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/',
        doi=DOI, version='2.1.0', archive=SOURCE, sha256=SHA256,
        tables=sources, records=counts, rightCensored=censored,
        papers=len({r['doi'].lower() for r in rows}),
        endpointTypes=Counter(r['status'] for r in rows),
        doiEnrichment={'DL-PAPER-0327': 'Two SI rows linked to DOI via the same paper ID.',
                       'DL-PAPER-0970': 'Six records linked by exact title to https://api.crossref.org/works/'+CROSSREF},
        interpretation='Use status, lower and upper bounds in hours. Upper null denotes unbounded follow-up. '
                       'For left-censored and interval records, t80 and censored are null. '
                       'No interpolation, midpoint imputation or extrapolation. '
                       'Use the published status and bounds, not the event_observed flag, '
                       'whose treatment of left-censoring differs between cohorts.',
        changes='Atlas selects perovskite literature endpoints, adds local IDs, and renames '
                'columns. Source locations omit narrative annotations. '
                'The t80 field is the time in hours. Where censored is true it is a '
                'lower bound, not a measured crossing. Records are observations, not necessarily '
                'unique devices. The OPV application and repeated analysis subsets are excluded.')
    out.mkdir(parents=True, exist_ok=True)
    (out/'life-t80.json.gz').write_bytes(gzip.compress(payload, compresslevel=9, mtime=0))
    (out/'life-t80-notice.json').write_text(json.dumps(notice, indent=2)+'\n')
    print(f'{len(rows)} perovskite T80 records, {sum(censored.values())} right-censored')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    src = cli.add_mutually_exclusive_group(required=True)
    src.add_argument('--zip', type=Path, help=SOURCE)
    src.add_argument('--download', action='store_true', help='Download from Zenodo')
    cli.add_argument('--inspect', action='store_true', help='Print potential source tables only')
    cli.add_argument('--out', type=Path, default=DEST)
    args = cli.parse_args()
    with (args.zip.open('rb') if args.zip else urlopen(URL, timeout=240)) as stream:
        data = stream.read(40_000_000)
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError('SUSTech v2.1.0 checksum mismatch')
    with ZipFile(io.BytesIO(data)) as z:
        if args.inspect:
            inspect(z)
            return
        rows, sources = build(z)
    export(rows, sources, args.out)


if __name__ == '__main__':
    main()
