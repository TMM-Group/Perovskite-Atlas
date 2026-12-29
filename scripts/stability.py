"""Normalize flat PDP and NOMAD stability fields without inferring lifetimes."""

import math


def _text(value):
    if value is None:
        return None
    s = str(value).strip()
    if s.casefold() in {
        "",
        "-",
        "na",
        "n/a",
        "nan",
        "null",
        "none",
        "unknown",
        "not_reported",
        "not reported",
    }:
        return None
    return s


def _number(value, minimum=0, maximum=math.inf):
    if value is None or isinstance(value, bool):
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if math.isfinite(n) and minimum <= n <= maximum else None


def _temperature(value):
    """Format a temperature or a low/high pair in °C. Keep missing bounds explicit."""
    raw = _text(value)
    if raw is None:
        return None
    bounds = [_number(part, -273.15) for part in raw.split(";")]
    if all(x is None for x in bounds):
        return None
    if len(bounds) == 2 and bounds[0] == bounds[1]:
        bounds.pop()
    return "–".join("?" if x is None else f"{x:g}" for x in bounds)


def stability_fields(r):
    """Preserve the source's measured flag separately from reported values.

    Both sources use hours for exposure and PCE thresholds, and percent for RH.
    Ordinary T80, post-burn-in Ts80 and extrapolated Te80 are distinct fields.
    """
    get = r.get
    measured = {"true": True, "false": False}.get(
        str(get("Stability_measured")).strip().casefold()
    )
    duration = _number(get("Stability_time_total_exposure"))
    t80 = _number(get("Stability_PCE_T80"), -math.inf)
    notes = []
    if t80 is not None:
        if measured is False:
            notes.append("Source marks stability as unmeasured.")
        if t80 <= 0:
            notes.append("Reported T80 is zero or negative.")
        if duration is not None and t80 > duration:
            notes.append("Reported T80 exceeds test duration.")

    protocol = _text(get("Stability_protocol"))
    light = _text(get("Stability_light_source_type"))
    if light:
        light = {"solar simulator": "Solar simulator", "white led": "White LED"}.get(
            light.casefold(), light
        )
    return dict(
        stability=measured,
        t80=t80,
        duration=duration,
        t95=_number(get("Stability_PCE_T95")),
        ts80=_number(get("Stability_PCE_Ts80")),
        te80=_number(get("Stability_PCE_Te80")),
        protocol=protocol.replace("‐", "-").replace("‑", "-") if protocol else None,
        light=light,
        bias=_text(get("Stability_potential_bias_load_condition")),
        temperature=_temperature(get("Stability_temperature_range")),
        atmosphere=_text(get("Stability_atmosphere")),
        humidity=_number(get("Stability_relative_humidity_average_value"), 0, 100),
        t80_note=" ".join(notes) or None,
    )
