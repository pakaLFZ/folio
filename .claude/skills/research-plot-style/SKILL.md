---
name: research-plot-style
description: House style for this user's data figures (matplotlib or HTML): warm near-black ink, one orange accent, warm greys, bold left-aligned panel titles, shared bottom legend, no subtitle and no grey footer text. Use whenever a chart, plot or figure is drawn, including when lieflat-charts is also in play.
---

# Research plot style

Distilled from `experiments/38_alf-co2-one-setting-dataset/figure/` (02 to 07). Those scripts are the
reference; this file is the rules they obey. Where lieflat-charts disagrees with this file, this file wins.

## Never

- No subtitle under the title. A figure has panel titles and nothing else above the data.
- No grey text anywhere: no grey footer, source line, caption strip, "Note:" line, or watermark at the bottom.
  Provenance goes in the `.manifest.json` beside the figure and in the report, never on the picture.
- No grey tick labels, axis labels, or annotations. Every piece of text is ink (below), or white on a dark fill.
- No figure-level title (`suptitle`), no top or right spine, no frame around the legend, no in-axes legend in a
  multi-panel figure, no gradients, shadows, or 3D.

## Colour

| Role | Hex | Use |
|---|---|---|
| Ink | `#1F1E1C` | all text, ticks, axes, lines that carry no category |
| Series 1 | `#22211F` | first category, near-black |
| Series 2 | `#8F8E86` | second category, warm grey (fills and lines only, never text) |
| Accent | `#F5572F` | the one thing the figure is about; used for exactly one category |
| Series 4 | `#C0BFB7` | fourth category, pale warm grey (fills and lines only, never text) |
| Accent tints | `#F2AB98`, `#FADDD3` | the accent's second and third level (e.g. valid, test against train) |
| Grid | `0.90` grey, 0.5 pt | x grid only, behind the data |
| Ground | white | `facecolor="white"`; slides over a dark background use the dark theme of the tool instead |

One accent per figure. A category keeps its colour in every figure of a deliverable. More than four
categories: tint the accent or the near-black, do not add hues. Sequential data: a single-hue ramp of the
accent. Text on a fill is ink, or white on `#22211F`. Callout numbers over a series are ink; only the accent
series may colour its callout in the accent.

## Layout

- Width: one column is 89 mm (`89 / 25.4` inches); two panels side by side are 2 x 89 mm. Height 64 to 80 mm for
  one row of panels.
- Fonts: matplotlib default sans. Panel title 8 pt bold, `loc="left"`, `pad=4`, in ink. Axis label 7 pt. Tick
  labels 7 pt. In-bar and callout numbers 5.8 to 6.5 pt. Totals at a bar end are bold.
- Spines: left and bottom only, bottom 0.6 pt. Despine top and right.
- Legend: one per figure, shared, horizontal, below the panels, `frameon=False`, 7 pt, handles as 1.1 x 1.1
  squares (bars) or lines (curves). `loc="lower center"`, `bbox_to_anchor=(0.5, 0.008)`, and leave about 24 per
  cent of the height at the bottom for it. Standalone panels lifted from a grid carry the same legend.
- Label directly where it is legible (counts inside bars, totals at the end); callout lines with a short tick
  for segments too narrow to hold their number. Never rescale or break an axis to fit a tiny bar; leave it
  unlabelled and say so in the manifest.
- Units in axis labels as `quantity / unit` (`$\Delta E$ / meV atom$^{-1}$`). Chemical formulae in mathtext
  (`$\mathrm{CO_2}$`).

## Output

- Write `.pdf` and `.png` at `dpi=600`, plus `.csv` of the plotted numbers and `.manifest.json` (inputs, rules
  that decided the plot, totals), all beside the script, named `NN_short-slug`. Variants add a suffix
  (`-count`, `-share`, `-alf`).
- Number the script `NN_topic.py` in plotting order; each script reads the cached scan, not the raw data.
- Axes honest: bars start at zero, no truncated axis, log axes labelled with decades.

## With lieflat-charts

lieflat-charts builds interactive HTML. When it is used, take its chart-type choice and interactions, but
replace its palette with the table above, drop its subtitle and its source or footnote strip, and keep one
accent per chart. Its own palette presets are not used here.
