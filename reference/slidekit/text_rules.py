"""Check the slide text of one deck against the user's text rules; prints each break, exits 1 if any.

    .venv/Scripts/python .script/text_rules.py week-7 week-7_co2-movement-2.pptx [--slides 737 741]

Reads every spec in week-N/slides/ whose `deck` is the given file (or only --slides), and checks its [text]:
  - a subtitle allows digits only in an explicit total CO₂ count and never says "Eb" (user 2026-10-12
    permits this count, including moving CO₂). Width is not checked here: slide_build's check.text_fit measures the
    real box (a 74-character subtitle fits; pi_brief.py asks Pi for 65 as a target);
  - no text uses a banned word: the judgement words of the energy rule ("negligible", "is enough", "can be ignored",
    "stands for each", "freely", "cheap", "dearer"), Claude's invented terms ("window peak", "rotation peak",
    "end state", "end-state", "BEP"), "lone" (say "single").
Run it before saying a deck's text is done; `pi_place.py` runs it on the slides it touched. The rules themselves are
in deliverables/CLAUDE.md and spec/deck/vocabulary.md; this file only checks them.
"""
import argparse
import json
import re
import sys
import tomllib
from pathlib import Path

DELIVERABLES = Path(__file__).resolve().parent.parent
BANNED = ["negligible", "is enough", "can be ignored", "stands for each", "freely", "cheap", "dearer", "window peak",
          "rotation peak", "end state", "end-state", "BEP", "lone"]
COUNT = r'\d+(?:\s*(?:[–-]|to)\s*\d+)?'
COUNT_LIST = COUNT + r'(?:\s*(?:,\s*(?:and|or)?|or|and|/)\s*' + COUNT + r')*'
TOTAL_CO2 = re.compile(r'\b' + COUNT + r'(?:\s*(?:,|or|and)\s*' + COUNT + r')*\s+CO₂\s+total\b', re.I)
CO2_COUNT = re.compile(r'\b'+COUNT+r'(?:\s*(?:,|or|and|/)\s*'+COUNT+r')*\s+(?:(?:other|moving|travelling|rotating)\s+)?CO₂\b',re.I)
CO2_TOTAL_AFTER = re.compile(
    r'\b(?:total\s+)?CO₂(?:\s+(?:totals?|counts?))?'
    r'(?:,\s*including moving CO₂,)?'
    r'(?:\s+(?:in|the|system|is|are|of|at|rest|cavity|centres))*\s*[:=]?\s*'
    + COUNT_LIST + r'\b', re.I)
CO2_PARTITIVE_COUNTS = re.compile(r'\b'+COUNT+r'\s+of\s+'+COUNT+r'\s+CO₂\b',re.I)
CO2_PARTITIVE = re.compile(r'\b'+COUNT+r'\s+(?:of them\s+)?(?:travels?|moves?|hops?|rotates?)\b',re.I)
WORD_CO2_COUNT = re.compile(r'\b(?:one|two|three|four|five|six|seven|eight|nine|ten|single)\s+(?:(?:other|moving|travelling|rotating)\s+)?CO₂\b',re.I)


def breaks(key, text, require_total=False):
    """[str] the rules ``text`` (the value of [text] ``key``) breaks."""
    found = []
    if key.startswith("Subtitle") or key == "subtitle":
        residual=CO2_TOTAL_AFTER.sub('',CO2_COUNT.sub('',CO2_PARTITIVE_COUNTS.sub('',text)))
        if CO2_COUNT.search(text):
            residual=CO2_PARTITIVE.sub('',residual)
        if re.search(r"\d",residual):
            found.append("subtitle has a number other than a CO₂ quantity")
        if require_total and not (CO2_COUNT.search(text) or CO2_TOTAL_AFTER.search(text)):
            found.append('subtitle lacks total CO₂ count including moving CO₂')
        if WORD_CO2_COUNT.search(text):
            found.append('CO₂ count is written in words; use digits consistently')
        if re.search(r"\bEb\b", text):
            found.append("subtitle says Eb")
    for word in BANNED:
        if re.search(rf"\b{re.escape(word)}\b", text, flags=re.I):
            found.append(f'uses "{word}"')
    return found


def check(week, deck, slides=None):
    """[(slide id, key, break)] over the deck's specs (or only ``slides``)."""
    found = []
    live_manifest = DELIVERABLES / week / 'subtitle-totals.json'
    live = set(json.loads(live_manifest.read_text(encoding='utf-8'))['pages']) if live_manifest.exists() else None
    for path in sorted((DELIVERABLES / week / "slides").glob("*.toml")):
        spec = tomllib.loads(path.read_text(encoding="utf-8"))
        if spec.get("deck") != deck or (slides and str(spec.get("slide_id")) not in slides):
            continue
        if live is not None and str(spec.get('slide_id')) not in live:
            continue
        for key, text in spec.get("text", {}).items():
            found += [(spec["slide_id"], key, problem) for problem in breaks(
                key, text, require_total='week-7-ALF-ppts-new' in str(week))]
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("week")
    parser.add_argument("deck")
    parser.add_argument("--slides", nargs="*")
    args = parser.parse_args()
    found = check(args.week, args.deck, args.slides)
    for slide, key, problem in found:
        print(f"{slide} {key}: {problem}")
    print(f"text rules: {len(found)} break(s)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
