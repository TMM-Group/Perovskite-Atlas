#!/usr/bin/env python3
"""Import published EQE/IPCE spectra, preserving the supplied wavelength grids.

Python 3.10+. Install openpyxl==3.1.5 and py7zr==1.1.5.
  python scripts/import_eqe.py --input /path/to/source/files
  python scripts/import_eqe.py --input /path/to/cache --download

See import_eqe_sources.py for the exact filenames, checksums, DOI records,
authors and licenses. A partial import never replaces the current collection.
Only listed data columns are read. No workbook macros or formulas are run.
"""
from __future__ import annotations

import argparse
import csv
from hashlib import sha256
from io import BytesIO, StringIO
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
import py7zr

from import_eqe_sources import SOURCES

DEST = Path(__file__).resolve().parents[1] / 'public' / 'expanded'
CARBON = 'Files CarbonCells/EQE/EQE_data.xlsx'
S30 = 'Figures_SI/Figure_S30_rawdata.xlsx'
CHANGES = ('Selected published wavelength and EQE or IPCE columns and converted them to JSON. '
           'Source order, signs and supplied numerical pairs retained.')


def verified(raw, checksum, filename):
    if sha256(raw).hexdigest() != checksum:
        raise ValueError(f'{filename}: unexpected SHA-256 digest')
    return raw


def read_source(folder, meta, download):
    path = folder / meta['filename']
    if download and not path.exists():
        with urlopen(meta['download'], timeout=90) as response:
            raw = response.read(100_000_001)
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(verified(raw, meta['sha256'], path.name))
    return verified(path.read_bytes(), meta['sha256'], path.name)


def sheet(raw, name, last):
    wb = load_workbook(BytesIO(raw), data_only=True, read_only=True, keep_links=False)
    try:
        return list(wb[name].iter_rows(max_row=last, values_only=True))
    finally:
        wb.close()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def spectrum(key, tag, label, location, rows, xcol, ycol, first, last, notes, warning=None):
    # Source column and row coordinates are one-based, inclusive.
    meta = SOURCES[key]
    x, y = [], []
    for row in range(first, last + 1):
        a, b = rows[row - 1][xcol - 1], rows[row - 1][ycol - 1]
        w, value = float(a), float(b)
        require(math.isfinite(w) and w > 0 and math.isfinite(value), f'{key} invalid pair in row {row}')
        x.append(w)
        y.append(value)
    require(len(x) > 1 and all(i < j for i, j in zip(x, x[1:])), f'{key} wavelength order')
    a, b = get_column_letter(xcol), get_column_letter(ycol)
    url = 'https://doi.org/' + meta['doi']
    src = f"{meta['filename']} · {location}{a}{first}:{a}{last}, {b}{first}:{b}{last}"
    authors = ' '.join(meta['authors'][0].split(', ')[::-1]) if len(meta['authors']) == 1 else (
        meta['authors'][0].split(',')[0] + ' et al.')
    credit = (f"{authors} ({meta['year']}). {meta['title']}. {meta['publisher']}. {url} · "
              f"{meta['license']} {meta['licenseUrl']} · {CHANGES}")
    out = dict(id='eqe-' + key + '-' + tag, kind='eqe', label=label, group=meta['group'],
               source=src, x=x, y=y, xUnit='nm', yUnit='%', notes=notes,
               doi=meta['doi'], authors='; '.join(meta['authors']), title=meta['title'],
               license=meta['license'], licenseUrl=meta['licenseUrl'],
               url=url, credit=credit, sha256=meta['sha256'])
    if warning:
        out['warning'] = warning
    return out


