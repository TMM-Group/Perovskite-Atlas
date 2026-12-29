"""PDP display formulas. Keep the source string separate from interpretations."""

from decimal import Decimal, InvalidOperation


def _parts(value):
    return tuple(s.strip() for s in str(value or "").split(";") if s.strip())


def _numbers(parts):
    try:
        values = tuple(Decimal(s) for s in parts)
    except InvalidOperation:
        return ()
    return values if all(v.is_finite() and v > 0 for v in values) else ()


def composition_fields(r):
    """Read one flattened historical or NOMAD row. Never infer from nearby rows."""

    def field(name):
        return r.get("Perovskite_composition_" + name)

    raw = field("long_form")
    label = str(raw or "").strip()
    short = str(field("short_form") or "").strip()

    def result(value, note=None):
        return dict(composition=value, composition_raw=raw, composition_note=note)

    if label and "nan" in label:
        # "nan" denotes a missing field in the upstream concatenated formula.
        partial = label.replace("nan", "").strip()
        if partial:
            return result(
                partial,
                "Partial composition. Missing ion placeholders were removed.",
            )
        return result(None, "Only missing-value placeholders in the source.")

    a, b, x = (field(k + "_ions") for k in "abc")
    ac, bc, xc = (_parts(field(k + "_ions_coefficients")) for k in "abc")
    abc3 = str(field("perovskite_ABC3_structure")).lower() == "true"
    if not label:
        # Only this specific ABX3 series has two matching sets of ratios.
        # The source mixes ratios such as 3;7 with fractions such as 0.3;0.7.
        ratios = _numbers(ac)
        if (
            abc3
            and (a, b, x) == ("MA | FA", "Pb", "Br; I")
            and bc == ("1",)
            and len(ratios) == 2
            and _numbers(xc) == ratios
        ):
            u, v = (n / sum(ratios) for n in ratios)
            # Do not print a rounded repeating decimal as an exact coefficient.
            if max(-u.as_tuple().exponent, -v.as_tuple().exponent) <= 6:
                basis = (
                    "solution"
                    if field("assumption") == "Solution composition"
                    else "reported"
                )
                return result(
                    f"MA{u:f}FA{v:f}Pb(Br{u:f}I{v:f})3",
                    f"Nominal ABX3 from {basis} MA:FA and Br:I ratios "
                    f"({':'.join(ac)} each). Film stoichiometry was not verified.",
                )
        if (a, b, x) == ("Cs; FA | FPEAI", "Pb | Pb", "Br; I") and (ac, bc, xc) == (
            ("0.2", "0.8"),
            ("1",),
            ("0.9", "2.1"),
        ):
            return result(
                "Cs0.2FA0.8PbBr0.9I2.1",
                "Absorber from the reported ion coefficients. FPEAI is listed separately.",
            )
        if short and "nan" not in short:
            return result(short, "Only a short composition label is available.")
        return result(None, "No composition was reported in the source record.")

    if label == short and not (ac and bc and xc):
        return result(label, "Species only. The source omits stoichiometric ratios.")
    if x == "Cs; FA; MA" and len(xc) != 3:
        return result(label, "Source ion names and coefficient counts disagree.")
    if x and set(_parts(x)) <= {"Cl", "Br", "I"}:
        if not xc:
            return result(label, "Halide ratios are unavailable in the source.")
        if sum(_numbers(xc)) == 1:
            return result(
                label,
                "Reported halide coefficients total 1. No factor of 3 was added.",
            )
    if label == short:
        return result(label, "Source shorthand. Full stoichiometry is uncertain.")
    return result(label)
