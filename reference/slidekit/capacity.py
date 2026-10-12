"""Estimate how much text each text field holds before it overflows.

The field's usable box is its size minus the text-box insets and the paragraph's
left margin. The line pitch is size x line_factor x the paragraph's percentage
line spacing (or the fixed point spacing when the template sets one). A sample
text is then word-wrapped greedily into the box, measured with the field's real
font file; words wider than a line are broken by character. Each line must leave
slack_em x size of free width, because PowerPoint's own layout occasionally wraps
a line that measures up to about 0.01 em short of the box.

Defaults were checked against PowerPoint 16 through COM on this template: the
line pitch PowerPoint uses is 1.2 x size x spacing (measured 1.16 to 1.20), and
with slack_em = 0.1 every tested field held the reported text within its box
while one more line overflowed it.
"""

DEFAULTS = {"line_factor": 1.2, "slack_em": 0.1, "font_file": None}

import math
from collections import deque
from functools import lru_cache
from itertools import cycle

from matplotlib import font_manager
from PIL import ImageFont
from pptx.enum.shapes import PP_PLACEHOLDER

from .styles import resolve_style, theme_fonts

EMU_PER_PT = 12700
EMU_PER_CM = 360000
SCALE = 20
SAMPLE_TEXT = (
    "The model was trained on a curated set of structures and tested on a held-out split. "
    "Energy errors stay below two millielectronvolts per atom across most of the test set, "
    "while force errors grow near the surface. These results suggest that the reference data "
    "cover the bulk well but miss rare local environments, which is where new calculations "
    "should go next."
)


@lru_cache(maxsize=None)
def font_file(typeface, bold, italic):
    """Locate the installed font file for a typeface; raises ValueError if absent."""
    props = font_manager.FontProperties(family=typeface, weight="bold" if bold else "normal",
                                        style="italic" if italic else "normal")
    return font_manager.findfont(props, fallback_to_default=False)


def next_token(stream, source):
    """Return the next token without consuming it, refilling stream from source.

    Returns None once both stream and source are exhausted.
    """
    if not stream:
        token = next(source, None)
        if token is None:
            return None
        stream.append(token)
    return stream[0]


def take_line(font, stream, source, width):
    """Consume tokens from stream into one line no wider than width; return the line."""
    line = ""
    while True:
        token = next_token(stream, source)
        if token is None:
            return line
        trial = f"{line} {token}" if line else token
        if font.getlength(trial) <= width:
            line = trial
            stream.popleft()
            continue
        if line:
            return line
        cut = 1
        while cut < len(token) and font.getlength(token[:cut + 1]) <= width:
            cut += 1
        stream[0] = token[cut:]
        if not stream[0]:
            stream.popleft()
        return token[:cut]


def fill_box(font, sample, width, lines):
    """Greedily wrap the repeated sample into `lines` lines; return the line strings."""
    source, stream = cycle(sample.split()), deque()
    return [take_line(font, stream, source, width) for _ in range(lines)]


def wrap_text(font, text, width):
    """Word-wrap one paragraph into lines no wider than width (font units).

    Uses the same rules as fill_box, so tables and text fields wrap alike.
    Returns the list of line strings; [''] for an empty paragraph.
    """
    stream, lines = deque(text.split()), []
    while stream:
        lines.append(take_line(font, stream, iter(()), width))
    return lines or [""]


def usable_box(placeholder, style):
    """Return (width_pt, height_pt) of the text area: box minus insets and paragraph marL."""
    ins = style["insets"]
    width = placeholder.width - ins["lIns"] - ins["rIns"] - style["margin_left"]
    height = placeholder.height - ins["tIns"] - ins["bIns"]
    return width / EMU_PER_PT, height / EMU_PER_PT


def field_capacity(placeholder, style, size_pt, sample, settings):
    """Compute one text field's capacity.

    Parameters:
        placeholder: python-pptx layout placeholder (for its box).
        style: output of styles.resolve_style.
        size_pt: font size to test, in points.
        sample: text whose word and letter mix stands in for real content.
        settings: dict with line_factor, slack_em and font_file (see DEFAULTS).
    Returns:
        dict: idx, type, font, size_pt, pitch_pt, width_cm, height_cm, lines,
        chars_per_line, max_chars, max_words, and text (the wrapped lines that fit).
    """
    width, height = usable_box(placeholder, style)
    kind, value = style["line"]
    pitch = value if kind == "pts" else size_pt * settings["line_factor"] * value
    lines = max(0, math.floor(height / pitch + 1e-9))
    path = settings["font_file"] or font_file(style["typeface"], style["bold"], style["italic"])
    font = ImageFont.truetype(path, round(size_pt * SCALE))
    wrap = (width - settings["slack_em"] * size_pt) * SCALE
    text = fill_box(font, sample, wrap, lines) if wrap > 0 else []
    chars = sum(len(t) for t in text)
    name = style["typeface"] + (" Bold" if style["bold"] else "") + (" Italic" if style["italic"] else "")
    return {
        "idx": placeholder.placeholder_format.idx,
        "type": placeholder.placeholder_format.type.name,
        "font": name, "size_pt": size_pt, "pitch_pt": round(pitch, 2),
        "width_cm": round(width * EMU_PER_PT / EMU_PER_CM, 2),
        "height_cm": round(height * EMU_PER_PT / EMU_PER_CM, 2),
        "lines": lines, "chars_per_line": round(chars / lines) if lines else 0,
        "max_chars": chars, "max_words": sum(len(t.split()) for t in text), "text": text,
    }


def layout_capacities(prs, size_pt=None, sample=SAMPLE_TEXT, settings=None):
    """Compute capacities for every text field of every layout.

    Parameters:
        prs: an opened Presentation.
        size_pt: font size for every field, or None for each field's template default.
        sample: see field_capacity.
        settings: overrides of DEFAULTS, or None.
    Returns:
        list of {'layout': name, 'fields': [capacity dicts sorted by idx]}.
        Picture placeholders are skipped; OBJECT placeholders are kept, since
        they accept text as well as images.
    """
    settings = {**DEFAULTS, **(settings or {})}
    out = []
    for master in prs.slide_masters:
        fonts = theme_fonts(master)
        for layout in master.slide_layouts:
            rows = [field_capacity(ph, style, size_pt or style["size_pt"], sample, settings)
                    for ph, style in ((ph, resolve_style(ph, master, fonts))
                                      for ph in layout.placeholders
                                      if ph.placeholder_format.type != PP_PLACEHOLDER.PICTURE)]
            out.append({"layout": layout.name, "fields": sorted(rows, key=lambda r: r["idx"])})
    return out


def group_identical(layouts):
    """Group layouts whose capacity rows are identical; returns lists of layout dicts."""
    groups = {}
    for entry in layouts:
        key = tuple(tuple((k, str(v)) for k, v in sorted(r.items())) for r in entry["fields"])
        groups.setdefault(key, []).append(entry)
    return list(groups.values())
