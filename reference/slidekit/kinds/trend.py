"""Kind `trend`: the slide-306 page, one plot at the left and four structure pictures in a 2 x 2 block at the right.

The standard trend page (user 2026-10-09: "that one is classic and the style should be treated as default template";
week-6 slide 306, spec/figures/barrier-vs-count.md). It replaces co2-trend, co2_trend_specs and story-2's trend and
local pages. An instance:

    kind = "trend"
    deck = "week-7_cavity-swaping-with-co2.pptx"
    slide_id = 415
    notebook = "cavity-swap-story-2"
    cell = 41
    [text]
    title = "CO₂ IN LARGE AND SMALL CAVITIES (TWO STEPS)"
    subtitle = "Barrier against the number of CO₂"
    caption = "Highest-energy image of each band, viewed down z. Outlined: what moves there."
    # note = "..."                  optional: a note under a shorter plot
    [plot]
    script = "barrier_fit.py"       # a script of exp53 plotting/scripts
    args = "RUN1 RUN2 RUN3 RUN4 --counts 1 2 4 6 --xlabel 'number of CO$_2$ in the cell'"   # its content arguments
    title = "barrier against the number of CO₂ in the cell"
    [[picture]]                     # four, in the order b c (left column) d e (right column); see kinds/pictures.py
    frame = "run/RUN1/ci-neb/band.extxyz@top"
    title = "one CO₂"

The plot's size, name, notebook cell, tag and dpi are added here; ``args`` may not carry them. Panel titles sit over the
top of their pictures. Every other value comes from standards.PROFILES[instance profile].
"""
from slidekit.kinds import pictures as pics
from slidekit.kinds import standards as std

PANELS = ["b", "c", "d", "e"]
#: Options the kind writes itself; an instance's plot args may not carry them.
OWN_OPTIONS = ("--size-pt", "--dpi", "--tag", "--subject", "--notebook", "--cell")
SCHEMA = {
    "type": "object",
    "required": ["kind", "deck", "slide_id", "notebook", "cell", "text", "plot", "picture"],
    "additionalProperties": False,
    "properties": {
        "kind": {"const": "trend"}, "deck": {"type": "string"}, "slide_id": {"type": "integer"},
        "cwd": {"type": "string"}, "notebook": {"type": "string"}, "cell": {"type": "integer"},
        "look": {"enum": sorted(std.STYLE)}, "profile": {"enum": sorted(std.PROFILES)}, "camera": pics.CAMERA_SCHEMA,
        "text": {"type": "object", "required": ["caption"], "additionalProperties": {"type": "string"}},
        "plot": {"type": "object", "additionalProperties": False, "required": ["script", "args", "title"],
                 "properties": {"script": {"type": "string", "pattern": r"\.py$"}, "args": {"type": "string"},
                                "title": {"type": "string"}}},
        "picture": {"type": "array", "minItems": 4, "maxItems": 4, "items": pics.PICTURE_SCHEMA},
    },
}
DEFAULTS = {"cwd": std.CWD, "look": "cavities", "profile": "standard"}


def probe_request(instance):
    """No Fornax facts are needed: every frame is named in the instance."""
    return None


def expand(instance, bands=None):
    """The ordinary spec table of ``instance`` (validated, defaults filled by slidekit.catalog)."""
    values = std.PROFILES[instance["profile"]]
    cell_box = values["cell_box_trend"]
    jobs = [_plot_job(instance)]
    jobs += [pics.picture_job(instance, panel, picture, cell_box, overlaid=True,
                              supercell_box=values["cell_box_trend_supercell"])
             for panel, picture in zip(PANELS, instance["picture"])]
    if instance["look"] == "cavities":
        jobs.append(pics.key_job(instance, instance["picture"][0], cell_box))
    return {"deck": instance["deck"], "slide_id": instance["slide_id"], "cwd": instance["cwd"], "root": std.ROOT,
            "vars": {"cavities": std.CAVITIES}, "text": dict(instance["text"]),
            "layout": _layout(instance, values), "job": jobs}


def _plot_job(instance):
    plot = instance["plot"]
    own = [option for option in OWN_OPTIONS if option in plot["args"].split()]
    if own:
        raise ValueError(f"trend {instance['slide_id']}: plot args carry {own}, which the kind writes itself")
    command = (f"python plotting/scripts/{plot['script']} {plot['args']} --notebook {instance['notebook']} "
               f"--cell {instance['cell']} --subject {pics.subject(instance, 'plot')} --tag slide-{instance['slide_id']} "
               "--size-pt {w} {h} --dpi {dpi}")
    return {"name": "plot", "boxes": ["fig:a"], "command": command}


def _layout(instance, values):
    """The plot as the left slot (shorter, over a note, when the text has one), two stacks of two pictures at the right."""
    note = "note" in instance["text"]
    fixed = {"fig:k": values["key_in_subtitle"]} if instance["look"] == "cavities" else {}
    sizes = {"a": [values["profile_width"]] + ([values["trend_plot_over_note"]] if note else [])}
    if note:
        fixed["note"] = values["trend_note"]
    titles = {"a": instance["plot"]["title"], **{p: pic["title"] for p, pic in zip(PANELS, instance["picture"])}}
    return {"region": values["trend_region"], "overlay": list(PANELS), "between": values["trend_gap"],
            "sizes": sizes, "fixed": fixed, "titles": titles,
            "row": [{"panels": ["a", PANELS[:2], PANELS[2:]], "stack": [0.5, 0.5], "gap": values["trend_gap"],
                     "across": values["trend_across"], "below": "caption"}]}
