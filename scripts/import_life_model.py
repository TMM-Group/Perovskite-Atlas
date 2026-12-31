#!/usr/bin/env python3
"""Cross-validate early-cycle PCE retention against last-value persistence.

Build after import_life.py, with the same source ZIP files. Requires NumPy.
    python scripts/import_life_model.py --v1 dataset.zip --v2 dataset_SAM.zip
    python scripts/import_life_model.py --download

The prediction is for the tenth observed light segment relative to the first.
It is not a lifetime, a crossing time or a field forecast. Input segments and
outcomes are computed from full-resolution pair data, never display points.
No tuning on held-out records. The fixed ridge penalty is 1 and the intercept
is not penalized. Each training fold supplies its own predictor mean / scale.
Within each fold, all occurrences of the same D number are held out across
both experiments and all temperatures, including every pixel of that device.
D numbers can denote different physical devices across experiments. Grouping
matching numbers is deliberately conservative. Shared protocols and batches
remain, so this does not test generalization to independent laboratories.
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
from statistics import median
from zipfile import ZipFile

import numpy as np
from import_life import ARCHIVE_SHA256, CYCLE, DEST, RECORDS, download, metadata, read_points

FEATURES = ['Temperature (°C)', 'Initial segment median PCE (%)', 'Segment 2 retention (%)',
            'Segment 3 retention (%)', 'NiOx', 'NiOx-SAM', 'v2']


def evaluate_segment(points, gap, light):
    starts = [0]
    for i in range(1, len(points)):
        if points[i][0] - points[i - 1][0] >= gap:
            starts.append(i)
            if len(starts) == 11:
                break
    if len(starts) < 10:
        return None, 'Fewer than 10 light segments'
    if len(starts) == 10:
        starts.append(len(points))
    medians = []
    for i in (0, 1, 2, 9):
        part = points[starts[i]:starts[i + 1]]
        if len(part) < 5 or part[-1][0] - part[0][0] < light * 0.6:
            return None, 'Insufficient segment coverage'
        medians.append(median(v for t, v in part))
    if medians[0] <= 0:
        return None, 'Nonpositive reference efficiency'
    return medians, None


def measurements(index, sources, data):
    records, excluded = [], Counter()
    for version in RECORDS:
        raw = data[version]
        src = sources[version]
        if src['sha256'] != ARCHIVE_SHA256[version] or hashlib.sha256(raw).hexdigest() != src['sha256']:
            raise ValueError('Use the same source ZIP files as the MPPT release')
        with ZipFile(io.BytesIO(raw)) as z:
            for item in index:
                if item['version'] != version:
                    continue
                path = item['info']['File']
                uid, temp, layer = metadata(path, version)
                if uid != item['id'] or layer != item['layer'] or temp != item['temperature']:
                    raise ValueError('Source and MPPT index disagree')
                with z.open(path) as stream:
                    points, _, _, _ = read_points(stream, path)
                light, gap = CYCLE[temp]
                values, why = evaluate_segment(points, gap, light)
                if why:
                    excluded[why] += 1
                    continue
                initial, second, third, target = values
                factors = [temp, initial * src['effToPercentMultiplier'], second * 100 / initial,
                           third * 100 / initial, int(layer == 'NiOx'), int(layer == 'NiOx-SAM'),
                           int(version == 'v2')]
                group = re.search(r'-(D\d+)-', uid)[1]
                records.append(dict(id=uid, version=version, layer=layer, temperature=temp,
                                    group=group, x=factors,
                                    baseline=factors[3], observed=target * 100 / initial))
    return records, excluded


def score(rows, key):
    y = np.array([r['observed'] for r in rows])
    err = y - np.array([r[key] for r in rows])
    ss = np.sum((y - y.mean())**2)
    return dict(mae=round(float(np.mean(np.abs(err))), 5),
                rmse=round(math.sqrt(float(np.mean(err**2))), 5),
                r2=round(float(1 - np.sum(err**2)/ss), 5) if ss > 0 else None)


def ridge(x, y):
    """Fit standardized ridge, then express the linear map in the original units."""
    mu, spread = x.mean(axis=0), x.std(axis=0)
    scale = np.where(spread > 0, spread, 1)
    z = (x - mu) / scale
    coef = np.linalg.solve(z.T @ z + np.eye(len(FEATURES)), z.T @ (y - y.mean())) / scale
    return float(y.mean() - mu @ coef), coef


def fit(records):
    groups = sorted({r['group'] for r in records})
    if len(groups) < 4 or len(records) < 50:
        raise ValueError('Insufficient data for a grouped benchmark')
    x = np.array([r['x'] for r in records])
    y = np.array([r['observed'] for r in records])
    predictions = np.full(len(records), np.nan)
    for group in groups:
        test = np.array([r['group'] == group for r in records])
        intercept, coefficients = ridge(x[~test], y[~test])
        predictions[test] = intercept + x[test] @ coefficients
    if not np.isfinite(predictions).all():
        raise ValueError('Non-finite evaluation result')
    for row, pred in zip(records, predictions):
        row['predicted'] = float(pred)
    return groups


def feature_ranges(records):
    return [[min(col), max(col)] for col in zip(*(r['x'] for r in records))]


def calculator(records):
    """All-row fit for an interactive calculator, separate from evaluation."""
    x = np.array([r['x'] for r in records])
    y = np.array([r['observed'] for r in records])
    intercept, coef = ridge(x, y)
    strata = sorted({(r['version'], r['temperature'], r['layer']) for r in records})
    domains = []
    for v, t, layer in strata:
        subset = [r for r in records if (r['version'], r['temperature'], r['layer']) == (v,t,layer)]
        domains.append(dict(version=v, temperature=t, layer=layer, n=len(subset),
                            lightHours=CYCLE[t][0], ranges=feature_ranges(subset)))
    return dict(intercept=intercept, coeff=coef.tolist(), n=len(records),
                ranges=feature_ranges(records), domains=domains,
                examples=[dict(id=r['id'], values=r['x']) for r in records],
                usage='Use intercept + dot(coeff, values) in the listed feature order. '
                      'Segment 2 and 3 inputs divide each segment median by segment 1 and multiply '
                      'by 100. SAM has both contact flags zero. Only v2 has the v2 flag set. '
                      'Values above 100% indicate recovery relative to the first segment. '
                      'The all-row fit uses the outcomes of the examples. Its outputs differ '
                      'from the held-out predictions used for the displayed benchmark.',
                limits='For exploratory use with matching cycling protocols and observed contact, '
                       'temperature and archive combinations. Marginal ranges do not guarantee '
                       'a jointly supported input. Temperature and light duration co-vary, so '
                       'coefficients cannot isolate temperature effects. The 65 °C subset has '
                       'negative held-out R². Do not infer T80 or field service life.')


def stats(rows):
    return dict(n=len(rows), model=score(rows,'predicted'), baseline=score(rows,'baseline'))


def benchmark(index, sources, data):
    records, excluded = measurements(index, sources, data)
    groups = fit(records)
    by_temp = [dict(temperature=temp, **stats([r for r in records if r['temperature'] == temp]))
               for temp in sorted({r['temperature'] for r in records})]
    rows = [dict(id=r['id'], group=r['group'], temperature=r['temperature'],
                 observed=round(r['observed'], 6), baseline=round(r['baseline'], 6),
                 predicted=round(r['predicted'], 6)) for r in records]
    return dict(name='Early-cycle ridge regression',
                method='Each fold holds out one device number across both archives, all temperatures '
                       'and all pixels. Train-fold standardized features and ridge penalty 1. '
                       'Persistence carries segment 3 retention forward. Errors in percentage points.',
                target='Median MPPT PCE in light segment 10 as a percentage of the median in segment 1.',
                features=FEATURES, groups=len(groups), **stats(records), predictions=rows,
                byTemperature=by_temp, excluded=excluded, fit=calculator(records),
                eligibility='At least 10 observed segments and a positive reference. Segments 1, 2, '
                            '3 and 10 require five readings spanning at least 60% of nominal light time.',
                limits='Segment duration depends on temperature. These retrospective comparisons '
                       'share experimental protocols and do not estimate service lifetime.',
                data='Hartono et al. · 10.5281/zenodo.10902908 and 10.5281/zenodo.21242242 · '
                     'CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/ · Atlas calculations.')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--v1', type=Path)
    cli.add_argument('--v2', type=Path)
    cli.add_argument('--download', action='store_true')
    cli.add_argument('--out', type=Path, default=DEST)
    args = cli.parse_args()
    if not args.download and not (args.v1 and args.v2):
        cli.error('Supply --v1 and --v2 or --download')
    payload = {v: getattr(args,v).read_bytes() if getattr(args,v) else download(v) for v in RECORDS}
    with gzip.open(args.out/'life-mppt.json.gz') as f:
        index = json.load(f)
    sources = json.loads((args.out/'life-mppt-notice.json').read_text())['sources']
    result = benchmark(index, sources, payload)
    raw = json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    (args.out/'life-model.json').write_text(raw+'\n')
    print({k: v for k, v in result.items() if k not in ('fit','predictions','features','method','target','limits','data')})


if __name__ == '__main__':
    main()
