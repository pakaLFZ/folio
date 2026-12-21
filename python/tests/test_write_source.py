"""folio_hook.write_source: a secondary data file's sidecar names the raw data
it was reduced from, by absolute path and sha256.

Run: python python/tests/test_write_source.py (exit 1 on a failure).
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("MPLBACKEND", "Agg")

from folio_hook import write_source  # noqa: E402


def sidecar_problems(folder: Path) -> list[str]:
    raw = folder / "raw" / "plot.json"
    raw.parent.mkdir()
    raw.write_text('{"x": [1, 2, 3]}')
    secondary = folder / "deck" / "fig" / "plot.csv"
    secondary.parent.mkdir(parents=True)
    secondary.write_text("x\n1\n2\n3\n")
    record = write_source(secondary, script=__file__, inputs=[raw], command="python reduce.py")
    found = []
    sidecar = secondary.with_name("plot.csv.source.json")
    if json.loads(sidecar.read_text()) != record:
        found.append("sidecar differs from the returned record")
    if record["file"] != "plot.csv" or record["bytes"] != secondary.stat().st_size or record["secondary"] != 1:
        found.append(f"head {record['file']} {record['bytes']} {record['secondary']}")
    if record["sha256"] != hashlib.sha256(secondary.read_bytes()).hexdigest():
        found.append("sha256 is not the secondary file's")
    if record["source"]["inputs"] != [{"path": str(raw.resolve()), "sha256": hashlib.sha256(raw.read_bytes()).hexdigest()}]:
        found.append(f"inputs {record['source']['inputs']}")
    if record["source"]["command"] != "python reduce.py":
        found.append(f"command {record['source']['command']}")
    return found


def refuses_missing(folder: Path) -> list[str]:
    try:
        write_source(folder / "missing.csv", inputs=[])
    except FileNotFoundError:
        return []
    return ["a sidecar was written for a file that does not exist"]


def main() -> int:
    failed = 0
    with tempfile.TemporaryDirectory() as tmp:
        for name, check in [("sidecar", lambda: sidecar_problems(Path(tmp))), ("refuses missing", lambda: refuses_missing(Path(tmp)))]:
            found = check()
            failed += bool(found)
            print(f"{'FAIL' if found else 'PASS'}  {name}  {'; '.join(found)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
