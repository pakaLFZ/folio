"""Kind `profile-pictures`: an energy profile on top, structure pictures in a row below, the cavity key beside them.

The general page of the week-7 decks (spec/workflow/catalog.md); it replaces the co2-bands, co2-bands-four,
co2-process and co2-ends templates, and the Glazer and local-band pages, by content alone. An instance:

    kind = "profile-pictures"
    deck = "week-7_cavity-swaping-with-co2.pptx"
    slide_id = 329
    notebook = "cavity-swap-story-2"
    cell = 25
    look = "cavities"                         # or "framework" (no cavity markers, no key)
    [text]
    "Title 1" = "CO₂ IN LARGE CAVITIES (ONE STEP)"
    "Subtitle 3" = "One or two CO₂, each LC at start, SC at end"
    caption = "Start of each swap, viewed down z. LC: large cavity; SC: small cavity."
    [energy]                                  # omit for a page of pictures only
    runs = ["F10-.../A1", "F10-.../A1_A2"]    # under run/, each drawn from its ci-neb band
    labels = ["One CO₂, LC at start, SC at end", "Two CO₂, LC at start, SC at end"]
    mark_images = "24+30+36"                  # optional: images marked on the profile
    # zero = "start"                          # energy zero: "ends" (mean of first and last image, default) or "start"
    [[picture]]
    frame = "run/F10-.../A1/ci-neb/band.extxyz@0"
    title = "One CO₂, LC at start, SC at end"
    view = "z"                                # z, y or x
    marks = ["formates", "co2:108"]           # standards.marks tokens; none: nothing outlined
    # guest_context = false                   # default: on for a picture with no marks
    [side]                                    # optional: a second plot beside the profile, as (b)
    script = "tilt_angle.py"
    args = "RUN --labels 'two steps' --legend-rows 1 --mark-image 27+30+33"
    title = "tilt angle of the reversing layers"
    grid = true                               # optional: the four-piece grid (needs [energy], [side], three pictures)
    [legend]                                  # optional arrow legend beside the profile (bottom right with a side plot)
    frame = "run/.../band.extxyz@36"
    marks = ["formates"]

Four pictures under a profile put the first beside it and the key in the subtitle line; no [energy] puts every picture
in one row at the alone cell size. ``grid = true`` lays a page with a profile, a side plot and three pictures on the
turn-page four-piece grid (week-7-ALF-ppts-new 03, user 2026-10-12): the side plot (a) over the profile (b) in the
433.3 pt column at the left, pictures c and d beside (a), e beside (b), each title in a box above its figure. Every value that is not content comes from standards.PROFILES[instance profile].
"""
import json

from slidekit.kinds import pictures as pics
from slidekit.kinds import standards as std

#: Panel letters in reading order: a page with a profile starts its pictures at b (and at c after a side plot); a
#: page of pictures only starts at a, so a title's {s_a} reads the picture in fig:a.
PANELS = "abcdefg"
SCHEMA = {
    "type": "object",
    "required": ["kind", "deck", "slide_id", "notebook", "cell", "text", "picture"],
    "additionalProperties": False,
    "properties": {
        "kind": {"const": "profile-pictures"}, "deck": {"type": "string"}, "slide_id": {"type": "integer"},
        "cwd": {"type": "string"}, "notebook": {"type": "string"}, "cell": {"type": "integer"},
        "look": {"enum": sorted(std.STYLE)}, "profile": {"enum": sorted(std.PROFILES)},
        "camera": pics.CAMERA_SCHEMA, "grid": {"type": "boolean"},
        "text": {"type": "object", "additionalProperties": {"type": "string"}},
        "energy": {"type": "object", "additionalProperties": False, "required": ["runs", "labels"],
                   "properties": {"runs": {"type": "array", "items": {"type": "string"}, "minItems": 1},
                                  "labels": {"type": "array", "items": {"type": "string"}, "minItems": 1},
                                  "mark_images": {"type": "string"}, "title": {"type": "string"},
                                  "legend_rows": {"type": "integer", "minimum": 1},
                                  "zero": {"enum": ["ends", "start"]}, "cell": {"type": "integer"},
                                  "vasp_points": {"type": "boolean"}}},
        "picture": {"type": "array", "minItems": 1, "maxItems": len(PANELS) - 1, "items": pics.PICTURE_SCHEMA},
        "legend": pics.LEGEND_SCHEMA,
        "side": {"type": "object", "additionalProperties": False, "required": ["script", "args", "title"],
                 "properties": {"script": {"type": "string", "pattern": r"\.py$"}, "args": {"type": "string"},
                                "title": {"type": "string"}}},
    },
}
DEFAULTS = {"cwd": std.CWD, "look": "cavities", "profile": "standard"}


