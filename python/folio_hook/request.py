"""The hook request, pure part: what folio sends a hook, and the size maths.

A hook receives one JSON object: ``{"inputs": {...}, "box": {"w": pt, "h": pt},
"dpi": int, "out": path, "format": "png" | "svg"}``. The figure must be written
at exactly the box size; it is never cropped or rescaled afterwards.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

PT_PER_INCH = 72.0


@dataclass(frozen=True)
class Request:
    """One hook request.

    Attributes:
        inputs: what the slide asked to plot, already checked against the hook's schema.
        width_pt, height_pt: the slot box in pt.
        dpi: output resolution for raster output.
        out: the path the figure must be written to.
        format: "png" or "svg".
    """

    inputs: dict[str, Any]
    width_pt: float
    height_pt: float
    dpi: int
    out: str
    format: str = "png"
    extra: dict[str, Any] = field(default_factory=dict)

    @property
    def size_inches(self) -> tuple[float, float]:
        """The figure size matplotlib needs, in inches."""
        return (self.width_pt / PT_PER_INCH, self.height_pt / PT_PER_INCH)

    @property
    def size_pixels(self) -> tuple[int, int]:
        """The pixel size folio checks a PNG against."""
        return (round(self.width_pt * self.dpi / PT_PER_INCH), round(self.height_pt * self.dpi / PT_PER_INCH))


def parse_request(data: dict[str, Any]) -> Request:
    """Build a Request from the decoded JSON folio sent.

    Args:
        data: the decoded request object.

    Returns:
        The request. Raises ValueError naming the missing key.
    """
    try:
        box = data["box"]
        return Request(
            inputs=dict(data.get("inputs") or {}),
            width_pt=float(box["w"]),
            height_pt=float(box["h"]),
            dpi=int(data.get("dpi", 200)),
            out=str(data["out"]),
            format=str(data.get("format", "png")),
            extra={k: v for k, v in data.items() if k not in {"inputs", "box", "dpi", "out", "format"}},
        )
    except KeyError as missing:
        raise ValueError(f"hook request lacks {missing}") from None
