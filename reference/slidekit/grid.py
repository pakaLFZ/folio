"""Slide geometry from rows of panels: where every picture box, label and caption goes. Values in, values out.

A row holds panels side by side at one width; each panel is a picture box with an optional label line above it;
a row may carry one text line below it (a caption). The height left after the fixed lines is shared between the
rows by weight. Letters run in reading order, so a row that loses a panel re-letters everything after it.

A slot of a row may be a stack, a tuple of panels one above the other, split by the row's ``stack`` weights with
the row gap between them. The row's height is set by its tallest slot, so a two-panel stack beside one tall panel
puts each stacked panel exactly where two rows of the same weights would (slide 292's left column matches slide
289's bottom-left energy profile), and the lone panel takes the stack's whole height. ``gap`` sets the space between stacked panels (default: the row
gap), ``across`` the space between the row's slots (default: Spacing.across). A panel given a fixed size (``sizes``: panel -> (width, height) pt; one number fixes only the width of its slot and
leaves the height to the stack) keeps it, so a structure picture can
match its size on other slides (the same cell then draws at the same scale); the other slots share the rest of the
width.

A panel named in ``overlay`` (structure pictures) has its label laid over the top of its picture box, as on slide
292, so the title sits on the picture's white margin rather than above it; the picture's job keeps that band free
of atoms (clear_from and --clear-top). Plots are never overlaid: their axes start at the box top.
"""
from dataclasses import dataclass
from string import ascii_lowercase


@dataclass(frozen=True)
class Row:
    """One row: panel names, its weight in the shared height, whether its panels carry labels, its line below."""
    panels: tuple
    weight: float = 1.0
    labelled: bool = True
    below: str = ""
    stack: tuple = ()
    gap: float = None
    across: float = None


def _slots(row):
    """The row's slots as tuples of panels (a lone panel is a stack of one)."""
    return [panel if isinstance(panel, tuple) else (panel,) for panel in row.panels]


def depth(row):
    """Panels in the row's deepest stack."""
    return max(len(slot) for slot in _slots(row))


@dataclass(frozen=True)
class Spacing:
    """Fixed sizes in points: label and caption line heights, gaps across, below a picture, and between rows."""
    label: float = 23.0
    below: float = 24.0
    across: float = 18.0
    under: float = 8.0
    between: float = 24.0


def letters(rows):
    """{panel: "(a)"} in reading order over ``rows``."""
    names = [panel for row in rows for slot in _slots(row) for panel in slot]
    if len(names) > len(ascii_lowercase):
        raise ValueError(f"{len(names)} panels; letters run out at {len(ascii_lowercase)}")
    return {panel: f"({letter})" for panel, letter in zip(names, ascii_lowercase)}


def _widths(slots, width, across, sizes):
    """Width of each slot: the fixed width given for its first panel (``sizes``), the rest shared equally."""
    fixed = {number: sizes[slot[0]][0] for number, slot in enumerate(slots) if slot[0] in sizes}
    rest = (width - across * (len(slots) - 1) - sum(fixed.values())) / max(1, len(slots) - len(fixed))
    return [fixed.get(number, rest) for number in range(len(slots))]


def boxes(region, rows, spacing=Spacing(), sizes=None, overlay=()):
    """{shape name: (left, top, width, height)} for ``fig:x``, ``label:x`` and each row's ``below`` box.

    region: (left, top, width, height) in points the layout fills. Raises when the fixed lines leave no height.
    """
    left, top, width, height = region
    sizes = sizes or {}
    fixed = sum(depth(row) * (spacing.label if row.labelled else 0.0)
                + (depth(row) - 1) * (spacing.between if row.gap is None else row.gap)
                + (spacing.under + spacing.below if row.below else 0.0) for row in rows) + spacing.between * (len(rows) - 1)
    free = height - fixed
    if free <= 0 or not rows:
        raise ValueError(f"the region is {height:.1f} pt high and the labels, captions and gaps take {fixed:.1f}")
    total = sum(row.weight for row in rows)
    placed, y = {}, top
    for row in rows:
        slots = _slots(row)
        between_slots = spacing.across if row.across is None else row.across
        widths = _widths(slots, width, between_slots, sizes)
        label = spacing.label if row.labelled else 0.0
        gap = spacing.between if row.gap is None else row.gap
        share = free * row.weight / total
        height = depth(row) * label + (depth(row) - 1) * gap + share
        for number, slot in enumerate(slots):
            x, across = left + sum(widths[:number]) + number * between_slots, widths[number]
            weights = row.stack if len(slot) > 1 else (1.0,)
            if len(weights) != len(slot):
                raise ValueError(f"a stack of {len(slot)} panels needs {len(slot)} stack weights, not {weights}")
            pictures = height - len(slot) * label - (len(slot) - 1) * gap
            panel_top = y
            for panel, weight in zip(slot, weights):
                picture_height = pictures * weight / sum(weights)
                if panel in sizes and len(sizes[panel]) > 1:  # an overlaid panel's size counts the label band it lies under
                    wanted = sizes[panel][1] - (label if panel in overlay else 0.0)
                    if wanted > picture_height + 0.5:
                        raise ValueError(f"panel {panel}: {sizes[panel][1]} pt high, the slot holds less")
                    picture_height = wanted
                if row.labelled:
                    placed[f"label:{panel}"] = (x, panel_top, across, spacing.label)
                if panel in overlay:  # the picture box starts at the label's top and takes its height too
                    placed[f"fig:{panel}"] = (x, panel_top, across, label + picture_height)
                else:
                    placed[f"fig:{panel}"] = (x, panel_top + label, across, picture_height)
                panel_top += label + picture_height + gap
        y += height
        if row.below:
            placed[row.below] = (left, y + spacing.under, width, spacing.below)
            y += spacing.under + spacing.below
        y += spacing.between
    return placed