def extract(key, raw):
    if key == 'azpi':
        rows = sheet(raw, 'EQE', 58)
        require(rows[1][10:12] == ('Wavelength (nm)', 'EQE (%)'), 'Bath EQE header')
        yield spectrum(key, 'best', 'Best pixel', 'EQE · ', rows, 11, 12, 3, 58,
                       'Best overall pixel in the azetidinium study. The worksheet does not identify its composition.')
    elif key == 'carbon':
        # The archive digest is verified before reading the one worksheet.
        with TemporaryDirectory() as folder:
            with py7zr.SevenZipFile(BytesIO(raw), mode='r') as archive:
                archive.extract(path=folder, targets=[CARBON])
            data = verified((Path(folder) / CARBON).read_bytes(),
                            'f950b2d542162e4132fa96973aeeb2ac5c7a108421386930207d64dc6fefa608', CARBON)
        rows = sheet(data, 'Sheet1', 35)
        require(rows[1][8:10] == ('nm', '%') and rows[34][8] == 'end data', 'Carbon worksheet boundaries')
        for col, label in enumerate(['100-2', '200-2', '300-2', '400-1'], 10):
            require(rows[2][col - 1] == label, 'Carbon device label')
            yield spectrum(key, label, 'CsPbBr₃ · ' + label, CARBON + ' · Sheet1 · ', rows, 9, col, 4, 34,
                           'Screen-printed carbon contact. Sample IDs follow the four worksheet column headers.')
    elif key == 'semi':
        rows = list(csv.reader(StringIO(raw.decode('utf-8-sig'))))
        require(rows[0] == ['wavelength [nm]', 'EQE [%]'], 'Semitransparent EQE header')
        require(all(row[0] == '--' for row in rows[1102:]), 'Unexpected extra wavelength')
        yield spectrum(key, 'ab', 'Semitransparent cell', '', rows, 1, 2, 2, 1102,
                       'Supplied wavelength grid. Excludes 268 trailing rows marked “--” in the wavelength column.')
    elif key == 'shin':
        rows = list(csv.reader(StringIO(raw.decode('utf-8-sig'))))
        require(rows[0][:6] == ['Lambda(nm)', '--', 'Jsc', '', 'Wavelength (nm)', '--'], 'Paired EQE header')
        require(rows[62][0] == '' and rows[122][4] == 'end', 'Paired EQE end markers')
        for pair, col, last in [('A–B', 1, 62), ('E–F', 5, 122)]:
            yield spectrum(key, pair.replace('–', '').lower(), 'EQE · columns ' + pair, '', rows,
                           col, col + 1, 2, last,
                           'The file identifies lab and NRL measurements without assigning a lab to each pair. '
                           'EQE values are read as percentages. The current integral in column C is excluded.')
    elif key in ('fig4', 's30'):
        fig, data, location = '4', raw, 'IPCE · '
        warnings = {}
        if key == 's30':
            fig, location = 'S30', S30 + ' · IPCE · '
            with ZipFile(BytesIO(raw)) as archive:
                data = verified(archive.read(S30),
                                'd2517042e6c8f62880c51663c79e53bc73894560227ac3fb7ab8e5b4ce51e78c', S30)
            warnings = {'PDA': 'Anomalous source data. IPCE reaches −364.3%. Exclude from quantitative comparisons.',
                        'NDI': 'The source reports negative IPCE values down to −9.519%.'}
        rows = sheet(data, 'IPCE', 67)
        require(rows[1][0] == 'nm', f'Fig. {fig} wavelength unit')
        for col, name in zip([2, 4, 6, 8], ['Control', 'PDA', 'NI', 'NDI']):
            require([str(row[col - 1]).strip() for row in rows[:3]] == ['IPCE', '%', name],
                    f'Fig. {fig} IPCE label')
            yield spectrum(key, name.lower(), name + ' · IPCE', location, rows, 1, col, 5, 67,
                           f'Figure {fig}. IPCE percentages from the published worksheet.', warnings.get(name))
    else:
        raise ValueError('No parser for ' + key)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--input', type=Path, required=True, help='Directory containing the original files')
    ap.add_argument('--download', action='store_true', help='Fetch missing files from their repositories')
    ap.add_argument('--dest', type=Path, default=DEST)
    args = ap.parse_args()
    curves, sources = [], []
    for key, meta in SOURCES.items():
        raw = read_source(args.input, meta, args.download)
        rows = list(extract(key, raw))
        require(rows, 'Empty source ' + key)
        curves.extend(rows)
        sources.append({**meta, 'bytes': len(raw), 'curves': [r['id'] for r in rows],
                        'points': sum(len(r['x']) for r in rows)})
    require(len({r['id'] for r in curves}) == len(curves), 'Duplicate curve ID')
    require(len({(tuple(r['x']), tuple(r['y'])) for r in curves}) == len(curves), 'Repeated spectrum')
    notice = {'changes': CHANGES, 'count': len(curves), 'points': sum(len(r['x']) for r in curves),
              'sources': sources}
    args.dest.mkdir(parents=True, exist_ok=True)
    for path, doc in [('eqe.json', curves), ('eqe-notice.json', notice)]:
        data = json.dumps(doc, ensure_ascii=False, allow_nan=False,
                          **({'indent': 2} if doc is notice else {'separators': (',', ':')}))
        (args.dest / path).write_text(data + '\n', encoding='utf-8')
    print(f"{len(sources)} files, {len(curves)} spectra, {notice['points']} wavelength–EQE pairs")


if __name__ == '__main__':
    main()
