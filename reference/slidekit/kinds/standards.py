"""Every standard value of a built slide, written once: the kinds read them from here and nowhere else.

A value here is the house standard (spec/workflow/catalog.md; user 2026-10-09: "I am pretty not happy about this
multiple standards ... otherwise standardize them"). A page that cannot meet one names a profile from PROFILES in its
instance (``profile = "compat-<name>"``, the reason in a comment above it); there are no unnamed overrides.

    look(name, notebook, cell, ...)    the structure_views options of a picture style ("cavities" or "framework")
    CAVITIES                           the cavity detection and labelling options
    VIEW[axis]                         camera angles for a view down z, y or x
    marks(tokens)                      outline and arrow options from mark tokens:
                                         "formates"            the eight front formates outlined while they rotate,
                                                               black arrows on C
                                         "formates-outline"    the same without arrows (trend pages)
                                         "formates-always"     outlined and arrowed at every frame (frame-by-frame
                                                               pages: the legend and the end frames need the marks)
                                         "co2:N"               the CO2 holding atom N outlined; N its C: it travels,
                                                               one arrow ahead of it; N an O: its axis rotates, a house
                                                               arrow on that O
                                         "co2-outline:N"       the CO2 outlined, no arrow
                                         "formate:C"           the formate with carbon C outlined, no arrow, at any
                                                               frame (a lone relaxed structure: half-rotation pages)
                                         "formate-arrow:C,C"   those formates outlined and arrowed at every frame,
                                                               each with the arrow of its rotation over the band
                                                               (the formates measured to rotate, when they are not
                                                               the eight front ones; week-7-ALF-ppts-new 03 and 04,
                                                               user 2026-10-11: "箭头画在真正在转的 formate 上")
    KEY_OPTIONS, ARROW_LEGEND          the cavity key and the arrow legend pictures
    PROFILES[name]                     box and size values of one profile: "standard", or a named compatibility profile

Where each value comes from: the user rules quoted beside it, else the value most live pages used on 2026-10-09
(counted over .script/out/catalog-golden/2026-10-09).
"""
CWD = "/home/li.fuzhi/Research/experiments/53_ALF-experiment-batch-1"
ROOT = "plotting/plots"
#: The camera record of the cavity-swap decks: straight down z (doc/06 E2; user 2026-10-08: "not pointing perfectly
#: into z").
CAMERA_RECORD = "plotting/frames/cavity-swap-v3-rigid-ci-neb-z-frame60.txt"
#: Camera angles down each axis; "-x" looks down x from the other side (a Glazer layer seen from its own side).
VIEW = {"z": "0 0 0", "y": "-90 0 0", "x": "0 90 0", "-x": "0 -90 0"}
#: The camera record a style uses unless a picture names its own: the cavity-swap record for cavity pictures, none
#: (the script's own framing) for framework pictures, as the Glazer pages were drawn.
DEFAULT_RECORD = {"cavities": CAMERA_RECORD, "framework": None}
#: Axes in the bottom-left corner at 0.14 of the picture (152 of 182 live pictures, 2026-10-09).
AXES = "--axes-size 0.14 --axes-inset 0.04"
#: A cavity holding a guest carries no LC/SC text (user 2026-10-11: "if there are guest in the cavity, then dont
#: display cavity label").
CAVITIES = ("--min-cavity-radius 1.5 --cavity-size-classes 2.145 2.145 --cavity-size-range 1.94 2.35 "
            "--cavity-text L=LC S=SC --cavity-text-periodic --cavity-text-empty-only")
#: A supercell picture (a region of several cells) colours its cavities by free radius without the LC/SC text, which
#: crowds a picture of many cavities (trial slides 906, 909, 2026-10-09), and fills its box (--cell-box-pt fit).
CAVITIES_SUPERCELL = "--min-cavity-radius 1.5 --cavity-size-range 1.94 2.35"
CELL_BOX_SUPERCELL = "fit"
#: Cavity markers at 0.3 so a guest inside one is not tinted (user 2026-10-08).
STYLE = {"cavities": "--style cavities --detect-guests --cavity-opacity 0.3",
         "framework": "--style framework"}
BLACK = "'#000000'"

