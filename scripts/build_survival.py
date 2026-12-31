#!/usr/bin/env python3
"""Fit the Atlas T80 Weibull AFT calculator and evaluate on disjoint papers.

Run from the repository with python scripts/build_survival.py (NumPy, SciPy).
The input is the curated Peng & Kyaw literature benchmark in
public/expanded/life-t80.json.gz, CC BY 4.0, 10.5281/zenodo.22158454.
The source's development cohort is the only estimation sample. The two
additional cohorts have no DOI overlap and never enter training or tuning.
"""
from collections import Counter
import gzip
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

ROOT = Path(__file__).resolve().parents[1] / "public" / "expanded"
SOURCE = ROOT / "life-t80.json.gz"
DESTINATION = ROOT / "survival-model.json"
# Fixed before fitting. A N(0, 0.5²) prior regularizes log-scale coefficients.
RIDGE = 4.0
FOLDS = 5
LEVELS = {
    "protocol": ["Dark storage", "Other storage", "Thermal ageing", "Light exposure",
                 "MPP or near MPP", "Unspecified test"],
    "atmosphere": ["Air", "Inert gas", "Other or unreported"],
    "encapsulation": ["Unencapsulated", "Encapsulated", "Unreported"],
}
FEATURES = ["intercept", "(temperatureC − 45) / 20", "temperature missing"] + [
    f"{field} = {value}" for field, levels in LEVELS.items() for value in levels[1:]
]


def profile(info):
    """Only use structured descriptors specified before the ageing observation."""
    mode = info.get("Test mode", "")
    bias = info.get("Bias or tracking", "").lower()
    if (mode in ("mpp", "fixed_voltage_near_mpp") or "maximum_power" in bias
            or "vmpp" in bias):
        protocol = "MPP or near MPP"
    elif mode.startswith(("illuminated", "continuous")):
        protocol = "Light exposure"
    elif "thermal" in mode or "damp_heat" in mode:
        protocol = "Thermal ageing"
    elif mode.startswith("dark"):
        protocol = "Dark storage"
    elif "storage" in mode and mode != "storage_mode_not_reported":
        protocol = "Other storage"
    else:
        protocol = "Unspecified test"
    gas = info.get("Atmosphere", "").lower()
    if gas != "n2;air" and "air" in gas:
        atmosphere = "Air"
    elif gas == "n2" or any(word in gas for word in ("nitrogen", "argon", "inert")):
        atmosphere = "Inert gas"
    else:
        atmosphere = "Other or unreported"
    seal = info.get("Encapsulation", "")
    if seal in ("unsealed", "unencapsulated"):
        encapsulation = "Unencapsulated"
    elif not seal or seal.startswith("not_reported"):
        encapsulation = "Unreported"
    else:
        encapsulation = "Encapsulated"
    temp = info.get("Temperature (°C)")
    if isinstance(temp, str):
        low, high = map(float, temp.split("–"))
        temp = (low + high) / 2
    return dict(protocol=protocol, atmosphere=atmosphere,
                encapsulation=encapsulation, temperature=temp)


def design(p):
    temp = p["temperature"]
    return [1.0, 0 if temp is None else (temp - 45) / 20, int(temp is None)] + [
        int(p[key] == level) for key, levels in LEVELS.items() for level in levels[1:]
    ]


def endpoints(rows):
    """Return natural logs of the supplied bounds and the exact-event mask."""
    lo, hi, exact = [], [], []
    for row in rows:
        a, b, status = row["lower"], row["upper"], row["status"]
        valid = {
            "right_censored": a > 0 and b is None,
            "left_censored": a == 0 and b is not None and b > 0,
            "interval_event": b is not None and 0 <= a < b,
            "exact_event": a == b and a > 0,
        }
        if not valid[status]:
            raise ValueError(f"Inconsistent {status} bounds for {row['id']}")
        # H(0) is exactly zero, including two source intervals starting at 0.
        lo.append(math.log(a) if a else -math.inf)
        hi.append(math.log(b) if b is not None else math.inf)
        exact.append(status == "exact_event")
    return np.array(lo), np.array(hi), np.array(exact)


def losses(mu, shape, data):
    """Negative log-likelihood contributions in hours, with analytic scores.

    H(t) = (t / exp(mu))**shape. For a bounded crossing (L, U] the loss is
    H(L) − log(1−exp(−(H(U)−H(L)))). For an exact time use the density per
    hour. The right-censored contribution is simply H(L).
    """
    lo, hi, exact = data
    log_h = shape * (lo - mu)
    h = np.exp(log_h)
    # At zero, H log H tends to zero.
    h_log = h * np.where(np.isfinite(log_h), log_h, 0)
    loss, d_mu, d_log_shape = h.copy(), -shape * h, h_log.copy()
    bounded = ~exact & np.isfinite(hi)
    log_h_u = shape * (hi[bounded] - mu[bounded])
    h_u = np.exp(log_h_u)
    delta = h_u - h[bounded]
    prob = -np.expm1(-delta)
    ratio = np.exp(-delta) / prob
    loss[bounded] -= np.log(prob)
    d_mu[bounded] += shape * delta * ratio
    d_log_shape[bounded] -= (h_u * log_h_u - h_log[bounded]) * ratio
    loss[exact] += lo[exact] - math.log(shape) - log_h[exact]
    d_mu[exact] += shape
    d_log_shape[exact] -= 1 + log_h[exact]
    return loss, d_mu, d_log_shape


