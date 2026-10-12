"""Write one Pi brief per slide text from a TOML list, with the length limit the slide box allows.

    .venv/Scripts/python .script/pi_brief.py TEXTS.toml OUT_DIR

then  .venv/Scripts/python .script/pi_batch.py OUT_DIR/*.md --name RUN   and   .script/pi_place.py.

TEXTS.toml:

    context = '''The deck: how one CO₂ molecule hops between the cavities of ALF ... (what the deck is about, the terms
    the reader needs; one paragraph)'''

    [[text]]
    name = "s742-concentration"          # file name of the brief and of Pi's reply; one text per brief
    kind = "subtitle"                    # subtitle | caption | note | description | abstract
    draft = "Eb change with CO₂ concentration: SC to LC rises from 0.745 to 0.870 eV"
    page = "Data page of E5: barrier against the count of other CO₂."   # what the page shows
    must = ["Eb change with CO₂ concentration", "0.745", "0.870 eV"]     # checked by the worker
    limit = 65                           # optional: characters for subtitle/caption, words otherwise
    previous = "..."                     # optional, with correction: a reply sent back to Pi
    correction = "..."

Default limits come from the boxes of the deck template (measured 2026-10-09 on week-7_co2-movement-2.pptx): a
subtitle box is 909 pt wide at about 12.2 pt per character, so 65 characters fit on one line (80 to 85 ran off the slide
on five pages); a caption is one unbroken 14 pt line under the plots, 125 characters; a note beside a plot (444 pt wide,
330 pt tall) holds about 75 words, a description at the left of a description page (330 pt wide) about 90, an abstract
(440 pt wide, 400 pt tall) about 190. subtitle and caption briefs carry `length: short` (the faster model).

Every brief carries the house rules (passive voice, digit CO₂ counts, the user's key phrases verbatim, energy differences and
causes only, no undefined term, no pointer to figures); the vocabulary bank and the voice sample are attached by
pi_batch.py, not here. A brief is drafted text plus facts: Pi rewrites, never invents (user 2026-10-09: "u write text
first and then ask pi to rephrase").
"""
import argparse
import sys
import tomllib
from pathlib import Path

LIMIT = {"title": 90, "subtitle": 65, "caption": 125, "note": 75, "description": 90, "abstract": 190}
UNIT = {"title": "characters", "subtitle": "characters", "caption": "characters"}
TASK = {
    "title": "Write the complete main title of one slide, at most {n} characters. Preserve its subject, route, "
             "brackets and meaning. Use the existing upper-case title scheme, CO₂ as written, and digits for CO₂ "
             "quantities. Do not introduce a new claim or append subtitle-style information. Reply with title only.",
    "subtitle": "Rewrite the subtitle of one slide: one sentence on one line, at most {n} characters, no full stop. "
                "State the supplied total CO₂ count, including any moving CO₂; if several systems are covered, state "
                "their totals. Write every CO₂ count with digits, including any moving or other CO₂ count. "
                "All non-CO₂ numbers remain excluded. Integrate the total naturally into the complete sentence, "
                "without repeating the same count in words and digits or appending a redundant suffix. "
                "When naming a barrier, say \"energy barrier\", never \"Eb\". Single-point energy remains "
                "\"energy\" and must not become an energy barrier (existing single-point/NEB distinction).",
    "caption": "Rewrite the caption under the plots of one slide: one line, at most {n} characters in all. It says what is "
               "drawn and defines its terms; it does not give the finding.",
    "note": "Rewrite the note beside or under the plot of one data page: the energies, their differences and the cause. At "
            "most {n} words, one or two short paragraphs.",
    "description": "Rewrite the description of one experiment, at the left of its first page: what was done and why, in "
                   "plain words, without the results. At most {n} words, one or two short paragraphs.",
    "abstract": "Rewrite the abstract on the ABSTRACT page: four short paragraphs on the frames of the vocabulary bank's "
                "\"Abstract structure\". At most {n} words. Keep every number exactly.",
}
RULES = (
    "You are a science writer. You have no tools and need none: everything you need is in this message. Do not ask "
    "questions. Reply with the requested text only, nothing before or after it.\n\n{context}\n\n"
    "Hard rules: use only the facts given; do not change any number or its rounding. Passive voice, never \"we\". "
    "A count of one CO₂ is written \"1 CO₂\", never \"one CO₂\", \"single CO₂\" or \"lone\"; "
    "the CO₂ \"rotates\" (never turn, flip, spin); a hop is written \"SC to SC\" or "
    "\"SC to LC\"; CO₂ counts use digits consistently; counts naming other things remain words; "
    "symbols as written (CO₂, Å, °). Use the user's key phrases word "
    "for word, never another name for them. A conclusion states an energy difference and its cause, never a judgement "
    "of use (\"is enough\", \"can be ignored\", \"negligible\", \"free\", \"one barrier stands for ...\"); where the "
    "cause is not found, say \"the source is not determined\". Use no term the page does not define, and no quantity "
    "other than Eb (the highest CI-NEB image above image 0), energy differences and geometry. Do not point at "
    "figures (\"left\", \"right\", \"figure\", \"panel\", \"(a)\", \"next page\"). Learn the author's plain wording from "
    "the vocabulary bank and voice sample attached below.\n"
)


def brief(context, text):
    """The brief for one [[text]] entry, as a string."""
    kind = text["kind"]
    if kind not in TASK:
        sys.exit(f"{text['name']}: kind must be one of {sorted(TASK)}")
    limit = text.get("limit", LIMIT[kind])
    parts = [RULES.format(context=context.strip())]
    if kind in UNIT and text.get('fast',True):
        parts.append("length: short")
    parts.append("# Task\n" + TASK[kind].format(n=limit) + " Reply with the text only.")
    parts.append("# Draft (rewrite it; keep its meaning and every fact)\n" + text["draft"].strip())
    parts.append("# The page\n" + text["page"].strip())
    if "previous" in text:
        parts.append("# Your previous draft, to correct\n" + text["previous"].strip() + "\nCorrection: " + text["correction"])
    parts.append("# Must include\n" + "\n".join(f"- {item}" for item in text["must"]))
    return "\n\n".join(parts) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("texts", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    listing = tomllib.loads(args.texts.read_text(encoding="utf-8"))
    names = [text["name"] for text in listing["text"]]
    if len(set(names)) != len(names):
        sys.exit("two texts share a name")
    args.out.mkdir(parents=True, exist_ok=True)
    for text in listing["text"]:
        (args.out / f"{text['name']}.md").write_text(brief(listing["context"], text), encoding="utf-8")
    print(f"{len(names)} briefs in {args.out}")


if __name__ == "__main__":
    main()