def probe_request(instance):
    """No Fornax facts are needed: every frame is named in the instance."""
    return None


def expand(instance, bands=None):
    """The ordinary spec table of ``instance`` (validated, defaults filled by slidekit.catalog)."""
    pictures, side = instance["picture"], instance.get("side")
    energy = instance.get("energy")
    first = (1 if energy else 0) + (1 if side else 0)
    panels = list(PANELS[first:first + len(pictures)])
    values = std.PROFILES[instance["profile"]]
    two_rows = (energy and len(pictures) == 4 and not side) or (not energy and len(pictures) > 4)
    cell_box = values["cell_box_two_rows" if two_rows else "cell_box_under_profile" if energy else "cell_box_alone"]
    jobs = ([_profile_job(instance, energy)] if energy else []) + ([_side_job(instance, side)] if side else [])
    supercell_box = values["cell_box_under_profile_supercell"] if energy and not two_rows else None
    axes = values["pictures_row_axes"] if _short_row(instance, pictures) else None
    jobs += [pics.picture_job(instance, panel, picture, cell_box, supercell_box=supercell_box, axes=axes)
             for panel, picture in zip(panels, pictures)]
    if instance.get("legend"):
        jobs.append(pics.legend_job(instance, cell_box))
    if instance["look"] == "cavities":
        jobs.append(pics.key_job(instance, pictures[0], cell_box))
    titles = {**({"a": energy.get("title", "energy profile")} if energy else {}),
              **({PANELS[1]: side["title"]} if side else {}),
              **{p: pic["title"] for p, pic in zip(panels, pictures)}}
    if instance.get("grid"):
        return _four_piece(instance, jobs, panels, titles, values)
    return {"deck": instance["deck"], "slide_id": instance["slide_id"], "cwd": instance["cwd"], "root": std.ROOT,
            "vars": {"cavities": std.CAVITIES}, "text": dict(instance["text"]),
            "layout": _layout(instance, panels, titles, values), "job": jobs}


def _four_piece(instance, jobs, panels, titles, values):
    """The spec of a page on the turn-page four-piece grid: side plot in fig:a, profile in fig:b, pictures c d | e.

    The grid is turn_page._grid with the titles in boxes above the figures (no overlay), so the pictures keep their
    128 pt cell. ``jobs`` is the ordinary job list; the profile and side plot swap their boxes."""
    if not (instance.get("energy") and instance.get("side") and len(panels) == 3):
        raise ValueError("profile-pictures: grid needs [energy], [side] and three pictures")
    from slidekit.kinds import turn_page
    layout = turn_page._grid({"pictures": [0, "top", "last"]}, {
        "a": instance["side"]["title"], "b": instance["energy"].get("title", "energy profile"),
        **{p: pic["title"] for p, pic in zip(panels, instance["picture"])}})
    layout["overlay"] = []
    # the region ends at 532 pt, so the caption row stands on the caption line and stops short of the legend
    layout["region"] = values["trend_region"]
    layout["fixed"] = {"fig:legend": values["legend_bottom_right"]} if instance.get("legend") else {}
    boxes = {"profile": "fig:b", "side": "fig:a"}
    jobs = [{**job, "boxes": [boxes[job["name"]]]} if job["name"] in boxes else job for job in jobs]
    return {"deck": instance["deck"], "slide_id": instance["slide_id"], "cwd": instance["cwd"], "root": std.ROOT,
            "vars": {"cavities": std.CAVITIES}, "text": dict(instance["text"]), "layout": layout, "job": jobs}


