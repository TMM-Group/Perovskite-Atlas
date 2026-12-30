"""Produce cross-fitted TabDPT v1.3 targets for retention model distillation.

Optional dependency versions: tabdpt==1.3.2, torch==2.8.0+cpu. Keep the
checkpoint outside the website. Source: https://huggingface.co/Layer6/TabDPT
(tabdpt1_3.safetensors, Apache-2.0).

Run from repository root:
python scripts/build_tabdpt_teacher.py --checkpoint ../tabdpt1_3.safetensors --out ../tabdpt.npz
"""

import argparse
import hashlib
import itertools
import time
from pathlib import Path
from build_forecast import BLOCK, EARLY, FOLDS, ROOT, features, load
import numpy as np
import torch
from tabdpt import TabDPTRegressor, distribution_median
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score

SHA256 = "97dc3b60bfad6b42ec1a07b7e121d86b0fc7c9fd67c8d2eaac3d815da197eacb"


def generate(checkpoint, output, threads):
    if hashlib.sha256(checkpoint.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Expected TabDPT v1.3 regression checkpoint")
    torch.set_num_threads(threads)
    matrix = load(ROOT / "age")
    ids, ref, baseline, x = features(matrix[:, :EARLY])
    actual = 100 * matrix[ids, -1] / ref
    targets = np.full((FOLDS + 1, len(ids)), np.nan)
    groups = ids // BLOCK
    for n_omit in (1, 2):
        # Single exclusions evaluate the teacher. The full-data student uses
        # those same out-of-fold estimates for supervision. Pair exclusions
        # supply targets within each outer training split. The held-out block
        # and the block receiving predictions are both absent from context.
        for omit in itertools.combinations(range(FOLDS), n_omit):
            start = time.perf_counter()
            query = np.isin(groups, omit)
            train = ~query
            model = TabDPTRegressor(
                device="cpu",
                use_flash=False,
                compile=False,
                model_weight_path=str(checkpoint),
                verbose=False,
            )
            model.fit(x[train], (actual - baseline)[train])
            out = model.predict(x[query], n_ensembles=1, output_type="full")
            pp = np.maximum(0.0, baseline[query] + distribution_median(out))
            if n_omit == 1:
                targets[-1, query] = pp
            else:
                for outer, inner in [omit, omit[::-1]]:
                    targets[outer, groups == inner] = pp[groups[query] == inner]
            print(
                omit,
                len(pp),
                "MAE",
                round(mean_absolute_error(actual[query], pp), 5),
                "seconds",
                round(time.perf_counter() - start, 2),
                flush=True,
            )
        if n_omit == 1:
            pred = targets[-1]
            print(
                "Teacher MAE, RMSE, R2",
                mean_absolute_error(actual, pred),
                root_mean_squared_error(actual, pred),
                r2_score(actual, pred),
                flush=True,
            )
    for fold in range(FOLDS + 1):
        assert np.array_equal(np.isfinite(targets[fold]), groups != fold)
    np.savez(output, targets=targets, predictions=targets[-1], ids=ids)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--threads", default=4, type=int)
    args = parser.parse_args()
    generate(args.checkpoint, args.out, args.threads)
