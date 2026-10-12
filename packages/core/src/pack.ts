/**
 * Template packs: the portable unit that carries a theme and its layouts.
 *
 * A pack is one folder, `templates/<pack>/`, whose `pack.json` is validated by
 * `packSchema` below. Every length is in the pack's canvas unit (pt), every
 * file reference is relative to the pack folder, and nothing names a project.
 */
import { z } from "zod";

/** A box `[x, y, w, h]` in canvas units, origin at the top left. */
export const boxSchema = z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]);
export type Box = z.infer<typeof boxSchema>;

/** Generic slot roles. Text roles carry a text style; `figure` holds a picture or a hook. */
export const TEXT_ROLES = ["title", "subtitle", "body", "label", "caption", "note"] as const;
export const roleSchema = z.enum([...TEXT_ROLES, "figure"]);
export type Role = z.infer<typeof roleSchema>;

const textStyleSchema = z.object({
  font: z.string().nullable().default(null),
  size: z.number().positive(),
  weight: z.number().int().min(100).max(900).default(400),
  italic: z.boolean().default(false),
  lineHeight: z.number().positive(),
  align: z.enum(["left", "center", "right", "justify"]).default("left"),
  transform: z.enum(["none", "uppercase"]).default("none"),
  color: z.string().nullable().default(null),
  wrap: z.boolean().default(true),
  anchor: z.enum(["top", "middle", "bottom"]).default("top"),
});
export type TextStyle = z.infer<typeof textStyleSchema>;

const fontSchema = z.object({
  family: z.string(),
  file: z.string(),
  weight: z.number().int().default(400),
  style: z.enum(["normal", "italic"]).default("normal"),
});

const backgroundSchema = z.object({
  fill: z.string(),
  ink: z.string(),
  image: z.string().nullable().default(null),
});

const slotSchema = z.object({
  role: roleSchema,
  box: boxSchema,
  lines: z.number().int().positive().nullable().default(null),
  enforce: z.boolean().default(false),
  hook: z.string().nullable().default(null),
  style: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  placeholder: z
    .string({ error: "placeholder must be a string: the sample text the editor shows in the empty slot" })
    .trim()
    .min(1, { error: "placeholder is empty: write the sample text, or remove the field to show the role's default" })
    .max(200, { error: "placeholder is longer than 200 characters: shorten it to a hint of what belongs in the slot" })
    .nullable()
    .default(null),
});
export type Slot = z.infer<typeof slotSchema>;

const decorationSchema = z.object({
  image: z.string().nullable().default(null),
  text: z.string().nullable().default(null),
  style: z.string().nullable().default(null),
  box: boxSchema,
  backgrounds: z.array(z.string()).nullable().default(null),
});

const USAGE_SHAPE = '{"when": "...", "how": "..."}';

/**
 * A usage note: when to choose a layout (or the whole pack) and how to fill it.
 * Plain sentences, no markup: the editor shows them on the layout cards and
 * `folio prompt` prints them beside the slots.
 */
export const usageSchema = z.strictObject(
  {
    when: z.string({ error: `must be a string, one plain sentence saying when to choose this; write ${USAGE_SHAPE}` }).trim().min(1, { error: "is empty; say in one plain sentence when to choose this" }),
    how: z.string({ error: 'must be a string, plain sentences saying which slot holds what; or leave "how" out' }).trim().min(1, { error: 'is empty; say which slot holds what, or leave "how" out' }).nullable().default(null),
  },
  { error: (issue) => (issue.code === "unrecognized_keys" ? `unknown key ${issue.keys.map((k) => `"${k}"`).join(", ")}; a usage note holds only "when" and "how"` : `must be an object ${USAGE_SHAPE}`) },
).describe('Usage note: "when" is one plain sentence on when to choose this (shown under the layout card); "how" says which slot holds what (shown in the card tooltip and in folio prompt). No markup.');
export type Usage = z.infer<typeof usageSchema>;

const layoutSchema = z.object({
  description: z.string(),
  usage: usageSchema.nullable().default(null),
  slots: z.record(z.string(), slotSchema),
  decorations: z.array(decorationSchema).default([]),
  aliases: z.record(z.string(), z.string()).default({}),
});
export type Layout = z.infer<typeof layoutSchema>;

const rulesSchema = z.object({
  maxChars: z.record(z.string(), z.number().int().positive()).default({}),
  guidance: z.array(z.string()).default([]),
});

/** The full `pack.json` document. */
export const packSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  version: z.number().int().positive(),
  description: z.string().default(""),
  usage: usageSchema.nullable().default(null),
  canvas: z.object({ w: z.number().positive(), h: z.number().positive(), unit: z.literal("pt") }),
  fontFallback: z.string().default("sans-serif"),
  fonts: z.array(fontSchema).default([]),
  roles: z.record(z.string(), textStyleSchema),
  backgrounds: z.record(z.string(), backgroundSchema),
  defaultBackground: z.string(),
  layouts: z.record(z.string(), layoutSchema),
  rules: rulesSchema.default({ maxChars: {}, guidance: [] }),
});
export type Pack = z.infer<typeof packSchema>;

/** Result of `loadPack`: the pack, or the problems that stop it being one. */
export type PackLoad = { ok: true; pack: Pack } | { ok: false; problems: string[] };

/**
 * Validate parsed `pack.json` content and check its internal references.
 *
 * @param json - the parsed JSON document, as read by the caller.
 * @returns `{ok: true, pack}` with defaults filled in, or `{ok: false, problems}`
 *   naming each bad path. Used by the server and CLI when a pack folder is read.
 */
export function loadPack(json: unknown): PackLoad {
  const parsed = packSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  const problems = packReferenceProblems(parsed.data);
  return problems.length ? { ok: false, problems } : { ok: true, pack: parsed.data };
}

/**
 * Find references inside a pack that point at nothing.
 *
 * @param pack - a schema-valid pack.
 * @returns one message per text slot whose role has no style, and per missing
 *   default background. Empty when the pack is consistent.
 */
export function packReferenceProblems(pack: Pack): string[] {
  const problems: string[] = [];
  if (!pack.backgrounds[pack.defaultBackground]) {
    problems.push(`defaultBackground: "${pack.defaultBackground}" is not in backgrounds`);
  }
  for (const [layoutName, layout] of Object.entries(pack.layouts)) {
    for (const [slotName, slot] of Object.entries(layout.slots)) {
      const styleName = slot.style ?? slot.role;
      if (slot.role !== "figure" && !pack.roles[styleName]) {
        problems.push(`layouts.${layoutName}.slots.${slotName}: style "${styleName}" is not in roles`);
      }
    }
  }
  return problems;
}

/**
 * The JSON Schema of `pack.json`, for editors and for agents writing a pack.
 *
 * @returns a draft 2020-12 JSON Schema object. `folio pack schema` prints it.
 */
export function packJsonSchema(): object {
  return z.toJSONSchema(packSchema, { io: "input" });
}

/**
 * Split a pack reference such as `nus-icl@1` into name and version.
 *
 * @param ref - the `template` field of `deck.json`.
 * @returns `{name, version}`, with `version` null when none is pinned.
 */
export function parsePackRef(ref: string): { name: string; version: number | null } {
  const [name = "", version] = ref.split("@");
  return { name, version: version ? Number(version) : null };
}
