"""Kind `note-figure`: a note and a figure side by side, or the figure alone: the abstract, the description page of an
experiment and its data page (user 2026-10-09: "what are the experiments done, e.g. left panel shows description ...,
right section shows example (trail or in sequence plot), and then followed by all the data collected with trend line").

    kind = "note-figure"
    deck = "week-7_co2-movement-2.pptx"
    slide_id = 735
    notebook = "story-5"
    arrangement = "figure-left"            # note-left | abstract | figure-left | plot-note-left | figure-only
    look = "framework"
    [text]
    title = "SINGLE CO₂ HOP"
    subtitle = "..."
    note = "..."                           # wrapped, paragraphs split by a blank line (not on figure-only)
    caption = "..."                        # optional, under the figure
    [plot]                                 # the figure as one plot (fig:a) ...
    script = "story5_plots.py"
    args = "rotation"
    cell = 21                              # the notebook cell the plot answers
    title = "energy against the CO₂ axis angle"
    [extra]                                # optional, figure-left: a second plot under the note (a fit table)
    script = "story5_plots.py"
    args = "fits"
    cell = 27
    [[picture]]                            # ... or one to three structure pictures (kinds/pictures.py), titles above

note-left and abstract put the note at the left and the figure at the right; figure-left the plot at the left and the
note at the right. Boxes, cell sizes and the 23.5 pt clear band come from standards.PROFILES[profile].
plot-note-left reuses the existing trend plot height and note-under-plot box,
leaving the right half for a native table and pinning the existing caption line.
"""
from slidekit.kinds import pictures as pics
from slidekit.kinds import standards as std

PANELS = "abc"
PLOT_SCHEMA = {"type": "object", "additionalProperties": False, "required": ["script", "args"],
               "properties": {"script": {"type": "string", "pattern": r"\.py$"}, "args": {"type": "string"},
                              "cell": {"type": "integer"}, "title": {"type": "string"}}}
SCHEMA = {
    "type": "object",
    "required": ["kind", "deck", "slide_id", "notebook", "arrangement", "text"],
    "additionalProperties": False,
    "properties": {
        "kind": {"const": "note-figure"}, "deck": {"type": "string"}, "slide_id": {"type": "integer"},
        "cwd": {"type": "string"}, "notebook": {"type": "string"}, "cell": {"type": "integer"},
        "arrangement": {"enum": ["note-left", "abstract", "figure-left", "plot-note-left", "figure-only"]},
        "look": {"enum": sorted(std.STYLE)}, "profile": {"enum": sorted(std.PROFILES)}, "camera": pics.CAMERA_SCHEMA,
        "text": {"type": "object", "additionalProperties": {"type": "string"}},
        "plot": {**PLOT_SCHEMA, "required": ["script", "args", "title"]}, "extra": PLOT_SCHEMA,
        "picture": {"type": "array", "minItems": 1, "maxItems": len(PANELS), "items": pics.PICTURE_SCHEMA},
    },
    "oneOf": [{"required": ["plot"], "not": {"required": ["picture"]}},
              {"required": ["picture"], "not": {"required": ["plot"]}}],
}
DEFAULTS = {"cwd": std.CWD, "look": "framework", "profile": "standard"}


def probe_request(instance):
    """No Fornax facts are needed."""
    return None


def expand(instance, bands=None):
    """The ordinary spec table of ``instance`` (validated, defaults filled by slidekit.catalog)."""
    values = std.PROFILES[instance["profile"]]
    pictures = instance.get("picture", [])
    panels = list(PANELS[:len(pictures)]) or ["a"]
    cell_box = values["cell_box_three_across" if len(pictures) >= 3 else "cell_box_alone"]
    if instance.get("plot"):
        jobs = [_plot_job(instance, instance["plot"], "plot", "fig:a")]
        titles = {"a": instance["plot"]["title"]}
    else:
        jobs = [pics.picture_job(instance, p, pic, cell_box, clear_top=values["clear_top_fixed"])
                for p, pic in zip(panels, pictures)]
        titles = {p: pic["title"] for p, pic in zip(panels, pictures)}
    if instance.get("extra"):
        jobs.append(_plot_job(instance, instance["extra"], "extra", "fig:extra"))
    return {"deck": instance["deck"], "slide_id": instance["slide_id"], "cwd": instance["cwd"], "root": std.ROOT,
            "vars": {"cavities": std.CAVITIES}, "text": dict(instance["text"]),
            "layout": _layout(instance, panels, titles, values), "job": jobs}


def _plot_job(instance, plot, name, box):
    cell = plot.get("cell", instance.get("cell"))
    answers = f" --cell {cell}" if cell is not None else ""
    command = (f"python plotting/scripts/{plot['script']} {plot['args']} --notebook {instance['notebook']}{answers} "
               f"--subject {pics.subject(instance, name)} --tag slide-{instance['slide_id']} --size-pt {{w}} {{h}} "
               "--dpi {dpi}")
    return {"name": name, "boxes": [box], "command": command}


def _layout(instance, panels, titles, values):
    """The figure region and the note box of the arrangement; the caption, when the text has one, under the figure."""
    arrangement, extra = instance["arrangement"], instance.get("extra")
    if arrangement == "plot-note-left":
        from slidekit.grid import Spacing
        if not instance.get("plot") or extra:
            raise ValueError("plot-note-left requires one plot and no extra plot")
        left,top,width,_=values["figure_left"]
        fixed={"note":values["trend_note"]}
        if "caption" in instance["text"]:
            fixed["caption"]=values["caption_line"]
        return {"region":[left,top,width,values["trend_plot_over_note"]+Spacing().label],
                "fixed":fixed,"row":[{"panels":panels}],"titles":titles}
    region, fixed, row = {
        "note-left": (values["note_left_figures"], {"note": values["note_left"]}, {}),
        "abstract": (values["abstract_figure"], {"note": values["abstract_note"]}, {}),
        "figure-left": (values["figure_left"],
                        {"note": values["note_right_over_extra" if extra else "note_right"],
                         **({"fig:extra": values["extra_right"]} if extra else {})}, {}),
        "figure-only": (values["figure_only"], {}, {}),
    }[arrangement]
    row = {"panels": panels, **({"below": "caption"} if "caption" in instance["text"] else {})}
    if "caption" in instance["text"]:
        fixed["caption"]=values["caption_line"]
    layout = {"region": region, "fixed": fixed, "row": [row], "titles": titles}
    if arrangement in ("figure-left", "figure-only"):
        layout["between"] = values["figure_between"]
    if arrangement == "figure-left":
        layout["sizes"] = {"a": [values["profile_width"]]}
    return layout
