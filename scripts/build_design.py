"""Build the PDP design screen, browser ridge fit and held-out parity data.

Run python scripts/build_design.py from this repository. Validation uses
separate encoders and estimators fitted only to the training papers in each
fold. The browser model is refitted on the entire selected cohort afterwards.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder

ROOT = Path(__file__).resolve().parents[1]
KEYS = ['composition', 'architecture', 'etl', 'htl']
PAIRS = [('composition', 'etl'), ('composition', 'htl'), ('etl', 'htl')]
MIN_FREQUENCY = 5


def cohort(path, extra=()):
    x = pd.read_parquet(path)
    data = x.loc[
        x.dataset.eq('PDP v1.0.1') & x.module.eq(False) & x.flexible.eq(False)
        & x.semitransparent.eq(False) & x.spectra.eq('AM 1.5') & x.intensity.eq(100)
        & x.architecture.isin(['n-i-p', 'p-i-n']) & x.composition_note.isna()
        & x.pce.between(0, 100), KEYS + ['doi', 'pce', 'year', *extra]
    ].dropna(subset=KEYS + ['doi', 'pce']).copy()
    data['doi'] = data.doi.str.strip().str.lower()
    for key in KEYS:
        data = data[~data[key].str.strip().str.lower().isin(['', 'none', 'unknown', 'unspecified'])]
        assert not data[key].str.contains('\t').any()
    return data[data.doi.str.match(r'^10\.\d{4,9}/\S+$')].reset_index(drop=True)


def encode(data):
    features = data[KEYS].copy()
    for a, b in PAIRS:
        features[a + '_' + b] = data[a] + '\t' + data[b]
    return features


def ridge():
    return make_pipeline(
        OneHotEncoder(handle_unknown='ignore', min_frequency=MIN_FREQUENCY),
        Ridge(alpha=5, solver='lsqr', tol=1e-6),
    )


def make_browser_model(data, features, designs, y):
    """Export seven additive terms, preserving pooled infrequent categories.

    Only labels present in two or more papers are selectable. The predictor
    distinguishes an unseen pair (zero coefficient) from an infrequent pair
    (the encoder's fitted pooled coefficient). Label and pair support come
    only from the input labels and their paper counts.
    """
    model = ridge().fit(features, y)
    encoder, estimator = model.steps[0][1], model.steps[1][1]
    encoded = encoder.transform(features)
    encoded.sort_indices()
    assert np.all(np.diff(encoded.indptr) == len(features.columns))
    contributions = estimator.coef_[encoded.indices].reshape(len(features), -1)
    assert np.allclose(estimator.intercept_ + contributions.sum(axis=1), model.predict(features))

    options, coeffs, counts, codes = {}, {}, {}, {}
    for j, key in enumerate(KEYS):
        stats = data.groupby(key).doi.agg(['size', 'nunique'])
        eligible = stats[stats['nunique'] >= 2].sort_values('size', ascending=False, kind='stable')
        options[key] = eligible.index.tolist()
        counts[key] = eligible['size'].tolist()
        codes[key] = pd.Series(pd.Categorical(data[key], categories=options[key]).codes, index=data.index)
        weights = dict(zip(data[key], contributions[:, j]))
        coeffs[key] = [round(float(weights[v]), 10) for v in options[key]]
    available = (pd.DataFrame(codes) >= 0).all(axis=1)
    interactions = []
    for j, (a, b) in enumerate(PAIRS, len(KEYS)):
        # Pair keys use option indices, never raw labels or delimiters from the source.
        # Bit i records that this pair has been used with architecture option i.
        terms = {}
        for left, right, arch, weight in zip(codes[a], codes[b], codes['architecture'], contributions[:, j]):
            if left < 0 or right < 0:
                continue
            entry = terms.setdefault(f'{left},{right}', [round(float(weight), 10), 0])
            entry[1] |= 1 << int(arch)
        interactions.append({'left': a, 'right': b, 'terms': terms})

    def code(row):
        return ','.join(str(options[k].index(row[k])) for k in KEYS)

    evidence = {}
    for row in designs.to_dict('records'):
        if all(row[k] in options[k] for k in KEYS):
            evidence[code(row)] = [row['records'], row['papers'], round(row['observed'], 3)]
    assert len(evidence) == len(data[available].drop_duplicates(KEYS))
    example = data.groupby(KEYS).doi.nunique().idxmax()
    return dict(
        options=options, example=dict(zip(KEYS, example)), counts=counts, evidence=evidence,
        intercept=round(float(estimator.intercept_), 10), coefficients=coeffs, interactions=interactions,
        minFrequency=MIN_FREQUENCY, algorithm='Ridge regression',
    )


def build(path):
    data = cohort(path)
    features = encode(data)
    y = data.pce.to_numpy(dtype=float)
    predicted = np.full_like(y, np.nan)
    baseline = np.full_like(y, np.nan)
    folds = np.zeros(len(y), dtype=int)
    for fold, (train, test) in enumerate(GroupKFold(n_splits=5).split(features, y, groups=data.doi), 1):
        assert set(data.doi.iloc[train]).isdisjoint(data.doi.iloc[test])
        model = ridge().fit(features.iloc[train], y[train])
        predicted[test] = model.predict(features.iloc[test])
        baseline[test] = np.median(y[train])
        folds[test] = fold
    assert np.all(np.isfinite(predicted)) and np.all(np.isfinite(baseline))
    assert np.all(folds > 0)
    data['prediction'] = predicted
    # Each paper gets one vote per design when presenting candidate summaries.
    papers = data.groupby(KEYS + ['doi'], as_index=False).agg(
        measured=('pce', 'median'), estimate=('prediction', 'mean'), records=('pce', 'size'))
    designs = papers.groupby(KEYS, as_index=False).agg(
        observed=('measured', 'median'), estimate=('estimate', 'mean'),
        records=('records', 'sum'), papers=('doi', 'size'), doi=('doi', 'first'))
    metadata = dict(
        source='T. J. Jacobsson et al. (2022), PDP v1.0.1 https://doi.org/10.5281/zenodo.5837035',
        license='https://creativecommons.org/licenses/by/4.0/',
        dataSha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        records=len(data), papers=int(data.doi.nunique()),
        first=int(data.year.min()), last=int(data.year.max()),
        mae=round(float(mean_absolute_error(y, predicted)), 3),
        rmse=round(float(root_mean_squared_error(y, predicted)), 3),
        r2=round(float(r2_score(y, predicted)), 3),
        baselineMae=round(float(mean_absolute_error(y, baseline)), 3),
        baselineR2=round(float(r2_score(y, baseline)), 3),
    )
    browser = make_browser_model(data, features, designs, y)
    supported = designs[designs.papers >= 2].sort_values(['estimate', 'papers'], ascending=False)
    print(metadata, len(supported), 'supported combinations')
    result = dict(**metadata, **browser,
                  changes='Atlas filtered devices, fitted ridge coefficients and aggregated measurements '
                          'and paper-held-out estimates by design.',
                  designs=supported.round(2).to_dict('records'))
    parity = dict(**metadata,
                  changes='Atlas selected records and calculated held-out predictions by DOI. '
                          'Predictions rounded to four decimals. Metrics use unrounded values.',
                  columns=['measuredPCE', 'predictedPCE', 'fold'],
                  points=[[float(v), round(float(p), 4), int(f)] for v, p, f in zip(y, predicted, folds)])
    return result, parity


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', default=ROOT / 'public/data/atlas-v1.parquet')
    parser.add_argument('target', type=Path, nargs='?', default=ROOT / 'public/curves/design.json')
    args = parser.parse_args()
    result, parity = build(args.source)
    args.target.parent.mkdir(parents=True, exist_ok=True)
    for dest, value in [(args.target, result), (args.target.with_name(args.target.stem + '-parity.json'), parity)]:
        dest.write_text(json.dumps(value, allow_nan=False, separators=(',', ':')) + '\n', encoding='utf-8')
