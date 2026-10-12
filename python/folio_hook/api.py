"""The hook author's functions. Output goes through a sink so the same calls
work in a spawned process (JSON lines on stdout) and in a warm worker
(collected per request)."""
from __future__ import annotations

import json
import os
import sys
from typing import Any, Callable

from .request import Request, parse_request


class HookFailure(Exception):
    """Raised by fail(); folio records the message and keeps the last good figure."""


_warnings: list[dict[str, Any]] | None = None


def warn(message: str, field: str | None = None) -> None:
    """Report a problem with the figure without failing it.

    Args:
        message: what is wrong, in plain words.
        field: the input key it concerns, if any.
    """
    record = {"warning": message, **({"field": field} if field else {})}
    if _warnings is not None:
        _warnings.append(record)
    else:
        sys.stdout.write(json.dumps(record) + "\n")
        sys.stdout.flush()


def fail(message: str) -> None:
    """Stop the hook; folio shows the last good figure with this message."""
    raise HookFailure(message)


def read_request(stream: Any = None) -> Request:
    """Read the request folio wrote on stdin.

    Returns:
        The parsed request.
    """
    return parse_request(json.load(stream or sys.stdin))


def save_figure(fig: Any, request: Request) -> str:
    """Write a matplotlib figure at exactly the box size.

    The figure is resized to the box, saved without ``bbox_inches="tight"``
    (which would change the size), and written atomically.

    Args:
        fig: a matplotlib Figure.
        request: the hook request.

    Returns:
        The path written.
    """
    fig.set_size_inches(*request.size_inches)
    tmp = f"{request.out}.part"
    fig.savefig(tmp, dpi=request.dpi, format=request.format)
    os.replace(tmp, request.out)
    return request.out


def run(draw: Callable[[Request], None]) -> None:
    """Run a hook script once: read the request, draw, exit.

    Exits 0 on success, 1 after fail() or an exception (the message goes to
    stderr, which folio shows as the stderr tail).
    """
    try:
        draw(read_request())
    except HookFailure as failure:
        sys.stderr.write(f"{failure}\n")
        sys.exit(1)


def collect(draw: Callable[[Request], None], data: dict[str, Any]) -> list[dict[str, Any]]:
    """Run draw for one request inside a warm worker, collecting warnings.

    Returns:
        The warnings the draw function reported.
    """
    global _warnings
    _warnings = []
    try:
        draw(parse_request(data))
        return _warnings
    finally:
        _warnings = None