PROFILES = {
    "standard": {
        #: Cell size in a picture: 171 where the box allows, 128 under a profile row (user 2026-10-09, week-6 template
        #: convention).
        "cell_box_alone": 171, "cell_box_under_profile": 128,
        #: Two rows of pictures (four pictures, the first beside the profile) leave a 179 pt box: 128 does not fit
        #: (126.6 is the largest, measured 2026-10-09 on trial slide 903), so the two-row page keeps the 124 it was built at.
        "cell_box_two_rows": 124,
        #: The page area under the title, the gap between rows, the profile's width (user 2026-10-08: "I prefer the
        #: original page 11 and 6 plot legend style").
        "region": [25.7, 84.0, 908.7, 448.0], "between": 12.0, "profile_width": 433.3,
        #: The cavity key beside the profile, or at the end of the subtitle line when a picture sits beside it.
        "key_beside_profile": [477.0, 150.0, 130.0, 40.0], "key_in_subtitle": [810.0, 44.0, 124.4, 38.0],
        "legend_beside_profile": [477.0, 215.0, 457.4, 24.0],
        #: The arrow legend at the bottom right, under the pictures, when a second plot sits beside the profile.
        "legend_bottom_right": [700.0, 506.0, 234.4, 24.0],
        #: The arrow legend in the subtitle line, left of the key, on a page of pictures only (slides 324, 326): the
        #: three-glyph legend is 316 pt wide; it starts after a short subtitle and ends where the key starts.
        "legend_in_subtitle": [494.0, 52.0, 316.0, 24.0],
        "profile_weight": 0.47,
        #: One row of pictures and no profile: the row is only this tall, so each title sits just above its cell instead
        #: of over a box the height of the page (user 2026-10-11: "put the figure title closer to the unit cell").
        "pictures_row_height": 262.0,
        #: That row draws its axis display at this fraction of the picture height (0.14 on the rows under a profile,
        #: whose boxes are shorter), so the axes stay the size they are elsewhere and clear of a full-width cell.
        "pictures_row_axes": 0.08,
        #: The caption line: every kind's region ends at 532 pt, so a caption below the last row stands at 508 to 532 pt
        #: on every slide (user 2026-10-11: "this is so that the line at the bottom stays at consitent position across
        #: slides"); a page that centres a short row pins its caption here.
        "caption_line": [25.7, 508.0, 908.7, 24.0],
        #: The slide-306 trend page (user 2026-10-09: "that one is classic and the style should be treated as default
        #: template"): plot 433.3 pt at the left, two stacks of two pictures at the right, 24 pt gaps, 18 pt across.
        #: Cell 100: at 110 the one-CO2 picture's axis display meets the structure (slide 507, 2026-10-09).
        "trend_region": [25.7, 93.6, 908.7, 438.4], "trend_gap": 24.0, "trend_across": 18.0, "cell_box_trend": 100,
        #: A supercell picture under an overlaid title: --cell-box-pt fit measures 0.1 pt more than fits with the clear
        #: band (structure_views, 2026-10-09: "fit: 126.5 pt" then "the largest that fits is 126.4 pt"), so a fixed 120.
        "cell_box_trend_supercell": 120,
        #: The same defect under a profile row (three pictures, 290.9 x 189.7 pt boxes): fit gave 157.0 against
        #: 156.8 that fits (week-7-ALF-ppts-new 05_cavity-swap 712-714, 2026-10-11), so a fixed 150.
        "cell_box_under_profile_supercell": 150,
        #: A trend page with a note: the plot 200 pt high and the note under it (slide 335).
        "trend_plot_over_note": 200.0, "trend_note": [25.7, 330.0, 433.3, 150.0],
        #: note-figure pages (the experiment pages of week-7 co2-movement-2, user 2026-10-09: "what are the experiments
        #: done, e.g. left panel shows description ..., right section shows example ..., and then followed by all the
        #: data collected with trend line"): a description page has the note at the left and the pictures at the right,
        #: a data page the plot at the left and the note at the right; the abstract halves the page.
        "note_left": [25.7, 109.8, 330.0, 383.2], "note_left_figures": [380.0, 109.8, 554.4, 422.2],
        "abstract_note": [25.7, 109.8, 439.6, 400.0], "abstract_figure": [494.75, 109.8, 439.6, 383.2],
        "figure_left": [25.7, 93.6, 433.3, 438.4], "note_right": [490.0, 116.6, 444.4, 330.0],
        "note_right_over_extra": [490.0, 116.6, 444.4, 190.0], "extra_right": [490.0, 318.0, 444.4, 150.0],
        "figure_only": [25.7, 93.6, 908.7, 438.4], "figure_between": 6.0,
        #: Pictures of these pages: the week-6 template convention, titles above, a fixed 23.5 pt clear band (deliverables
        #: CLAUDE.md), cell 171, or 128 with three pictures across the 554 pt figure area.
        "clear_top_fixed": 23.5, "cell_box_three_across": 128,
    },
}
#: A data page whose value table is a native PowerPoint table at the right (.script/native_table.py, user 2026-10-10:
#: "try to use ppt default theme table instead") moves the note under the table and keeps the note's bottom: the
#: standard note bottom (446.6 pt) leaves too little room under a ten-row table, so the note reaches down to 484.6 pt,
#: 9 pt above the caption line (week-7 1006, formate rotation with CO2).
PROFILES["compat-native-table"] = {**PROFILES["standard"], "note_right": [490.0, 116.6, 444.4, 368.0]}

