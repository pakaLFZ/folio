"""Record where a deck's secondary data came from (spec/slides/secondary-data.md).

A deck keeps only the small reduced data a figure is drawn from; the raw data
stays outside ``decks/`` on the host. The script that reduces it writes the
secondary file and then records the raw path beside it:

    from folio_hook import write_source
    series.to_csv("decks/talk/fig/camera/plot.csv")
    write_source("decks/talk/fig/camera/plot.csv", script=__file__,
                 inputs=["/data/runs/cavities-light/camera/plot.json"])

This writes ``plot.csv.source.json``: the secondary file's name, sha256 and
size, and a ``source`` block of the shape a table file and a traced figure
carry (the script, the command line, each raw input's absolute path and
sha256, the time), so the data can be made again on the host.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Optional, Sequence

from .figures import PathLike, _source
from .tables import sha256_of


def write_source(
    path: PathLike,
    script: Optional[PathLike] = None,
    inputs: Sequence[PathLike] = (),
    command: Optional[str] = None,
) -> dict[str, Any]:
    """Write ``<path>.source.json`` beside a secondary data file, atomically.

    Args:
        path: the secondary data file inside the deck (already written).
        script: the script that reduced the raw data (``__file__``); the running script by default.
        inputs: the raw data files, outside the deck; each is recorded by absolute path with its sha256.
        command: the command line; ``folio py <script> <args>`` as the script was called by default.

    Returns:
        The JSON object written.
    """
    target = Path(path)
    if not target.is_file():
        raise FileNotFoundError(f"{target} does not exist; write the secondary data first, then record its source")
    record = {
        "secondary": 1, "file": target.name, "sha256": sha256_of(target), "bytes": target.stat().st_size,
        "source": _source(script, inputs, command),
    }
    sidecar = target.with_name(f"{target.name}.source.json")
    tmp = sidecar.with_name(f".{sidecar.name}.tmp")
    tmp.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, sidecar)
    return record
