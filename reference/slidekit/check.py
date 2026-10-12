"""The limits a built slide must meet. Each check returns a list of problems; an empty list is a pass.

text_fit measures what PowerPoint laid out (COM TextRange line count and bound width), not a guess:
pptlive's overflow_risk only reports that autosize is off. alt_paths checks that every picture's alt text
names a file in the week folder, the one link from slide to figure. lint is pptlive's own lint on the slide.
overlaps refuses two named boxes whose rectangles intersect. on_slide refuses a box, or the text laid out in it, that
passes the slide's right or bottom edge. clear_of_titles refuses a laid-out box that sits on the text of the title or
subtitle (a cavity key in the subtitle line under a long subtitle: trial slide 906, 2026-10-09).

Reading from PowerPoint is split from judging. read_boxes() reads every named box once (its rectangle, and the bounds
and line count of its laid-out text) and read_titles() reads the title and subtitle text once; text_fit_in, on_slide_in,
overlaps_in and clear_of_titles_in judge those values in Python. slide_problems() runs the five checks over one read:
567 COM calls and 1.2 s became 258 and 0.5 s on slide 723 (.script/out/alf-remake/com-speed.md). text_fit, on_slide,
overlaps and clear_of_titles keep their (slide, names) signatures and read for themselves.
"""
from collections import namedtuple
from pathlib import Path

from slidekit.deck import MSO_PLACEHOLDER, PLACEHOLDER_KEYS, locate
from slidekit.text import NOTE

MAX_LINES_PROBED = 50
SLACK_PT = 0.5

#: A box's rectangle (points) and, when it has text, that text's Bounds; ``lines`` is None for a NOTE box (not counted).
Box = namedtuple("Box", "left top width height text")
Bounds = namedtuple("Bounds", "left top width height lines")


def line_count(text_range):
    """How many lines PowerPoint laid ``text_range`` out on."""
    count = 0
    while count < MAX_LINES_PROBED and text_range.Lines(count + 1, 1).Length > 0:
        count += 1
    return count


def read_boxes(slide, names):
    """{name: Box} for every box in ``names``, each read once: rectangle, and for a box with text the laid-out text's
    bounds and line count (not counted for a NOTE box). Raises LookupError for a name the slide lacks or repeats."""
    boxes = {}
    for name in dict.fromkeys(names):
        shape, _ = locate(slide, name)
        text = None
        if shape.HasTextFrame and shape.TextFrame.HasText:
            text_range = shape.TextFrame.TextRange
            text = Bounds(text_range.BoundLeft, text_range.BoundTop, text_range.BoundWidth, text_range.BoundHeight,
                          None if name.startswith(NOTE) else line_count(text_range))
        boxes[name] = Box(shape.Left, shape.Top, shape.Width, shape.Height, text)
    return boxes


def read_titles(slide):
    """[(key, left, top, right, bottom)] of the laid-out text of the title and subtitle placeholders (one scan)."""
    found = {key: [] for key in PLACEHOLDER_KEYS}
    for shape in slide.com.Shapes:
        if shape.Type == MSO_PLACEHOLDER:
            kind = shape.PlaceholderFormat.Type
            for key, kinds in PLACEHOLDER_KEYS.items():
                if kind in kinds:
                    found[key].append(shape)
    texts = []
    for key, shapes in found.items():
        for shape in shapes:
            if shape.HasTextFrame and shape.TextFrame.HasText:
                r = shape.TextFrame.TextRange
                texts.append((key, r.BoundLeft, r.BoundTop, r.BoundLeft + r.BoundWidth, r.BoundTop + r.BoundHeight))
    return texts


def text_fit_in(boxes, names):
    """Problems for the text boxes ``names`` of ``boxes``: more than one line, or text wider than its box. A note box
    (name starting NOTE, text.py) wraps its lines instead: its problem is text taller than the box."""
    problems = []
    for name in names:
        box = boxes[name]
        if box.text is None:
            continue
        if name.startswith(NOTE):
            if box.text.height > box.height + SLACK_PT:
                problems.append(f"{name}: text {box.text.height:.0f} pt tall in a {box.height:.0f} pt box")
            continue
        if box.text.lines > 1:
            problems.append(f"{name}: laid out on {box.text.lines} lines")
        if box.text.width > box.width + SLACK_PT:
            problems.append(f"{name}: text {box.text.width:.0f} pt wide in a {box.width:.0f} pt box")
    return problems


