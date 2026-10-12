"""The research plot style, as a pack option (folio itself imposes no style).

Warm near-black ink, warm greys, one orange accent, bold left panel titles, a
shared legend at the bottom, x grid only, no top or right spine, no grey text.
Sizes are the house sizes for an 89 mm figure, scaled to the slot's width and
never below them. Margins are lengths, not fractions: the layout engine places
labels, title and legend from their measured sizes plus a fixed pad in pt, so
a short or narrow box keeps every label inside the figure and apart.
"""
from __future__ import annotations

INK = "#1F1E1C"
SERIES = ["#22211F", "#8F8E86", "#C0BFB7", "#5A5954"]
ACCENT = "#F5572F"
ACCENT_TINTS = ["#F2AB98", "#FADDD3"]
ONE_COLUMN_PT = 89 / 25.4 * 72
PAD_PT = 3


def scale_for(width_pt: float) -> float:
    """How much larger than the 89 mm house sizes the text must be for this box."""
    return max(1.0, min(2.0, width_pt / ONE_COLUMN_PT))


def colours(accent_flags: list[bool]) -> list[str]:
    """One colour per series: the accent for the flagged one, greys for the rest."""
    greys = iter(SERIES)
    return [ACCENT if flag else next(greys, SERIES[-1]) for flag in accent_flags]


def apply(ax, scale: float) -> None:
    """Style one axes: spines, ticks, grid and text colours."""
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color(INK)
        ax.spines[side].set_linewidth(0.6)
    ax.tick_params(colors=INK, labelsize=7 * scale, width=0.6)
    ax.xaxis.label.set_color(INK)
    ax.yaxis.label.set_color(INK)
    ax.xaxis.label.set_size(7 * scale)
    ax.yaxis.label.set_size(7 * scale)
    ax.grid(axis="x", color="0.90", linewidth=0.5)
    ax.set_axisbelow(True)


def title(ax, text: str, scale: float) -> None:
    """A bold, left-aligned panel title in ink."""
    ax.set_title(text, loc="left", pad=4, fontsize=8 * scale, fontweight="bold", color=INK)


def legend(fig, handles, labels, scale: float) -> None:
    """The one shared legend: horizontal, frameless, below the panels."""
    fig.legend(handles, labels, loc="outside lower center", ncol=min(len(labels), 4), frameon=False, fontsize=7 * scale, labelcolor=INK, handlelength=1.6)


def pad(fig) -> None:
    """The space around and between the parts, in pt whatever the box size."""
    fig.get_layout_engine().set(w_pad=PAD_PT / 72, h_pad=PAD_PT / 72, wspace=0, hspace=0)


def collapsed(fig, ax) -> bool:
    """Whether the labels left the axes no room: the box is too small for the house sizes."""
    box = ax.get_position()
    return box.width <= 0.05 or box.height <= 0.05
