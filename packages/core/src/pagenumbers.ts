/**
 * Page numbers on slides: the pack declares how they look and where they sit,
 * a deck turns them on or off and may move them, and a layout may skip its
 * own number (a cover, a separator, an end page). The number is the slide's
 * position in the deck order, counted from 1; a skipped layout still counts,
 * so the number matches what a printed deck shows, and archived slides never
 * count because they are not in the order.
 *
 * This module holds only values and rules; the renderer, the print page and
 * the PPTX writer read the same resolved settings from `pageNumbersFor`.
 */
import { z } from "zod";
import type { Pack } from "./pack.js";
import type { TextStyle } from "./textstyle.js";

export const PAGE_NUMBER_POSITIONS = ["bottom-right", "bottom-left", "top-right", "top-left", "bottom-centre", "top-centre"] as const;
export type PageNumberPosition = (typeof PAGE_NUMBER_POSITIONS)[number];

export const PAGE_NUMBER_FORMATS = ["{n}", "{n} / {total}"] as const;
export type PageNumberFormat = (typeof PAGE_NUMBER_FORMATS)[number];

/**
 * Layouts that show no number when a pack declares `pageNumbers` but no
 * `skip`: the cover/title, section separators, the closing page, the end
 * page and a blank page, by their usual layout names. A pack that has other
 * divider layouts (an agenda, a contents page, a `-blue` variant) names them
 * in its own `skip`.
 */
export const DEFAULT_PAGE_NUMBER_SKIP: readonly string[] = ["title", "separator", "closing", "end", "blank"];

/** The default inset, in pt from the slide's side and bottom/top edge. */
export const DEFAULT_PAGE_NUMBER_INSET: readonly [number, number] = [24, 14];

const POSITIONS = PAGE_NUMBER_POSITIONS.join(", ");
const FORMATS = PAGE_NUMBER_FORMATS.map((f) => `"${f}"`).join(" or ");

export const pageNumberPositionSchema = z.enum(PAGE_NUMBER_POSITIONS, {
  error: (issue) => (issue.input === undefined ? `is missing; a position is one of ${POSITIONS}` : `"${String(issue.input)}" is not a position; use one of ${POSITIONS}`),
});

export const pageNumberFormatSchema = z.enum(PAGE_NUMBER_FORMATS, {
  error: (issue) => (issue.input === undefined ? `is missing; a format is ${FORMATS}` : `"${String(issue.input)}" is not a format; use ${FORMATS}`),
});

const pageNumberInsetSchema = z.tuple([z.number().min(0), z.number().min(0)], {
  error: (issue) => (issue.input === undefined ? "is missing; an inset is [x, y] in pt from the slide edge, e.g. [24, 14]" : "must be [x, y] in pt from the slide edge, e.g. [24, 14], each at least 0"),
});

const pageNumberStyleSchema = z.string({ error: 'is missing; write the name of a role style, e.g. "footnote"' }).trim().min(1, { error: 'is empty; write the name of a role style, e.g. "footnote"' });

const PAGE_NUMBER_SHAPE = '{"position": "bottom-right", "inset": [24, 14], "style": "footnote", "format": "{n}"}';
const pageNumberUnknownKeys = (issue: { code?: string; keys?: string[] }) =>
  issue.code === "unrecognized_keys" ? `unknown key ${(issue.keys ?? []).map((k) => `"${k}"`).join(", ")}; a page number holds only position, inset, style and format` : undefined;

/** A partial page-number setting: how a deck or a layout moves or restyles its number. */
export const pageNumberOverrideSchema = z.strictObject(
  {
    position: pageNumberPositionSchema.optional(),
    inset: pageNumberInsetSchema.optional(),
    style: pageNumberStyleSchema.optional(),
    format: pageNumberFormatSchema.optional(),
  },
  { error: (issue) => pageNumberUnknownKeys(issue) ?? `must be an object ${PAGE_NUMBER_SHAPE}, or false for no number` },
);
export type PageNumberOverride = z.infer<typeof pageNumberOverrideSchema>;

/** A layout's own page-number: `false` for no number, or fields laid over the pack's. */
export const layoutPageNumberSchema = z.union([z.literal(false), pageNumberOverrideSchema], {
  error: (issue) => (typeof issue.input === "string" ? "must be false or an object {position, inset, style, format}; false means this layout shows no number" : `must be false or an object ${PAGE_NUMBER_SHAPE}`),
});

/** The pack's `pageNumbers`: where numbers sit, their style, format and skipped layouts. */
export const pageNumberSettingsSchema = z.strictObject(
  {
    position: pageNumberPositionSchema,
    inset: pageNumberInsetSchema.default([...DEFAULT_PAGE_NUMBER_INSET] as [number, number]),
    style: pageNumberStyleSchema,
    format: pageNumberFormatSchema.default("{n}"),
    skip: z.array(z.string().min(1, { error: "a skipped layout name is not empty" }), { error: 'must be an array of layout names, e.g. "skip": ["title", "end"]' }).optional(),
  },
  { error: (issue) => pageNumberUnknownKeys(issue) ?? `must be an object ${PAGE_NUMBER_SHAPE} plus optional "skip": ["layout", ...]` },
);
export type PageNumberSettings = z.infer<typeof pageNumberSettingsSchema>;

