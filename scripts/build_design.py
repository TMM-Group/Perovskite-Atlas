"""Build the PDP design screen. Run python scripts/build_design.py from this repo."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

ROOT = Path(__file__).resolve().parents[1]
KEYS = ['composition', 'architecture', 'etl', 'htl']


def build(path):
    x = pd.read_parquet(path)
    data = x.loc[
        x.dataset.eq('PDP v1.0.1') & x.module.eq(False) & x.flexible.eq(False)
        & x.semitransparent.eq(False) & x.spectra.eq('AM 1.5') & x.intensity.eq(100)
        & x.architecture.isin(['n-i-p', 'p-i-n']) & x.composition_note.isna()
        & x.pce.between(0, 100), KEYS + ['doi', 'pce', 'year']
    ].dropna(subset=KEYS + ['doi', 'pce']).copy()
    data['doi'] = data.doi.str.strip().str.lower()
    for key in KEYS:
        data = data[~data[key].str.strip().str.lower().isin(['', 'none', 'unknown', 'unspecified'])]
    data = data[data.doi.str.match(r'^10\.\d{4,9}/\S+$')].reset_index(drop=True)

    features = data[KEYS].copy()
    for a, b in [('composition', 'etl'), ('composition', 'htl'), ('etl', 'htl')]:
        features[a + '_' + b] = data[a] + '\t' + data[b]
    y = data.pce.to_numpy(dtype=float)
    predicted = np.full_like(y, np.nan)
    baseline = np.full_like(y, np.nan)
    for train, test in GroupKFold(n_splits=5).split(features, y, groups=data.doi):
        assert set(data.doi.iloc[train]).isdisjoint(data.doi.iloc[test])
        model = make_pipeline(
            OneHotEncoder(handle_unknown='ignore', min_frequency=5),
            Ridge(alpha=5, solver='lsqr', tol=1e-6),
        )
        model.fit(features.iloc[train], y[train])
        predicted[test] = model.predict(features.iloc[test])
        baseline[test] = np.median(y[train])
    assert np.all(np.isfinite(predicted)) and np.all(np.isfinite(baseline))
    data['prediction'] = predicted
    # Each paper gets one vote per design when presenting candidate summaries.
    papers = data.groupby(KEYS + ['doi'], as_index=False).agg(
        measured=('pce', 'median'), estimate=('prediction', 'mean'), records=('pce', 'size'))
    designs = papers.groupby(KEYS, as_index=False).agg(
        observed=('measured', 'median'), estimate=('estimate', 'mean'),
        records=('records', 'sum'), papers=('doi', 'size'), doi=('doi', 'first'))
    designs = designs[designs.papers >= 2].sort_values(['estimate', 'papers'], ascending=False)
    result = dict(
        source='T. J. Jacobsson et al. (2022), PDP v1.0.1 https://doi.org/10.5281/zenodo.5837035',
        license='https://creativecommons.org/licenses/by/4.0/',
        changes='Atlas filtered devices and aggregated observations and paper-held-out estimates by design.',
        dataSha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        records=len(data), papers=int(data.doi.nunique()),
        first=int(data.year.min()), last=int(data.year.max()),
        mae=round(float(mean_absolute_error(y, predicted)), 3),
        r2=round(float(r2_score(y, predicted)), 3),
        baselineMae=round(float(mean_absolute_error(y, baseline)), 3),
        baselineR2=round(float(r2_score(y, baseline)), 3),
    )
    print(result, len(designs), 'supported combinations')
    result['designs'] = designs.round(2).to_dict('records')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', default=ROOT / 'public/data/atlas-v1.parquet')
    parser.add_argument('target', type=Path, nargs='?', default=ROOT / 'public/curves/design.json')
    args = parser.parse_args()
    result = build(args.source)
    args.target.parent.mkdir(parents=True, exist_ok=True)
    args.target.write_text(json.dumps(result, allow_nan=False, separators=(',', ':')) + '\n', encoding='utf-8')
