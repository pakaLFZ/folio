/**
 * `hook.json`: a script that a template runs to draw a figure slot.
 *
 * A hook lives in `templates/<pack>/hooks/<name>/` and travels with its pack.
 * `runtime` is a name resolved by the workspace config, never a path.
 */
import { z } from "zod";

export const hookDefSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  version: z.number().int().positive().default(1),
  description: z.string().default(""),
  inputs: z.record(z.string(), z.unknown()),
  command: z.array(z.string()).min(1),
  runtime: z.string().nullable().default(null),
  outputs: z.enum(["png", "svg"]).default("png"),
  timeout: z.number().positive().default(60),
  dpi: z.number().int().positive().default(200),
  mode: z.enum(["spawn", "warm"]).default("spawn"),
  entry: z.string().regex(/^[\w.]+:\w+$/).nullable().default(null),
  requires: z.array(z.string()).default([]),
});
export type HookDef = z.infer<typeof hookDefSchema>;

/**
 * Validate a parsed `hook.json`.
 *
 * @param json - the parsed document.
 * @returns `{ok: true, hook}` with defaults filled in, or `{ok: false, problems}`.
 */
export function loadHookDef(json: unknown): { ok: true; hook: HookDef } | { ok: false; problems: string[] } {
  const parsed = hookDefSchema.safeParse(json);
  if (parsed.success) return { ok: true, hook: parsed.data };
  return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
}