/** A deck's `pageNumbers`: on (`true`), off (`false`), or an override of the pack's position. */
export const deckPageNumbersSchema = z.union([z.boolean(), pageNumberOverrideSchema]);

/** A page number fully resolved to what the renderer draws. */
export interface PageNumberSpec {
  position: PageNumberPosition;
  inset: [number, number];
  style: TextStyle;
  format: PageNumberFormat;
}

/**
 * Whether a deck's `pageNumbers` field is valid, naming the field and the fix.
 *
 * @param pack - the deck's pack, to check a named style.
 * @param raw - the value as stored (or about to be written) in `deck.json`.
 * @returns null when valid, else the problem.
 */
export function deckPageNumbersProblem(pack: Pack, raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === true || raw === false) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return `pageNumbers: must be true, false, or an object ${PAGE_NUMBER_SHAPE}`;
  const parsed = pageNumberOverrideSchema.safeParse(raw);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => `pageNumbers.${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
  }
  if (parsed.data.style && !pack.roles[parsed.data.style]) {
    return `pageNumbers.style: "${parsed.data.style}" is not a role of the pack (roles: ${Object.keys(pack.roles).join(", ")})`;
  }
  return null;
}

/**
 * Resolve a slide's page number: off (null), or the position, inset, style
 * and format the renderer draws. The deck's setting wins over the pack's,
 * and the layout's own `pageNumber` wins over both.
 *
 * @param pack - the deck's pack (its `pageNumbers` may be null).
 * @param layoutName - the slide's layout.
 * @param deckSetting - the deck's `pageNumbers` field (true, false, or an object).
 * @returns null when numbers are off, the layout is skipped or has none, or
 *   no style can be resolved; the spec otherwise.
 */
export function pageNumbersFor(pack: Pack, layoutName: string, deckSetting: unknown): PageNumberSpec | null {
  if (deckSetting === false || deckSetting === undefined || deckSetting === null) return null;
  const layout = pack.layouts[layoutName];
  const layoutOverride = layout?.pageNumber;
  if (layoutOverride === false) return null;
  const packSetting = pack.pageNumbers;
  const skip = packSetting?.skip ?? DEFAULT_PAGE_NUMBER_SKIP;
  if (skip.includes(layoutName)) return null;
  const deck = typeof deckSetting === "object" && deckSetting !== null ? (deckSetting as Record<string, unknown>) : {};
  const over = typeof layoutOverride === "object" && layoutOverride !== null ? (layoutOverride as Record<string, unknown>) : {};
  const position = (over.position ?? deck.position ?? packSetting?.position ?? "bottom-right") as PageNumberPosition;
  const inset = (over.inset ?? deck.inset ?? packSetting?.inset ?? [...DEFAULT_PAGE_NUMBER_INSET]) as [number, number];
  const format = (over.format ?? deck.format ?? packSetting?.format ?? "{n}") as PageNumberFormat;
  const styleName = (over.style ?? deck.style ?? packSetting?.style ?? null) as string | null;
  if (!styleName) return null;
  const style = pack.roles[styleName];
  return style ? { position, inset, style, format } : null;
}

/** The text a page number shows for a slide: the format with `{n}` and `{total}` filled. */
export function pageNumberText(spec: PageNumberSpec, n: number, total: number): string {
  return spec.format.replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total));
}

/** Where a page number sits: its box in pt, and the alignment and anchor inside it. */
export interface PageNumberPlacement {
  box: [number, number, number, number];
  align: "left" | "center" | "right";
  anchor: "top" | "middle" | "bottom";
}

/**
 * The box a page number occupies, and how its text is aligned in it, at the
 * pack's canvas size. The box is an estimate of the text's width (numbers in
 * a role style), anchored so its edge is the inset from the named corner.
 *
 * @param canvas - the pack's canvas `{w, h}` in pt.
 * @param spec - the resolved page number.
 * @param n - the slide's number, from 1.
 * @param total - the number of shown slides.
 */
export function pageNumberPlacement(canvas: { w: number; h: number }, spec: PageNumberSpec, n: number, total: number): PageNumberPlacement {
  const text = pageNumberText(spec, n, total);
  const size = spec.style.size;
  const width = Math.ceil(text.length * size * 0.58) + 6;
  const height = size * spec.style.lineHeight;
  const [ix, iy] = spec.inset;
  const left = spec.position.includes("left");
  const right = spec.position.includes("right");
  const top = spec.position.startsWith("top");
  const bottom = spec.position.startsWith("bottom");
  const centre = spec.position.endsWith("centre");
  const align = centre ? "center" : left ? "left" : "right";
  const anchor = top ? "top" : bottom ? "bottom" : "middle";
  const x = centre ? (canvas.w - width) / 2 : left ? ix : canvas.w - ix - width;
  const y = top ? iy : bottom ? canvas.h - iy - height : (canvas.h - height) / 2;
  return { box: [x, y, width, height], align, anchor };
}

/**
 * The layout a deck override or layout override cannot name a style for:
 * used only for a deck whose pack declares no `pageNumbers` (then "on" with
 * no style has nothing to draw). The renderer returns null for it.
 */
export function packHasPageNumbers(pack: Pack): boolean {
  return pack.pageNumbers !== null && pack.pageNumbers !== undefined;
}
