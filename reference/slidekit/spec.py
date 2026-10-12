"""A slide spec: every decision on one slide, written once.

A spec is a TOML file, conventionally week-N/slides/<slide id>.toml:

    deck = "template_nus.pptx"          # the open presentation, by file name
    slide_id = 287                      # PowerPoint's SlideID: survives deleting and reordering slides
    cwd = "/home/.../53_ALF-experiment-batch-1"
    root = "plotting/plots"             # pulled folders keep their path below this remote folder

    [vars]                              # every label, legend and caption is written from these
    frame = 15
    a = "rigid rotation"

    [text]                              # named text box -> its text, with {vars}
    "label:a" = "(a) {a}"

    [[job]]                             # one plotting command; it fills `boxes` in the order it prints plot.json
    name = "profile"
    boxes = ["fig:profile"]
    clear_from = []                     # text boxes over these boxes: {clear} is how far they reach into them
    command = '''python plotting/scripts/profile_compare.py ... --labels {a:q} --size-pt {w} {h} --dpi {dpi}'''

    [layout]                            # optional: boxes placed from rows (slidekit.grid), letters in reading order
    bottom_margin = 15                  # pt above the slide's foot; region = [left, top, width, height] overrides
    between = 34                        # pt between rows (default 24), e.g. to match a stack's gap
    [[layout.row]]
    panels = ["a", "b", "c"]            # panel x = picture box fig:x under text box label:x
    weight = 0.47                       # share of the height left for pictures
    below = "caption"                   # optional text box under the row
    # overlay = ["c"] lays label:c over the top of fig:c (structure pictures)
    # [layout.sizes] c = [383.1, 383.1] fixes a lone panel's picture box; gap = 30 spaces a stack
    # a slot may be a stack: panels = [["a", "b"], "c"] puts a over b beside a tall c; stack = [0.47, 0.53]
    # [layout.fixed] "fig:legend" = [left, top, width, height] places a picture box outside the rows, unlettered
    # [layout.fixed] "note" = [...] places a note box (text.py: wrapped, paragraphs split by a blank line)
    [layout.titles]                     # panel -> title, written to label:x as "(letter) Title" (first letter capital)
    a = "{a}"

A template may use any [vars] entry, plus {w} and {h} (the job's box size in points; all its boxes must
share it), {clear} (points) and {dpi} (450, or 96 for a draft). `{name:q}` shell-quotes the value.
"""
import shlex
import string
import tomllib
from dataclasses import dataclass
from pathlib import Path

from slidekit.grid import Row, letters
from slidekit.text import NOTE

TOP_KEYS = {"deck", "slide_id", "cwd", "root", "vars", "text", "job", "layout"}
LAYOUT_KEYS = {"row", "titles", "region", "bottom_margin", "sizes", "overlay", "between", "fixed"}
ROW_KEYS = {"panels", "weight", "below", "stack", "gap", "across"}
JOB_KEYS = {"name", "boxes", "command", "clear_from"}
RESERVED = {"w", "h", "clear", "dpi"}


@dataclass(frozen=True)
class Job:
    """One plotting command and the named boxes its pictures fill, in the order it prints plot.json."""
    name: str
    boxes: tuple
    command: str
    clear_from: tuple = ()


@dataclass(frozen=True)
class Layout:
    """Rows of panels, their titles, and the region they fill (None: from the slide's title placeholders)."""
    rows: tuple
    titles: dict
    region: tuple = None
    bottom_margin: float = 15.0
    sizes: dict = None
    overlay: tuple = ()
    between: float = None
    fixed: dict = None

    def label_texts(self, values):
        """{label:x: "(letter) title"} for every titled panel, titles filled from ``values``."""
        lettered = letters(self.rows)
        return {f"label:{panel}": f"{lettered[panel]} {_capitalised(rendered(title, values))}"
                for panel, title in self.titles.items()}


def _capitalised(text):
    """``text`` with its first letter upper case: panel titles start with a capital ("(a) Rigid rotation")."""
    return text[:1].upper() + text[1:]