def on_slide_in(boxes, names, size):
    """Problems for the boxes ``names`` (text or pictures) whose box or laid-out text passes the slide's right or
    bottom edge, ``size`` = (width, height) in pt. A caption box with word wrap off grows with its text, so text_fit
    alone passed a caption that ran off the slide (week 7, slide 405; doc/06 B2)."""
    width, height = size
    problems = []
    for name in names:
        box = boxes[name]
        right, bottom = box.left + box.width, box.top + box.height
        if box.text is not None:
            right = max(right, box.text.left + box.text.width)
            bottom = max(bottom, box.text.top + box.text.height)
        if right > width + SLACK_PT or bottom > height + SLACK_PT:
            problems.append(f"{name}: reaches {right:.0f} x {bottom:.0f} pt on a {width:.0f} x {height:.0f} pt slide")
    return problems


def overlaps_in(boxes, names, allowed=()):
    """Problems for every pair of the boxes ``names`` whose rectangles overlap by more than SLACK_PT.

    ``allowed``: pairs (as frozensets of two names) meant to overlap, e.g. a label laid over its picture."""
    rectangles = [(n, boxes[n].left, boxes[n].top, boxes[n].left + boxes[n].width, boxes[n].top + boxes[n].height)
                  for n in names]
    problems = []
    for index, (name, left, top, right, bottom) in enumerate(rectangles):
        for other, o_left, o_top, o_right, o_bottom in rectangles[index + 1:]:
            across = min(right, o_right) - max(left, o_left)
            down = min(bottom, o_bottom) - max(top, o_top)
            if across > SLACK_PT and down > SLACK_PT and frozenset((name, other)) not in allowed:
                problems.append(f"{name} and {other} overlap by {across:.0f} x {down:.0f} pt")
    return problems


def clear_of_titles_in(boxes, titles, names):
    """Problems for the boxes ``names`` whose rectangle meets the laid-out text of the title or subtitle
    (``titles``: read_titles())."""
    problems = []
    for name in names:
        box = boxes[name]
        for key, left, top, right, bottom in titles:
            across = min(right, box.left + box.width) - max(left, box.left)
            down = min(bottom, box.top + box.height) - max(top, box.top)
            if across > SLACK_PT and down > SLACK_PT:
                problems.append(f"{name} sits on the {key} text by {across:.0f} x {down:.0f} pt")
    return problems


def text_fit(slide, names):
    """text_fit_in over a fresh read of the boxes ``names``."""
    return text_fit_in(read_boxes(slide, names), names)


def on_slide(slide, names, size):
    """on_slide_in over a fresh read of the boxes ``names``."""
    return on_slide_in(read_boxes(slide, names), names, size)


def overlaps(slide, names, allowed=()):
    """overlaps_in over a fresh read of the boxes ``names``."""
    return overlaps_in(read_boxes(slide, names), names, allowed)


def clear_of_titles(slide, names):
    """clear_of_titles_in over a fresh read of the boxes ``names`` and of the title and subtitle."""
    return clear_of_titles_in(read_boxes(slide, names), read_titles(slide), names) if names else []


def slide_problems(slide, text_names, pictures, laid, overlay, size, week, laps=None):
    """All five checks over one read of the slide: text_fit of ``text_names``, alt_paths of ``pictures``, overlaps and
    clear_of_titles of ``laid`` (``overlay``: pairs allowed to overlap), on_slide of every box named. ``size`` is the
    slide's (width, height); ``laps`` (slidekit.timing.Laps) times the read and the judging."""
    from contextlib import nullcontext
    step = laps.step if laps else (lambda name: nullcontext())
    with step("check.read"):
        boxes = read_boxes(slide, [*text_names, *pictures, *laid])
        titles = read_titles(slide) if laid else []
    with step("check.rules"):
        problems = text_fit_in(boxes, text_names)
        problems += alt_paths(slide, pictures, week)
        problems += overlaps_in(boxes, laid, overlay)
        problems += clear_of_titles_in(boxes, titles, laid)
        problems += on_slide_in(boxes, list(dict.fromkeys([*text_names, *pictures, *laid])), size)
    return problems


def alt_paths(slide, names, week):
    """Problems for the pictures ``names``: an alt text that names no file in ``week``."""
    problems = []
    for name in names:
        shape, _ = locate(slide, name)
        alt = shape.AlternativeText.strip().replace("\\", "/")
        if not alt or not (Path(week) / alt).is_file():
            problems.append(f"{name}: alt text {alt!r} names no file in {Path(week).name}")
    return problems


def lint(deck, slide):
    """pptlive lint findings on this one slide, as messages.

    pptlive addresses shapes by slide position, so a slide inserted or moved while the lint runs (13 to 16 s) leaves
    its anchors stale; that is reported as a problem to rerun, not raised."""
    try:
        return [f"lint: {finding.get('rule', '?')}: {finding.get('message', finding)}"
                for finding in deck.lint(within=f"slide:{slide.com.SlideIndex}")]
    except Exception as error:  # pptlive.exceptions.AnchorNotFoundError and its kin
        return [f"lint: skipped, the deck changed while it ran ({type(error).__name__}); run the build again"]
