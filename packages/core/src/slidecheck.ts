/**
 * Checks of a slide's content that need no rendering: does the spec match its
 * layout, and do text slots respect the pack's character rules.
 */
import { layoutPropsSchema } from "./catalog.js";
import { hookedTextOf } from "./hooks.js";
import { plainText } from "./markup.js";
import { resolveOverrides, slideLayout } from "./overrides.js";
import type { Pack } from "./pack.js";
import { resolveAliases, slideRoot, type SlideSpec } from "./schema.js";
import { makeWarning, type FolioWarning } from "./warnings.js";

/**
 * Validate a slide against its pack.
 *
 * @param where - deck and slide id.
 * @param spec - the parsed slide spec.
 * @param pack - the deck's pack.
 * @param at - the time of the check (ISO).
 * @param hooked - the last good output of each text slot's hook, with the
 *   input it was made from; the character rule measures what is shown.
 * @returns FOLIO-SPEC-002 when the layout is unknown, else one FOLIO-SPEC-001 per
 *   schema issue (an unknown slot, a wrong type) and per override problem, and
 *   FOLIO-TXT-001 per slot over its role's `maxChars`.
 */
export function slideContentWarnings(where: { deck: string; slide: string }, spec: SlideSpec, pack: Pack, at: string, hooked: Record<string, { input: unknown; output: unknown } | null> = {}): FolioWarning[] {
  const root = slideRoot(spec);
  if (!root) return [makeWarning("FOLIO-SPEC-003", where, { reason: `root "${spec.root}" names no element` }, { at })];
  const layout = pack.layouts[root.layout];
  if (!layout) return [makeWarning("FOLIO-SPEC-002", where, { layout: root.layout, pack: pack.name }, { at })];
  const out: FolioWarning[] = [];
  const props = resolveAliases(root.props, layout.aliases);
  const parsed = layoutPropsSchema(pack, slideLayout(pack, root.layout, props)!).safeParse(props);
  const specIssue = (path: PropertyKey[], reason: string) => {
    const jsonPath = `/elements/${spec.root}/props/${path.map(String).join("/")}`;
    out.push(makeWarning("FOLIO-SPEC-001", where, { layout: root.layout, jsonPath, reason }, { at, subject: jsonPath }));
  };
  if (!parsed.success) {
    for (const issue of parsed.error.issues) if (issue.path[0] !== "overrides") specIssue([...issue.path, ...("keys" in issue ? [(issue.keys as string[]).join(",")] : [])], issue.message);
  }
  for (const problem of resolveOverrides(pack, root.layout, props.overrides).problems) specIssue(["overrides", ...problem.path], problem.message);
  for (const [slotName, slot] of Object.entries(slideLayout(pack, root.layout, props)!.slots)) {
    const limit = pack.rules.maxChars[slot.role];
    const raw = props[slotName];
    if (!limit || typeof raw !== "string") continue;
    const value = hookedTextOf(raw, hooked[slotName]);
    const chars = [...plainText(value)].length;
    if (chars > limit) out.push(makeWarning("FOLIO-TXT-001", { ...where, slot: slotName }, { slot: slotName, chars, limit }, { at }));
  }
  return out;
}