def fit(x, data):
    def objective(params):
        beta, shape = params[:-1], math.exp(params[-1])
        loss, d_mu, d_shape = losses(x @ beta, shape, data)
        penalty = RIDGE * (beta[1:] @ beta[1:]) / 2
        grad = x.T @ d_mu
        grad[1:] += RIDGE * beta[1:]
        return loss.sum() + penalty, np.r_[grad, d_shape.sum()]

    initial = np.zeros(x.shape[1] + 1)
    initial[0] = math.log(1000)
    # Wide numerical guardrails, checked to be inactive for every final fit.
    limits = [(-8, 16)] + [(-5, 5)] * (x.shape[1] - 1) + [(-3, 2)]
    opt = minimize(objective, initial, jac=True, method="L-BFGS-B", bounds=limits,
                   options={"gtol": 1e-7, "ftol": 1e-14, "maxiter": 1000})
    if not opt.success or max(abs(opt.jac)) > 0.001:
        raise RuntimeError(f"Weibull optimization failed: {opt.message} {opt.jac}")
    if any(not a < c < b for c, (a, b) in zip(opt.x, limits)):
        raise RuntimeError("An optimization bound is active")
    return {"coefficients": opt.x[:-1].tolist(), "shape": math.exp(opt.x[-1])}


def estimate(train):
    x = np.array([design(profile(r["info"])) for r in train])
    data = endpoints(train)
    return {"model": fit(x, data), "baseline": fit(x[:, :1], data)}


def predict(models, rows, fold):
    """Keep row-level holdout scores to make every reported average auditable."""
    x = np.array([design(profile(r["info"])) for r in rows])
    data = endpoints(rows)
    result = [dict(id=r["id"], doi=r["doi"], cohort=r["cohort"], fold=fold) for r in rows]
    for name, model in models.items():
        beta, shape = model["coefficients"], model["shape"]
        mu = x[:, :len(beta)] @ beta
        nll, _, _ = losses(mu, shape, data)
        for i, row in enumerate(result):
            row[name] = dict(scale=math.exp(mu[i]), shape=shape, loss=float(nll[i]))
    return result


def report(rows, label):
    return dict(label=label, n=len(rows), papers=len({r["doi"] for r in rows}),
                model=sum(r["model"]["loss"] for r in rows) / len(rows),
                baseline=sum(r["baseline"]["loss"] for r in rows) / len(rows))


def main():
    with gzip.open(SOURCE) as f:
        all_rows = json.load(f)
    dev = [r for r in all_rows if r["cohort"] == "Development"]
    test = [r for r in all_rows if r["cohort"] != "Development"]
    papers = {r["doi"] for r in dev}
    if ((len(dev), len(test), len(papers)) != (366, 72, 101)
            or len({r["doi"] for r in all_rows}) != 127
            or papers.intersection(r["doi"] for r in test)):
        raise ValueError("Unexpected DOI overlap or changed study population")
    # Deterministic paper-level assignment depends only on the DOI.
    assignment = {doi: i % FOLDS + 1 for i, doi in enumerate(
        sorted(papers, key=lambda d: hashlib.sha256(d.encode()).digest()))}
    cv, splits = [], []
    for fold in range(1, FOLDS + 1):
        train = [r for r in dev if assignment[r["doi"]] != fold]
        validation = [r for r in dev if assignment[r["doi"]] == fold]
        fitted = estimate(train)
        scored = predict(fitted, validation, fold)
        cv.extend(scored)
        splits.append(dict(fold=fold, fit=fitted, report=report(scored, f"Fold {fold}")))
    final = estimate(dev)
    external = predict(final, test, 0)
    metrics = [report(cv, "Development · 5-fold"), report(external, "New papers · combined")]
    for name in ("Renewal", "External"):
        metrics.append(report([r for r in external if r["cohort"] == name], name))
    profiles = Counter(tuple(profile(r["info"]).items()) for r in dev)
    options = [dict(p, count=n) for p, n in profiles.most_common()]
    for option in options:
        option["papers"] = len({r["doi"] for r in dev if all(
            option[k] == v for k, v in profile(r["info"]).items())})
    study = dict(
        source="Peng & Kyaw (2026), https://doi.org/10.5281/zenodo.22158454",
        license="https://creativecommons.org/licenses/by/4.0/",
        changes="Atlas protocol bins, fitted models and paper-held-out predictions.",
        inputSha256=hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        model="Weibull accelerated failure time", unit="hours", ridge=RIDGE,
        formula="S(t) = exp(−(t / exp(xβ))^shape), penalty = ridge × sum(β[1:]²) / 2",
        score="Mean negative log likelihood, with exact-event density per hour.",
        levels=LEVELS, features=FEATURES, profiles=options, fit=final,
        groups=Counter(r["status"] for r in all_rows),
        horizon=max(r["upper"] or r["lower"] for r in dev),
        metrics=metrics, folds=splits, predictions=cv + external,
    )
    DESTINATION.write_text(json.dumps(study, ensure_ascii=False, allow_nan=False,
                                      separators=(",", ":")) + "\n", encoding="utf8")
    print(metrics, final, options[:5], len(options), study["horizon"])


if __name__ == "__main__":
    main()