#: A measured three-kind motion legend cannot fit the standard 234.4 pt box. Reuse the existing 316 pt
#: subtitle-legend width, retaining the bottom-right box's right edge, top and height. Only instances whose
#: photographed frames require all three kinds opt in (03 slides 720/721, measured 2026-10-12).
_legend_box = PROFILES["standard"]["legend_bottom_right"]
_legend_width = PROFILES["standard"]["legend_in_subtitle"][2]
PROFILES["compat-full-motion-legend"] = {
    **PROFILES["standard"],
    "legend_bottom_right": [_legend_box[0] + _legend_box[2] - _legend_width,
                            _legend_box[1], _legend_width, _legend_box[3]],
}


def look(name, notebook, cell, record=None, angles=None, view="z", guest_context=True):
    """The options every picture of style ``name`` carries, at ``notebook`` cell ``cell``, viewed down ``view``.

    record and angles: a camera record (under plotting/frames/) and its angles, for a page drawn from another camera;
    record None takes the style's DEFAULT_RECORD, record "" draws with no record."""
    record = DEFAULT_RECORD[name] if record is None else record
    framed = f"--frame-record {record} " if record else ""
    camera = f"{framed}--camera-angles {angles or VIEW[view]} --camera-zoom 1"
    context = " --guest-context" if guest_context and name == "cavities" else ""
    answers = f" --cell {cell}" if cell is not None else ""   # a picture may answer no notebook cell
    return f"{STYLE[name]}{context} {camera} {AXES} --theme light --no-fog --notebook {notebook}{answers}"


FORMATES = [44, 46, 54, 53, 48, 49, 50, 51]  # the middle cage's front formates down z (slides 323 to 326)
FORMATE_ARROWS = "--border-arrows --arrow-anchor C --arrow-relax 1.0 0.5 --arrow-behind"
ARROW_LABELS = ('--arrow-legend-labels \'{{"arrow": "rotation direction in the page", "toward": "out of the page", '
                '"away": "into the page"}}\' --arrow-legend-kinds arrow toward away --arrow-legend-align left')
KEY_OPTIONS = ("--cavity-legend --cavity-legend-pt 9 --cavity-legend-length-pt 100 --cavity-legend-thickness-pt 6 "
               "--arrow-legend-align left")


def formate_marks(arrows=True, always=False):
    """The formates outlined black while they rotate, with their black arrows unless ``arrows`` is False; ``always``:
    at every frame, each with the arrow of its rotation over the whole band (the frame-by-frame pages 323 to 326)."""
    borders = " ".join(f"--border {c}" for c in FORMATES)
    colours = " ".join(["--border-color " + BLACK] * len(FORMATES))
    motion = f" {FORMATE_ARROWS}" if arrows else ""
    moving = "" if always else " --border-moving 0.05"
    return f"{borders} --border-with H O {colours} --border-behind-parts{motion}{moving}"


