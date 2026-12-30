"""Produce cross-fitted TabICLv2 targets for retention model distillation.

Optional dependency versions: tabicl==2.2.1, torch==2.8.0+cpu. Keep the
checkpoint outside the website. Source: https://huggingface.co/jingang/TabICL
(tabicl-regressor-v2-20260212.ckpt, BSD-3-Clause).

Run from repository root:
python scripts/build_tabicl_teacher.py --checkpoint ../tabicl.ckpt --out ../tabicl.npz
"""

import argparse
import hashlib
import itertools
import time
from pathlib import Path
from build_forecast import BLOCK, EARLY, FOLDS, ROOT, features, load
import numpy as np
import torch
from tabicl import TabICLRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score

SHA256 = "0db9cb538f114e79026bf08f45f41ad8dd7ad2de2aaca9a5ca8cd3bd9748ae7a"


def generate(checkpoint, output, threads):
    if hashlib.sha256(checkpoint.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Expected TabICLv2 regression checkpoint dated 2026-02-12")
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
            model = TabICLRegressor(
                n_estimators=1,
                norm_methods=["none"],
                device="cpu",
                model_path=checkpoint,
                allow_auto_download=False,
                random_state=333,
                n_jobs=threads,
                use_amp=False,
                use_fa3=False,
            )
            model.fit(x[train], (actual - baseline)[train])
            pp = np.maximum(0.0, baseline[query] + model.predict(x[query], output_type="median"))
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
