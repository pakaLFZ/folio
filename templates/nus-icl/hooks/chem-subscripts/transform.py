"""chem-subscripts text hook: the digits of a chemical formula become subscripts.

CO2 -> CO_{2}, H2O -> H_{2}O, Zr6O4(OH)4 -> Zr_{6}O_{4}(OH)_{4}. A word is a
formula only when every capital starts a real element symbol and it holds a
digit, so 300 K, B3LYP, A4 and Fig2 stay as written, and text already marked
up (CO_{2}) is left alone.
"""
from __future__ import annotations

import re

from folio_hook import run

ELEMENTS = set(
    "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr "
    "Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb "
    "Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr".split()
)
UNIT = r"(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)"
FORMULA = re.compile(rf"(?<![\w{{}}_^]){UNIT}+(?![\w{{}}])")
SYMBOL = re.compile(r"[A-Z][a-z]?")
COUNT = re.compile(r"(?<=[A-Za-z)])(\d+)")


def is_formula(word: str) -> bool:
    """Whether a word is a chemical formula with at least one count."""
    return any(c.isdigit() for c in word) and all(s in ELEMENTS for s in SYMBOL.findall(word))


def subscript(word: str) -> str:
    """Write a formula's counts as subscripts."""
    return COUNT.sub(r"_{\1}", word) if is_formula(word) else word


def transform(request) -> str:
    """The slot's text with every formula's counts as subscripts."""
    return FORMULA.sub(lambda m: subscript(m.group(0)), request.text)


if __name__ == "__main__":
    run(transform)