def carbon(site):
    """The C of the CO2 that atom ``site`` belongs to (CO2 atoms follow the framework's 104 as C, O, O)."""
    return 104 + 3 * ((site - 104) // 3)


def co2_marks(sites, alone=False, arrows=True):
    """Options (leading space; empty for no ``sites``) outlining the CO2 moving at one frame, one atom per CO2.

    alone: no formate marks on the picture, so the outline needs its own --border-with O. arrows: False on trend pages."""
    if not sites:
        return ""
    carbons = sorted({carbon(s) for s in sites})
    flags = "".join(f" --border {c} --border-color {BLACK}" for c in carbons)
    flags += " --border-with O --border-behind-parts" if alone else ""
    flags += f" --border-keep {' '.join(map(str, carbons))}"
    if not arrows:
        return flags
    travelling = [s for s in sites if s in carbons]
    rotating = [s for s in sites if s not in carbons]
    flags += f" --guest-arrows {' '.join(map(str, travelling))}" if travelling else ""
    flags += (f" --arrows {' '.join(map(str, rotating))} --arrows-house --arrows-options '{{{{\"color\": \"#000000\"}}}}'"
              if rotating else "")
    return flags


#: Arrows on O atoms, black, at the house size, placed ahead of the atom (the Glazer pages: an octahedral layer's O).
O_AHEAD = "--arrows-house --arrows-options '{{\"color\": \"#000000\", \"place\": \"ahead\"}}'"
#: What an arrow legend says, by the picture's motion marks.
ARROW_LEGENDS = {"rotation": ARROW_LABELS,
                 "o-motion": ("--arrow-legend-labels '{{\"arrow\": \"O motion in the page\"}}' --arrow-legend-kinds arrow "
                              "--arrow-legend-align left")}


def _sites(token):
    """The atom indices of a token "name:1,3,4" as a space-separated string."""
    return " ".join(token.split(":", 1)[1].split(","))


def marks(tokens):
    """The options of a picture's mark tokens (see the module docstring), formates first.

    Besides the formate and CO2 tokens: "octahedra:1,3,4,6" outlines the AlO6 octahedra of those Al in black, and
    "o-ahead:65,66,..." puts a black house arrow ahead of each of those O."""
    formates = [t for t in tokens if t.startswith("formates")]
    moving = [int(t.split(":")[1]) for t in tokens if t.startswith("co2:")]
    outlined = [int(t.split(":")[1]) for t in tokens if t.startswith("co2-outline:")]
    octahedra = [t for t in tokens if t.startswith("octahedra:")]
    oxygens = [t for t in tokens if t.startswith("o-ahead:")]
    single = [t for t in tokens if t.startswith("formate:")]
    arrowed = [t for t in tokens if t.startswith("formate-arrow:")]
    known = (set(formates) | {f"co2:{s}" for s in moving} | {f"co2-outline:{s}" for s in outlined} | set(octahedra)
             | set(oxygens) | set(single) | set(arrowed))
    if set(tokens) - known:
        raise ValueError(f"unknown mark tokens {sorted(set(tokens) - known)}; see slidekit/kinds/standards.py")
    text = formate_marks(arrows=formates[0] != "formates-outline", always=formates[0] == "formates-always") if formates else ""
    text += co2_marks(moving, alone=not formates) + co2_marks(outlined, alone=not formates, arrows=False)
    text += "".join(f" --border {_sites(t)} --border-with O --border-color {BLACK}" for t in octahedra)
    text += "".join(f" --arrows {_sites(t)} {O_AHEAD}" for t in oxygens)
    text += "".join(f" --border {_sites(t)} --border-with H O --border-color {BLACK} --border-behind-parts"
                    for t in single)
    sites = " ".join(_sites(t) for t in arrowed).split()
    if sites:
        text += (f" {' '.join(f'--border {c}' for c in sites)} --border-with H O "
                 f"{' '.join(['--border-color ' + BLACK] * len(sites))} --border-behind-parts {FORMATE_ARROWS}")
    return text.strip()

#: A trend page whose one-unit-cell pictures are drawn from a camera record (week-7-ALF-ppts-new 05_cavity-swap 715,
#: 2026-10-11): cell 100 does not fit its 219.7 x 187.7 pt boxes (97.9 pt largest), so 96; its supercells 116 (117.0 largest).
PROFILES["compat-trend-cell-96"] = {**PROFILES["standard"], "cell_box_trend": 96, "cell_box_trend_supercell": 116}
#: pictures viewed down z under a profile row: the 1x1x1 cell with its clear band fits 117.8 pt there (708), not 128
#: (01 slides 708, 710, 712; user 2026-10-12 "camera angle use 0 0 0")
PROFILES["compat-cell-under-profile-116"] = {**PROFILES["standard"], "cell_box_under_profile": 116}
