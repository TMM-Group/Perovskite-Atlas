"""Compare equally sized student models from the nested teacher label matrices.

Run after generating tabicl.npz and tabdpt.npz in a local scratch folder:
python scripts/compare_students.py ../tabicl.npz ../tabdpt.npz
"""

import sys
from pathlib import Path
from build_forecast import BLOCK, EARLY, FOLDS, ROOT, features, load
from build_retention_models import enhanced, scores
from sklearn.ensemble import HistGradientBoostingRegressor
import numpy as np


def compare(paths):
    matrix = load(ROOT / "age")
    ids, ref, naive, base = features(matrix[:, :EARLY])
    actual = 100 * matrix[ids, -1] / ref
    x = enhanced(matrix[ids, :EARLY], base)
    groups = ids // BLOCK
    for path in [None, *paths]:
        fold_mae = []
        if path:
            with np.load(path, allow_pickle=False) as result:
                assert np.array_equal(ids, result["ids"])
                labels = result["targets"]
            assert labels.shape == (FOLDS + 1, len(ids))
            for fold, row in enumerate(labels):
                assert np.array_equal(np.isfinite(row), groups != fold)
            print(path.name, "teacher", scores(actual, labels[-1], naive))
        pred = np.full_like(actual, np.nan)
        for fold in range(FOLDS):
            train = groups != fold
            test = ~train
            target = actual[train]
            if path:
                target = 0.7 * labels[fold, train] + 0.3 * target
            reg = HistGradientBoostingRegressor(
                loss="absolute_error",
                max_leaf_nodes=7,
                max_iter=80,
                random_state=333,
                early_stopping=False,
            ).fit(x[train], target - naive[train])
            pred[test] = np.maximum(0.0, naive[test] + reg.predict(x[test]))
            fold_mae.append(round(float(np.abs(pred[test] - actual[test]).mean()), 4))
        print(path.name if path else "Measured only", "student", scores(actual, pred, naive), fold_mae)


if __name__ == "__main__":
    compare([Path(a) for a in sys.argv[1:]])
