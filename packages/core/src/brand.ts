/**
 * The deck-level brand override: a deck remaps the pack's named colours and
 * shipped font families by the pack's own keys, and lays a partial logo over
 * the pack's `brand.logo`. Validation is derived from the pack's own schemas
 * the way slide overrides are, and the merged theme is what every renderer,
 * the browser, measurement and the PPTX writer read.
 *
 * Geometry never changes here: a brand remap changes a colour or a font, never
 * a box, a line limit, a weight, a line height or a background fill/ink.
 */
import { z } from "zod";
import { hexColorSchema } from "./colors.js";
import { deepMerge } from "./merge.js";
import { editOverrides, overrideEntries, type OverrideEdit } from "./overridepaths.js";
import { brandLogoSchema, type BrandLogo, type Decoration, type Pack } from "./pack.js";

/** A brand edit by dotted path, mirroring a slide's override edit. */
export type BrandEdit = OverrideEdit;
/** Every brand override as a leaf path and its value (`colors.magenta = "#003366"`). */
export const brandEntries = overrideEntries;
/** Apply a set/clear edit to a deck's brand, by dotted path. */
export const editBrand = editOverrides;

/** Generic CSS families a deck may remap a shipped family onto (no deck-owned font files yet). */
export const GENERIC_FAMILIES: readonly string[] = ["sans-serif", "serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "ui-rounded", "math", "emoji", "fangsong"];

/** One reason a brand override is refused: its path under `brand` and what was expected. */
export interface BrandProblem {
  path: (string | number)[];
  message: string;
}

/** The merged brand: the deck's values laid over the pack's tokens. */
export interface BrandTheme {
  colors: Record<string, string>;
  /** A family remap: a shipped family to a shipped or generic family. */
  fonts: Record<string, string>;
  logo: BrandLogo | null;
  /** Whether `logo.image` is a path relative to the deck folder (deck-owned), not the pack. */
  logoImageFromDeck: boolean;
}

/** A pack after a deck's brand is laid over it; `fontFamilyOf` and `cssColor` read it. */
export type BrandedPack = Pack & {
  readonly brandFonts: Readonly<Record<string, string>>;
  readonly brandLogo: BrandLogo | null;
  readonly brandLogoImageFromDeck: boolean;
};

const quoted = (xs: string[]) => xs.map((k) => `"${k}"`);
const andList = (xs: string[]) => {
  const q = quoted(xs);
  return q.length > 1 ? `${q.slice(0, -1).join(", ")} and ${q[q.length - 1]}` : q.join(", ");
};
const unknownKeys = (noun: string, known: string[]) => (issue: { code?: string; keys?: string[] }) =>
  issue.code === "unrecognized_keys" ? `unknown key ${andList(issue.keys ?? [])}; ${noun} holds only ${andList(known)}` : undefined;

/** The brand logo's override form: every field optional, unknown keys refused. */
const looseBrandLogo = z.strictObject(
  {
    image: z.string().nullable().optional(),
    wordmark: z.string().nullable().optional(),
    style: z.string().nullable().optional(),
    backgrounds: z.array(z.string()).nullable().optional(),
  },
  { error: unknownKeys("a logo", ["image", "wordmark", "style", "backgrounds"]) },
);

/** The deck's `brand` override, validated by the pack's own keys in `resolveBrand`. */
export const deckBrandSchema = z.strictObject(
  {
    fonts: z.record(z.string().min(1, { error: "a font family name is not empty" }), z.string().min(1, { error: "a font family is not empty" })).optional(),
    colors: z.record(z.string().min(1, { error: "a colour name is not empty" }), z.string().min(1, { error: "a colour value is not empty" })).optional(),
    logo: looseBrandLogo.optional(),
  },
  { error: unknownKeys("a brand", ["fonts", "colors", "logo"]) },
);

/** The pack's own brand, with no deck override. */
export function defaultBrandTheme(pack: Pack): BrandTheme {
  return { colors: { ...pack.colors }, fonts: {}, logo: pack.brand.logo, logoImageFromDeck: false };
}

/**
 * Validate a deck's `brand` against the pack and merge it over the pack's tokens.
 *
 * @param pack - the deck's pack.
 * @param raw - the deck's `brand` field, as stored in `deck.json`.
 * @returns the merged theme and no problems; or no theme and one problem per
 *   bad path under `brand`. Without an override, the pack's own brand.
 */
export function resolveBrand(pack: Pack, raw: unknown): { theme: BrandTheme | null; problems: BrandProblem[] } {
  if (raw === undefined || raw === null) return { theme: defaultBrandTheme(pack), problems: [] };
  const parsed = deckBrandSchema.safeParse(raw);
  if (!parsed.success) {
    const problems: BrandProblem[] = [];
    for (const issue of parsed.error.issues) {
      if (issue.code === "unrecognized_keys" && issue.path.length === 0) for (const key of issue.keys ?? []) problems.push({ path: [key], message: issue.message });
      else problems.push({ path: issue.path as (string | number)[], message: issue.message });
    }
    return { theme: null, problems };
  }
  const brand = parsed.data;
  const problems: BrandProblem[] = [];
  const families = new Set(pack.fonts.map((f) => f.family));
  const knownFamilies = [...families].join(", ") || "none";

  const fonts: Record<string, string> = {};
  for (const [key, value] of Object.entries(brand.fonts ?? {})) {
    if (!families.has(key)) problems.push({ path: ["fonts", key], message: `"${key}" is not a font family of pack ${pack.name} (known: ${knownFamilies})` });
    if (!families.has(value) && !GENERIC_FAMILIES.includes(value)) problems.push({ path: ["fonts", key], message: `"${value}" is not a font family of pack ${pack.name} or a generic CSS family (known: ${knownFamilies}; generic: ${GENERIC_FAMILIES.join(", ")})` });
    fonts[key] = value;
  }

  const colors = { ...pack.colors };
  const knownColors = Object.keys(pack.colors).join(", ") || "none";
  for (const [key, value] of Object.entries(brand.colors ?? {})) {
    if (!(key in pack.colors)) problems.push({ path: ["colors", key], message: `"${key}" is not a colour of pack ${pack.name} (known: ${knownColors})` });
    const hex = hexColorSchema.safeParse(value);
    if (!hex.success) problems.push({ path: ["colors", key], message: hex.error.issues[0]!.message });
    else colors[key] = value;
  }

  let logo = pack.brand.logo;
  let logoImageFromDeck = false;
  if (brand.logo !== undefined) {
    logoImageFromDeck = brand.logo.image !== null && brand.logo.image !== undefined;
    const merged = pack.brand.logo ? deepMerge(pack.brand.logo, brand.logo) : brand.logo;
    const parsedLogo = brandLogoSchema.safeParse(merged);
    if (!parsedLogo.success) {
      for (const issue of parsedLogo.error.issues) problems.push({ path: ["logo", ...(issue.path as (string | number)[])], message: issue.message });
    } else {
      logo = parsedLogo.data;
      if (logo.style && !pack.roles[logo.style]) problems.push({ path: ["logo", "style"], message: `"${logo.style}" is not a role of the pack (roles: ${Object.keys(pack.roles).join(", ")})` });
      if (logo.backgrounds) {
        const knownBg = Object.keys(pack.backgrounds).join(", ");
        for (const name of logo.backgrounds) if (!pack.backgrounds[name]) problems.push({ path: ["logo", "backgrounds"], message: `"${name}" is not one of the theme's backgrounds (known: ${knownBg})` });
      }
    }
  }

  if (problems.length) return { theme: null, problems };
  return { theme: { colors, fonts, logo, logoImageFromDeck }, problems: [] };
}

/**
 * The merged brand a deck renders with: the merged theme when the override is
 * valid, else the pack's own brand (no part of a bad override is applied).
 */
export function brandTheme(pack: Pack, raw: unknown): BrandTheme {
  return resolveBrand(pack, raw).theme ?? defaultBrandTheme(pack);
}

/**
 * A pack with a deck's brand laid over it, for the renderer, the browser,
 * measurement and the PPTX writer. `colors` is merged (deck wins) and
 * `brandFonts` carries the family remap; layouts and boxes are untouched.
 */
export function themedPack(pack: Pack, raw: unknown): BrandedPack {
  const theme = brandTheme(pack, raw);
  return { ...pack, colors: theme.colors, brandFonts: theme.fonts, brandLogo: theme.logo, brandLogoImageFromDeck: theme.logoImageFromDeck };
}

/**
 * The resolved family of a style: the family the style names (or the pack's
 * first), remapped by the deck's brand when the pack carries one.
 *
 * @param pack - the pack, possibly a `BrandedPack` from `themedPack`.
 * @param family - the family a style names, or null/undefined for the default.
 */
export function fontFamily(pack: Pack, family: string | null | undefined): string {
  const raw = family ?? pack.fonts[0]?.family;
  if (!raw) return pack.fontFallback;
  const remap = (pack as BrandedPack).brandFonts;
  return remap?.[raw] ?? raw;
}

/** What a decoration draws: its own image/text/style, or the brand logo's for a `logo: true` decoration. */
export interface ResolvedDecoration {
  image: string | null;
  text: string | null;
  style: string | null;
  imageFromDeck: boolean;
}

/**
 * Resolve a decoration to the image, text and style it draws.
 *
 * @param pack - a `BrandedPack`.
 * @param decoration - a layout decoration; `logo: true` names the brand logo.
 */
export function logoDecoration(pack: BrandedPack, decoration: Decoration): ResolvedDecoration {
  if (!decoration.logo) return { image: decoration.image, text: decoration.text, style: decoration.style, imageFromDeck: false };
  return { image: pack.brandLogo?.image ?? null, text: pack.brandLogo?.wordmark ?? null, style: pack.brandLogo?.style ?? null, imageFromDeck: pack.brandLogoImageFromDeck };
}

/** `brand.fonts.display: ...`. */
export function formatBrandProblem(problem: BrandProblem): string {
  return `brand.${problem.path.join(".")}: ${problem.message}`;
}

/**
 * Why a deck's brand must be refused: the problems the pack's own types find.
 *
 * @param pack - the deck's pack.
 * @param raw - the brand as it would be written.
 * @returns null when valid; else every problem, one per line.
 */
export function brandWriteProblem(pack: Pack, raw: unknown): string | null {
  const { problems } = resolveBrand(pack, raw);
  return problems.length ? problems.map(formatBrandProblem).join("\n") : null;
}
