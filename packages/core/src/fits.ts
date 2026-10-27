/**
 * `folio fits <deck>/<id>`: does a slide's content fit a layout? The decision
 * is pure — measured slot values against a layout's limits, through the same
 * `slideOverflowWarnings` the checker uses, so `fits`, `check` and `pdf` agree.
 * The renderer measures (each layout in turn); this module only turns numbers
 * into a fit verdict. It reads no files and prints nothing.
 */
import { slideOverflowWarnings, type MeasuredSlot } from "./overflow.js";
import type { ResolvedLayout } from "./overrides.js";
import type { Pack } from "./pack.js";
import type { FolioWarning } from "./warnings.js";

/** One overflow finding of a layout: the overflowing slot, its code and how far over. */
export interface FitFinding {
  slot: string;
  code: string;
  /** How far over, in words: `2 lines`, `12.4 pt`, `-12 pt`. */
  over: string;
  /** The full warning message, quoting where the text wrapped. */
  message: string;
}

/** One layout's fit verdict. */
export interface LayoutFit {
  fits: boolean;
  findings: FitFinding[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const plural = (n: number) => (n === 1 ? "" : "s");

/**
 * How far over a finding is, in words, from a warning's code and args.
 *
 * @returns `2 lines`, `12.4 pt`, `-12 pt`, or the code's own wording where no
 *   single amount applies (a code block's wide lines).
 */
export function overText(code: string, args: Record<string, string | number>): string {
  switch (code) {
    case "FOLIO-OVF-001": {
      const over = Number(args.lines) - Number(args.limit);
      return `${over} line${plural(over)}`;
    }
    case "FOLIO-OVF-002":
      return `${round1(Number(args.overPt))} pt`;
    case "FOLIO-OVF-003":
      return `${round1(Number(args.heightPt) - Number(args.maxPt))} pt`;
    case "FOLIO-OVF-004": {
      const over = Number(args.lines) - 1;
      return `${over} line${plural(over)}`;
    }
    case "FOLIO-OVF-005":
      return `${round1(Number(args.heightPt))} pt`;
    case "FOLIO-OVF-006":
      return `${round1(Number(args.heightPt) - Number(args.maxPt))} pt`;
    case "FOLIO-OVF-007":
      return String(args.what);
    default:
      return "";
  }
}

/** The slide's slot content without its own `overrides`, so every layout is judged by its own geometry. */
export function fitProps(props: Record<string, unknown>): Record<string, unknown> {
  const { overrides: _overrides, ...rest } = props;
  return rest;
}

/**
 * Decide whether a measured slide fits one layout.
 *
 * @param where - deck and slide id.
 * @param pack - the slide's pack.
 * @param layout - the layout to fit into (the plain layout; the slide's own
 *   `overrides` are laid aside with `fitProps`).
 * @param measured - the renderer's measurement of the slide against `layout`.
 * @param at - the time of the measurement (ISO).
 * @param props - the slide's slot content, without `overrides`.
 * @returns `fits: true` with no findings, else one finding per overflow
 *   warning, each with its slot and how far over it is.
 */
export function layoutFit(
  where: { deck: string; slide: string },
  pack: Pack,
  layout: ResolvedLayout,
  measured: MeasuredSlot[],
  at: string,
  props: Record<string, unknown> = {},
): LayoutFit {
  const overflow = slideOverflowWarnings(where, pack, layout, measured, at, props);
  return {
    fits: overflow.length === 0,
    findings: overflow.map((w: FolioWarning) => ({
      slot: w.location.slot ?? "",
      code: w.code,
      over: overText(w.code, w.args),
      message: w.message,
    })),
  };
}
