#!/usr/bin/env python3
"""Fit the MPPT model on all eligible rows for local browser inference.

Run python scripts/build_retention.py after build_age.py. The independent
held-out estimates in forecast.json are generated only by build_forecast.py.
Tested with scikit-learn 1.8.0 and numpy 2.3.5. The export uses scikit-learn's
internal tree layout, so every threshold traversal is checked before writing.
"""

import hashlib
import json

from build_forecast import (
    ROOT, EARLY, MIN_REFERENCE, BINS_PER_HOUR, SAMPLES, features, load,
    HistGradientBoostingRegressor, np, sklearn,
)


def pack(tree):
    """Encode each node as a leaf value or [feature, cut, left, right]."""
    nodes = []
    for node in tree.nodes:
        if node['is_categorical']:
            raise ValueError("The MPPT feature vector must be numerical")
        if node['is_leaf']:
            # Leaf values already include the learning-rate multiplier.
            nodes.append(float(node['value']))
        else:
            nodes.append([int(node['feature_idx']), float(node['num_threshold']),
                          int(node['left']), int(node['right'])])
    return nodes


def evaluate(export, row):
    total = export["intercept"]
    for tree in export["trees"]:
        node = tree[0]
        while isinstance(node, list):
            feature, threshold, left, right = node
            node = tree[left if row[feature] <= threshold else right]
        total += node
    return max(0.0, row[2] + total)


def main():
    matrix = load(ROOT / "age")
    import csv
    with (ROOT / "early-mppt-402.csv").open('w', encoding='utf8', newline='') as sample:
        writer = csv.writer(sample)
        writer.writerow(['trace_id', 'sample_1_based', 'elapsed_h', 'pce_percent', 'credit'])
        for i, v in enumerate(matrix[402, :EARLY]):
            writer.writerow([402, i+1, i/BINS_PER_HOUR, float(v),
                 "Hartono et al. (2023) https://doi.org/10.5281/zenodo.8185883 - CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ - Atlas selected first 144 readings and converted time to elapsed hours."])
    ids, ref, persistence, x = features(matrix[:, :EARLY])
    actual = 100 * matrix[ids, -1] / ref
    estimator = HistGradientBoostingRegressor(
        loss="absolute_error", max_leaf_nodes=7, max_iter=80,
        random_state=333, early_stopping=False,
    ).fit(x, actual - persistence)
    model = {
        "source": "N. T. P. Hartono et al. (2023), Perovskite Solar Cells Ageing Dataset v1.0, https://doi.org/10.5281/zenodo.8185883",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "changes": "Atlas fitted a histogram gradient boosting model on the published cleaned, resampled and interpolated MPPT series. The model predicts final retention relative to mean PCE during the first hour.",
        "sklearn": sklearn.__version__, "n": len(ids), "early": EARLY,
        "binsPerHour": BINS_PER_HOUR, "samples": SAMPLES, "minReference": MIN_REFERENCE,
        "bounds": [x.min(axis=0).tolist(), x.max(axis=0).tolist()],
        "maxPce": float(matrix[ids, :EARLY].max()),
        "intercept": float(estimator._baseline_prediction.item()),
        "trees": [pack(tree) for tree, in estimator._predictors],
    }
    payload = json.dumps(model, allow_nan=False, separators=(',', ':')) + '\n'
    exported = json.loads(payload)
    expected = np.maximum(0, persistence + estimator.predict(x))
    replayed = np.array([evaluate(exported, row) for row in x])
    np.testing.assert_allclose(replayed, expected, rtol=0, atol=1e-10)
    # Exact cross-language regression check at 0.00001 percentage points.
    signature = ','.join(str(round(p * 100000)) for p in expected).encode()
    print("Eligible rows", len(ids), "prediction SHA-256", hashlib.sha256(signature).hexdigest())
    (ROOT / 'retention.json').write_text(payload, encoding='utf-8')


if __name__ == '__main__':
    main()