def _profile_job(instance, energy):
    runs = " ".join(energy["runs"])
    labels = " ".join("'" + label.replace("CO₂", "CO$_2$") + "'" for label in energy["labels"])
    rows = energy.get("legend_rows", len(energy["runs"]))
    marked = f" --mark-image {energy['mark_images']}" if energy.get("mark_images") else ""
    # zero at the mean of the first and last image (the CO2 pages: user 2026-10-08), or at image 0 (the script's own)
    zero = " --zero ends" if energy.get("zero", "ends") == "ends" else ""
    marked += " --vasp-points" if energy.get("vasp_points") else ""
    # several bands: each band's VASP points in its own shade (user 2026-10-11: "one darker one lighter")
    marked += " --vasp-shades" if energy.get("vasp_points") and len(energy["runs"]) > 1 else ""
    command = (f"python plotting/scripts/profile_compare.py {runs} --labels {labels} --notebook {instance['notebook']} "
               f"--cell {energy.get('cell', instance['cell'])} --subject {pics.subject(instance, 'profile')} "
               f"--tag slide-{instance['slide_id']} "
               f"--size-pt {{w}} {{h}} --legend-rows {rows}{marked}{zero} --dpi {{dpi}}")
    return {"name": "profile", "boxes": ["fig:a"], "command": command}


def _short_row(instance, pictures):
    """True for a page of one row of pictures and no profile: its row is short and centred (_layout)."""
    return not instance.get("energy") and len(pictures) <= 4


def _below(instance):
    """The caption under the last row, when the text has one."""
    return {"below": "caption"} if "caption" in instance["text"] else {}


def _side_job(instance, side):
    """The second plot beside the profile (fig:b), its content arguments from the instance."""
    command = (f"python plotting/scripts/{side['script']} {side['args']} --notebook {instance['notebook']} "
               f"--cell {instance['cell']} --subject {pics.subject(instance, 'side')} --tag slide-{instance['slide_id']} "
               "--size-pt {w} {h} --dpi {dpi}")
    return {"name": "side", "boxes": [f"fig:{PANELS[1]}"], "command": command}


def _layout(instance, panels, titles, values):
    """Rows: profile (and a side plot) over the pictures; with four and no side plot, the first picture beside the
    profile; without a profile, one row."""
    side = instance.get("side")
    energy, beside = instance.get("energy"), instance.get("energy") and len(panels) == 4 and not side
    fixed = {}
    if instance["look"] == "cavities":
        fixed["fig:k"] = values["key_in_subtitle" if beside or not energy else "key_beside_profile"]
    if instance.get("legend"):
        fixed["fig:legend"] = values["legend_bottom_right" if side else "legend_beside_profile" if energy
                                     else "legend_in_subtitle"]
    layout = {"region": values["region"], "between": values["between"], "fixed": fixed, "titles": titles}
    if energy:
        layout["sizes"] = {"a": [values["profile_width"]]}
    if beside:
        layout["row"] = [{"panels": ["a", panels[0]], "weight": 0.5},
                         {"panels": panels[1:], "weight": 0.5, "below": "caption"}]
    elif energy:
        layout["row"] = [{"panels": ["a"] + ([PANELS[1]] if side else []), "weight": values["profile_weight"]},
                         {"panels": panels, "weight": round(1 - values["profile_weight"], 2), "below": "caption"}]
    elif len(panels) > 4:   # no profile, five or six pictures: two rows
        half = (len(panels) + 1) // 2
        layout["row"] = [{"panels": panels[:half], "weight": 0.5},
                         {"panels": panels[half:], "weight": 0.5, **_below(instance)}]
    else:   # one short row, centred between the subtitle and the caption line, the caption pinned on that line
        left, top, width, _ = values["region"]
        room = values["caption_line"][1] - values["between"] - top
        height = values["pictures_row_height"]
        layout["region"] = [left, top + (room - height) / 2, width, height]
        layout["row"] = [{"panels": panels, "weight": 1.0}]
        if "caption" in instance["text"]:
            fixed["caption"] = values["caption_line"]
    return json.loads(json.dumps(layout))