def _layout(path, raw):
    """The [layout] table checked and parsed, or None."""
    if raw is None:
        return None
    rows = raw.get("row", [])
    if set(raw) - LAYOUT_KEYS or not rows or any(set(row) - ROW_KEYS or "panels" not in row for row in rows):
        raise ValueError(f"{path}: [layout] takes {sorted(LAYOUT_KEYS)} and rows {sorted(ROW_KEYS)} (panels required)")
    titles = dict(raw.get("titles", {}))
    def slot(panel):
        return tuple(panel) if isinstance(panel, list) else panel

    def flat(panels):
        return [name for panel in panels for name in (panel if isinstance(panel, tuple) else (panel,))]

    parsed = tuple(Row(tuple(slot(panel) for panel in row["panels"]), float(row.get("weight", 1.0)),
                       any(name in titles for name in flat([slot(p) for p in row["panels"]])), row.get("below", ""),
                       tuple(float(w) for w in row.get("stack", ())),
                       float(row["gap"]) if "gap" in row else None,
                       float(row["across"]) if "across" in row else None) for row in rows)
    panels = [name for row in parsed for name in flat(row.panels)]
    if len(set(panels)) != len(panels) or set(titles) - set(panels):
        raise ValueError(f"{path}: [layout] panels must be unique and every title a panel: {panels}, {sorted(titles)}")
    region = tuple(raw["region"]) if "region" in raw else None
    sizes = {panel: tuple(float(v) for v in size) for panel, size in raw.get("sizes", {}).items()}
    if set(sizes) - set(panels):
        raise ValueError(f"{path}: [layout.sizes] names panels that are not in the layout: {sorted(set(sizes) - set(panels))}")
    overlay = tuple(raw.get("overlay", ()))
    if set(overlay) - set(panels):
        raise ValueError(f"{path}: [layout] overlay names panels that are not in the layout: {sorted(set(overlay) - set(panels))}")
    fixed = {name: tuple(float(v) for v in box) for name, box in raw.get("fixed", {}).items()}
    # "caption" too: a page that centres a short row pins its caption on the standard caption line (2026-10-11)
    if any(not (name.startswith("fig:") or name.startswith(NOTE) or name == "caption") or name[len("fig:"):] in panels
           or len(box) != 4 for name, box in fixed.items()):
        raise ValueError(f"{path}: [layout.fixed] maps fig:<name> (not a panel), note<name> or caption to [left, top, width,"
                         f" height]: {fixed}")
    return Layout(parsed, titles, region, float(raw.get("bottom_margin", 15.0)), sizes, overlay,
                  float(raw["between"]) if "between" in raw else None, fixed)


@dataclass(frozen=True)
class Spec:
    path: Path
    deck: str
    slide_id: int
    cwd: str
    root: str
    vars: dict
    text: dict
    jobs: tuple
    layout: Layout = None

    @property
    def week(self):
        """The week folder: the spec sits in week-N/slides/."""
        return self.path.resolve().parent.parent


class _Quoting(string.Formatter):
    def format_field(self, value, format_spec):
        return shlex.quote(str(value)) if format_spec == "q" else super().format_field(value, format_spec)


def rendered(template, values):
    """``template`` with {name} and {name:q} filled from ``values``; an unknown name raises KeyError naming it."""
    return _Quoting().format(template, **values)


def load(path):
    """The spec at ``path``, checked: unknown keys, missing fields and reserved variable names are refused."""
    path = Path(path)
    return parse(path, tomllib.loads(path.read_text(encoding="utf-8")))


def read(path):
    """The raw table of the TOML file at ``path`` (an instance of a kind, or an ordinary spec)."""
    return tomllib.loads(Path(path).read_text(encoding="utf-8"))


def parse(path, raw):
    """A checked Spec from ``raw`` (a spec's table: read from ``path``, or expanded from a kind's instance)."""
    path = Path(path)
    unknown = set(raw) - TOP_KEYS - {"template"}  # the page template's name: slide_build records it, others ignore it
    missing = {"deck", "slide_id", "cwd", "job"} - set(raw)
    if unknown or missing:
        raise ValueError(f"{path}: unknown keys {sorted(unknown)}, missing keys {sorted(missing)}")
    clash = RESERVED & set(raw.get("vars", {}))
    if clash:
        raise ValueError(f"{path}: [vars] may not define {sorted(clash)}, which the build fills itself")
    jobs = []
    for entry in raw["job"]:
        if set(entry) - JOB_KEYS or not {"name", "boxes", "command"} <= set(entry):
            raise ValueError(f"{path}: a [[job]] takes {sorted(JOB_KEYS)} (name, boxes, command required): {entry}")
        command = " ".join(line.strip() for line in entry["command"].strip().splitlines())  # one shell line
        jobs.append(Job(entry["name"], tuple(entry["boxes"]), command, tuple(entry.get("clear_from", ()))))
    if len({job.name for job in jobs}) != len(jobs):
        raise ValueError(f"{path}: job names must be unique")
    layout = _layout(path, raw.get("layout"))
    if layout:
        owned = {f"label:{panel}" for panel in layout.titles} & set(raw.get("text", {}))
        boxes = {f"fig:{panel}" for panel in letters(layout.rows)} | set(layout.fixed)
        unplaced = [name for job in jobs for name in job.boxes if name not in boxes]
        if owned or unplaced:
            raise ValueError(f"{path}: [text] may not set titled labels {sorted(owned)}; job boxes not in [layout]: {unplaced}")
    return Spec(path, raw["deck"], int(raw["slide_id"]), raw["cwd"], raw.get("root", "plotting/plots"),
                dict(raw.get("vars", {})), dict(raw.get("text", {})), tuple(jobs), layout)
