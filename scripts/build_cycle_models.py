#!/usr/bin/env python3
"""Rebuild five cycle-10 regressors and their browser coefficients.

Run after import_life.py and import_life_model.py. Python 3.12 on Linux x86-64:
    pip install -r scripts/requirements-cycle.txt
    python scripts/build_cycle_models.py --v1 dataset.zip --v2 dataset_SAM.zip
    python scripts/build_cycle_models.py --download

Reload the checksum-pinned, full-resolution Hartono measurements. Use the
same 290 traces, 7 features, 8 held-out device numbers and target as the
original Atlas ridge model. Fit each model separately on the other 7 groups
before predicting the held-out traces. Fit once on all 290 records for the
interactive calculator. No labels from held-out traces are used to normalize
or fit the corresponding validation model. No early stopping or tuning.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import tempfile

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"

import catboost
import lightgbm
import numpy as np
import sklearn
from sklearn.ensemble import RandomForestRegressor
import xgboost

from import_life import DEST, RECORDS, download
from import_life_model import FEATURES, measurements, ridge

SEED = 174
MODELS = {
    "ridge": ("Ridge regression",
              "A linear fit with standardized predictors and an L2 penalty of 1."),
    "rf": ("Random forest",
           "Averages 100 trees trained on bootstrap samples, each up to six levels deep."),
    "xgb": ("XGBoost",
            "Adds 100 shallow trees in sequence, with up to three splits per path."),
    "lgb": ("LightGBM",
            "Grows 80 trees with up to 12 leaves each and at least 10 samples per leaf."),
    "cat": ("CatBoost",
            "Adds 120 symmetric trees, each using the same split across a given level."),
}


def matrix(out, payload):
    ref_data = (out / 'life-model.json').read_bytes()
    prior = json.loads(ref_data)
    with gzip.open(out / 'life-mppt.json.gz') as f:
        index = json.load(f)
    sources = json.loads((out / 'life-mppt-notice.json').read_text())['sources']
    rows, excluded = measurements(index, sources, payload)
    if excluded or len(rows) != 290 or prior['features'] != FEATURES:
        raise ValueError('Unexpected source cohort or feature order')
    for row, ex, old in zip(rows, prior['fit']['examples'], prior['predictions'], strict=True):
        if (row['id'] != ex['id'] or row['id'] != old['id'] or row['x'] != ex['values']
                or row['group'] != old['group'] or row['temperature'] != old['temperature']
                or round(row['observed'], 6) != old['observed']
                or round(row['baseline'], 6) != old['baseline']):
            raise ValueError('Cohort, inputs or outcomes differ from life-model.json')
    return rows, prior, hashlib.sha256(ref_data).hexdigest()


def fit(key, x, y):
    if key == 'ridge':
        return ridge(x, y)
    if key == 'rf':
        reg = RandomForestRegressor(n_estimators=100, max_depth=6, min_samples_leaf=3,
                                    max_features=1.0, random_state=SEED, n_jobs=1)
    elif key == 'xgb':
        reg = xgboost.XGBRegressor(n_estimators=100, learning_rate=0.05, max_depth=3,
                                   min_child_weight=4, tree_method='hist', objective='reg:squarederror',
                                   random_state=SEED, n_jobs=1)
    elif key == 'lgb':
        reg = lightgbm.LGBMRegressor(n_estimators=80, num_leaves=12, min_child_samples=10,
                                      learning_rate=0.06, objective='regression', deterministic=True,
                                      force_col_wise=True, random_state=SEED, n_jobs=1, verbosity=-1)
    elif key == 'cat':
        reg = catboost.CatBoostRegressor(iterations=120, depth=4, learning_rate=0.06,
                                         l2_leaf_reg=3, loss_function='RMSE', random_seed=SEED,
                                         allow_writing_files=False, thread_count=1, verbose=False)
    else:
        raise ValueError(f'Unknown model {key}')
    return reg.fit(x, y)


def predict(key, reg, x):
    if key == 'ridge':
        return reg[0] + x @ reg[1]
    if key == 'lgb':
        return reg.booster_.predict(x, num_threads=1)
    return reg.predict(x)


# Each binary node stores [feature index, threshold, left, right].
# Trees keep native split thresholds. Rounding those changes branch decisions
# on observed points, especially for XGBoost's strict float32 comparisons.
def rf_node(t, i=0):
    if t.children_left[i] < 0:
        return float(t.value[i, 0, 0])
    return [int(t.feature[i]), float(t.threshold[i]),
            rf_node(t, t.children_left[i]), rf_node(t, t.children_right[i])]


def xgb_node(t, i=0):
    value = t['split_conditions'][i]
    if t['left_children'][i] < 0:
        return value
    if t['split_type'][i] != 0:
        raise ValueError('Unexpected categorical split')
    return [t['split_indices'][i], value, xgb_node(t, t['left_children'][i]),
            xgb_node(t, t['right_children'][i])]


def lgb_node(t):
    if 'leaf_value' in t:
        return t['leaf_value']
    if t['decision_type'] != '<=':
        raise ValueError('Unexpected LightGBM split')
    return [t['split_feature'], t['threshold'], lgb_node(t['left_child']), lgb_node(t['right_child'])]


def serialize(key, reg):
    if key == 'ridge':
        return dict(intercept=reg[0], coeff=reg[1].tolist())
    if key == 'rf':
        return dict(trees=[rf_node(e.tree_) for e in reg.estimators_])
    if key == 'xgb':
        model = json.loads(reg.get_booster().save_raw(raw_format='json'))['learner']
        base = json.loads(model['learner_model_param']['base_score'])
        if model['objective']['name'] != 'reg:squarederror' or len(base) != 1:
            raise ValueError('Unexpected XGBoost target')
        trees = model['gradient_booster']['model']['trees']
        return dict(intercept=base[0], trees=[xgb_node(t) for t in trees])
    if key == 'lgb':
        trees = reg.booster_.dump_model()['tree_info']
        return dict(trees=[lgb_node(t['tree_structure']) for t in trees])
    if key != 'cat':
        raise ValueError('Unexpected model family')
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / 'cat.json'
        reg.save_model(str(path), format='json')
        model = json.loads(path.read_text())
    scale, bias = model['scale_and_bias']
    if scale != 1 or len(bias) != 1:
        raise ValueError('Unexpected CatBoost target scale')
    trees = []
    for tree in model['oblivious_trees']:
        splits = []
        for s in tree['splits'] or []:
            if s['split_type'] != 'FloatFeature':
                raise ValueError('Unexpected categorical split')
            splits.append([s['float_feature_index'], s['border']])
        trees.append([splits, tree['leaf_values']])
    return dict(intercept=bias[0], trees=trees)


def metrics(y, yhat):
    residual = y - yhat
    total = np.sum((y - y.mean()) ** 2)
    return dict(mae=round(float(np.mean(np.abs(residual))), 5),
                rmse=round(math.sqrt(float(np.mean(residual ** 2))), 5),
                r2=round(float(1 - np.sum(residual ** 2) / total), 5))


def signature(predictions):
    # The browser test repeats the same 1e-5 percentage point rounding.
    raw = ','.join(str(math.floor(float(v) * 100000 + 0.5)) for v in predictions)
    return hashlib.sha256(raw.encode('ascii')).hexdigest()


def build(rows, prior, source_hash):
    x = np.array([r['x'] for r in rows])
    y = np.array([r['observed'] for r in rows])
    groups = np.array([r['group'] for r in rows])
    if sorted(set(groups)) != [f'D{j}' for j in range(1, 9)]:
        raise ValueError('Unexpected device groups')
    models = []
    for key, (name, description) in MODELS.items():
        held = np.full(len(rows), np.nan)
        for group in sorted(set(groups)):
            test = groups == group
            train = ~test
            reg = fit(key, x[train], y[train])
            held[test] = predict(key, reg, x[test])
        if not np.isfinite(held).all():
            raise ValueError(f'{name}: incomplete grouped predictions')
        pred = [dict(id=r['id'], group=r['group'], temperature=r['temperature'],
                     observed=round(r['observed'], 6), predicted=round(float(p), 6),
                     baseline=round(r['baseline'], 6)) for r, p in zip(rows, held)]
        report = []
        for temperature in sorted({r['temperature'] for r in rows}):
            mask = x[:, 0] == temperature
            report.append(dict(temperature=temperature, n=int(mask.sum()),
                               metrics=metrics(y[mask], held[mask]),
                               baseline=metrics(y[mask], x[mask, 3])))
        full = fit(key, x, y)
        params = serialize(key, full)
        if key == 'ridge':
            if pred != prior['predictions'] or metrics(y, held) != prior['model']:
                raise ValueError('Ridge validation does not reproduce life-model.json')
            np.testing.assert_allclose(params['coeff'], prior['fit']['coeff'], rtol=0, atol=1e-10)
            np.testing.assert_allclose(params['intercept'], prior['fit']['intercept'], rtol=0, atol=1e-10)
        # Check both original observations and perturbed inputs, in the same order.
        probes = x.copy()
        probes[:, 1:4] += np.array([0.013, -0.125, 0.1875])
        replay = signature(predict(key, full, np.vstack((x, probes))))
        item = dict(id=key, name=name, description=description, metrics=metrics(y, held),
                    predictions=pred, byTemperature=report, nativeSha256=replay, **params)
        models.append(item)
        print(name, item['metrics'], '65 C', report[-1]['metrics'], replay)
    models.sort(key=lambda m: m['metrics']['mae'])
    return dict(models=models, features=FEATURES, n=len(rows), groups=len(set(groups)),
                baseline=metrics(y, x[:, 3]), sourceSha256=source_hash, data=prior['data'],
                target=prior['target'], seed=SEED,
                versions=dict(numpy=np.__version__, sklearn=sklearn.__version__, xgboost=xgboost.__version__,
                              lightgbm=lightgbm.__version__, catboost=catboost.__version__),
                validation='Each fold holds out one device number and all its pixels across both archives '
                           'and all temperatures. Persistence repeats cycle 3 retention. MAE and RMSE '
                           'are in percentage points. Calculator models use all traces.',
                limits='Retrospective comparison within these protocols. Temperature varies with light '
                       'duration. These models do not estimate service life or T80.')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--v1', type=Path)
    cli.add_argument('--v2', type=Path)
    cli.add_argument('--download', action='store_true')
    cli.add_argument('--out', type=Path, default=DEST)
    args = cli.parse_args()
    if not args.download and not (args.v1 and args.v2):
        cli.error('Supply --v1 and --v2 or --download')
    payload = {v: getattr(args, v).read_bytes() if getattr(args, v) else download(v) for v in RECORDS}
    outcome = build(*matrix(args.out, payload))
    data = json.dumps(outcome, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    packed = gzip.compress(data, compresslevel=9, mtime=0)
    (args.out / 'cycle-models.json.gz').write_bytes(packed)
    print('Gzip bytes', len(packed))


if __name__ == '__main__':
    main()
