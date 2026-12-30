#!/usr/bin/env python3
"""Reproduce the internal 24 h → 150 h MPPT experiment.

Tested with numpy==2.3.5 and scikit-learn==1.8.0. Run after build_age.py.
    python scripts/build_forecast.py
    python scripts/build_forecast.py --age path/to/age --out forecast.json

Inputs are the cleaned and interpolated curves of Hartono et al. (2023),
doi:10.5281/zenodo.8185883, CC BY 4.0. The output adds normalized outcomes,
persistence baselines and out-of-fold estimates, without fitting on a held-out
trace. Because the original preprocessing may use later values and model
choices were explored on this collection, this is an internal benchmark only.
"""
import argparse
import gzip
import json
import os
from pathlib import Path

# Keep the small tree fits reproducible and avoid oversubscribing CI CPUs.
os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np
import sklearn
from sklearn.ensemble import HistGradientBoostingRegressor


ROOT = Path(__file__).resolve().parents[1] / "public" / "curves"
N, SAMPLES, EARLY, BINS_PER_HOUR = 2245, 900, 144, 6
FOLDS = 5
MIN_REFERENCE = 1.0  # absolute PCE in percent, a denominator guard
BLOCK = N // FOLDS


def load(folder):
    rows = []
    for i in range(45):
        with gzip.open(folder / f"{i:03d}.json.gz", "rt", encoding="utf-8") as src:
            part = json.load(src)
        if len(part) != min(50, N - 50*i):
            raise ValueError(f"Unexpected series count in chunk {i}")
        rows.extend(part)
    matrix = np.asarray(rows, dtype=np.float64)
    if matrix.shape != (N, SAMPLES) or not np.isfinite(matrix).all():
        raise ValueError("Expected 2,245 complete curves of 900 readings")
    return matrix


def features(early):
    """Only original bins 0–143 can enter the features or eligibility rule."""
    if early.shape != (N, EARLY):
        raise ValueError("Input must contain only the first 24 hours")
    reference = early[:, :BINS_PER_HOUR].mean(axis=1)
    ids = np.flatnonzero(reference >= MIN_REFERENCE)
    initial = reference[ids]
    first = early[ids]
    last = first[:, -1]
    persistence = 100 * last / initial
    hourly = first.reshape(len(ids), 24, BINS_PER_HOUR).mean(axis=2)
    r = hourly * 100 / initial[:, None]
    x = np.column_stack([
        initial, last, persistence, r[:, [1, 2, 5, 11, 17, 23]],
        r[:, 23] - r[:, 17], r[:, 23] - r[:, 11], r[:, 23] - r[:, 5],
        r[:, 18:].std(axis=1), r.max(axis=1) - r[:, 23],
    ])
    return ids, initial, persistence, x


def metrics(y, p, naive):
    return {
        "n": len(y),
        "mae": round(float(np.abs(p - y).mean()), 4),
        "naiveMae": round(float(np.abs(naive - y).mean()), 4),
        "medianAe": round(float(np.median(np.abs(p - y))), 4),
        "naiveMedianAe": round(float(np.median(np.abs(naive - y))), 4),
    }


def forecast(matrix):
    ids, ref, naive, x = features(matrix[:, :EARLY])
    # Bin 899 enters only the training label or a held-out evaluation.
    actual = 100 * matrix[ids, -1] / ref
    pred = np.full_like(actual, np.nan)
    folds = []
    if len(np.unique(matrix[ids, :EARLY], axis=0)) != len(ids):
        raise ValueError("Duplicate early trajectories require a grouped split")
    for j in range(FOLDS):
        test = (ids // BLOCK) == j
        train = ~test
        model = HistGradientBoostingRegressor(
            loss="absolute_error", max_leaf_nodes=7, max_iter=80,
            random_state=333, early_stopping=False,
        )
        model.fit(x[train], actual[train] - naive[train])
        # A decrease cannot exceed the remaining PCE. Gains are left uncapped.
        pred[test] = np.maximum(0, naive[test] + model.predict(x[test]))
        folds.append({
            "firstId": j * BLOCK, "lastId": (j+1)*BLOCK-1,
            **metrics(actual[test], pred[test], naive[test]),
        })
    if not np.isfinite(pred).all() or sum(f["n"] for f in folds) != len(ids):
        raise ValueError("Incomplete out-of-fold coverage")
    rows = [None] * N
    for i, yhat, y, p, initial in zip(ids, pred, actual, naive, ref):
        rows[int(i)] = [round(float(v), 4) for v in (yhat, y, p, initial)]
    return {
        "source": "Hartono et al. (2023), https://doi.org/10.5281/zenodo.8185883",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "changes": "Atlas computed retention, persistence, out-of-fold estimates and errors.",
        "model": "Histogram gradient boosting of change since the last early reading",
        "sklearn": sklearn.__version__, "numpy": np.__version__,
        "minReference": MIN_REFERENCE,
        "columns": ["predictedRetentionPct", "observedRetentionPct",
                    "persistencePct", "firstHourMeanPcePct"],
        "above100": int((actual > 100).sum()),
        **metrics(actual, pred, naive),
        "folds": folds, "rows": rows,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--age", type=Path, default=ROOT / "age")
    parser.add_argument("--out", type=Path, default=ROOT / "forecast.json")
    args = parser.parse_args()
    output = forecast(load(args.age))
    print(json.dumps({k: v for k, v in output.items() if k != "rows"}, indent=2))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(output, allow_nan=False, separators=(",", ":")) + "\n",
                        encoding="utf-8")


if __name__ == "__main__":
    main()
