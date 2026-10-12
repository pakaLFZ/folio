"""A named text box written from the spec, word wrap off, so it is one line or the check refuses it.

A box whose name starts with NOTE is a block of explanation (user 2026-10-08: "add a block of text to explain what
does it mean"; "我允许自动换行。而且两段之间需要有一行空行"): its lines wrap, and each blank line of the spec's text
is kept as an empty paragraph between two paragraphs. check.text_fit then asks only that it fits the box's height.

A hand edit survives a build (retrospective doc/06 B7; the user rewrote a note on slide 335 in the deck, 2026-10-08):
hand_edited() says the deck's text is neither what the last build wrote nor what this build would write, and the build
then keeps the deck's text and names the edit to copy into the spec.
"""
from slidekit.deck import PLACEHOLDER_KEYS, locate

NOTE = "note"


def write(slide, name, text):
    """Set the text of the box named ``name`` to ``text``; word wrap off, or on for a NOTE box."""
    wrap = name.startswith(NOTE)
    shape, group = locate(slide, name)
    if group is not None or name in PLACEHOLDER_KEYS:   # COM directly: pptlive knows neither
        shape.TextFrame.TextRange.Text = text.replace("\n", "\r")
        shape.TextFrame.WordWrap = -1 if wrap else 0
        return
    slide.shapes[name].set_text(text)
    slide.shapes[name].set_text_frame(word_wrap=wrap)


def deck_text(slide, name):
    """The text of box ``name`` as the deck holds it, paragraphs joined by newlines as the spec writes them; None when
    the slide has no such box yet."""
    try:
        shape, _ = locate(slide, name)
    except LookupError:
        return None
    return shape.TextFrame.TextRange.Text.replace("\r", "\n")


def hand_edited(present, built, wanted):
    """True when the deck's text ``present`` was changed by hand: it differs from ``built``, what the last build
    wrote, and from ``wanted``, what this build writes. Unknown ``built`` (no record yet) or no box: False."""
    return present is not None and built is not None and present != built and present != wanted
