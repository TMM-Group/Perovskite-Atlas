"""Build the compact Sources & Credits index from the packaged public data.

Run python scripts/build_source_index.py. Source order determines which
T80 record opens for a paper and the order of files for each EQE deposit.
"""
from collections import Counter
import gzip
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public' / 'expanded'
OUTPUT = ROOT / 'src' / 'sourceIndex.json'
LIMIT = 50_000


def read(name):
    opener = gzip.open if name.endswith('.gz') else open
    with opener(DATA / name, 'rt', encoding='utf-8') as stream:
        return json.load(stream)


def papers():
    entries = {}
    for row in read('life-t80.json.gz'):
        doi = row['doi'].strip().lower()
        title = row['info']['Paper'].strip()
        item = entries.setdefault(doi, dict(doi=doi, title=title, n=0, id=row['id']))
        if not doi or not title or title != item['title']:
            raise ValueError(f'Missing or conflicting T80 metadata for {doi}')
        item['n'] += 1
    return list(entries.values())


def spectra():
    entries = {}
    for row in read('eqe-notice.json')['sources']:
        key = row['doi'].strip().lower()
        meta = {k: row[k] for k in ('doi', 'title', 'authors', 'year', 'publisher')}
        entry = entries.setdefault(key, dict(**meta, group=row['group'], files=[]))
        if not key or any(entry[k] != v for k, v in meta.items()):
            raise ValueError(f'Missing or conflicting EQE metadata for {key}')
        entry['files'].append(dict(label=row['group'], url=row['download'], n=len(row['curves'])))
        if len(entry['files']) > 1:
            # Keep figure-specific labels on files, not on the shared citation.
            entry['group'] = entry['group'].split(' · ')[0]
    return list(entries.values())


def encode(data):
    return (json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')


def main():
    solar = read('solar.json.gz')
    labels = Counter()
    for row in solar:
        label = row['info'].get('Absorber')
        if isinstance(label, str) and label.strip():
            labels[label.strip()] += 1
    index = dict(t80=papers(), eqe=spectra(), solar=sorted({row['group'] for row in solar}),
                 materials=sorted(labels, key=lambda label: (-labels[label], label)))
    if len(encode(index)) > LIMIT:
        index['materials'] = index['materials'][:100]
    data = encode(index)
    if len(data) > LIMIT:
        raise ValueError('Source index exceeds the size budget')
    OUTPUT.write_bytes(data)
    for key, entries in index.items():
        print(key, len(entries), len(encode(entries)) - 1, 'bytes')
    print(OUTPUT.name, len(data), 'bytes')


if __name__ == '__main__':
    main()
