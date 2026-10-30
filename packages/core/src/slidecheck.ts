/**
 * Checks of a slide's content that need no rendering: does the spec match its
 * layout, and do text slots respect the pack's character rules.
 */
import { hookedTextOf } from "./hooks.js";
import { parseLinkTarget } from "./links.js";
import { plainText, parseMarkup } from "./markup.js";
import { draftsOf } from "./drafts.js";
import { slideLayout } from "./overrides.js";
import type { ResolvedLayout } from "./overrides.js";
import type { Pack } from "./pack.js";
import { resolveAliases, slideRoot, type SlideSpec } from "./schema.js";
import { makeWarning, type FolioWarning } from "./warnings.js";
import { slidePropProblems } from "./writecheck.js";
import { slideOverlapWarnings } from "./overlap.js";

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
 *   schema problem (`slidePropProblems`: an unknown slot, a wrong type, an
 *   override problem, each saying what is allowed), and
 *   FOLIO-TXT-001 per slot over its role's `maxChars`, FOLIO-DRF-001 per
 *   draft the user drew, FOLIO-LNK-001 per link to a slide not in `slides`,
 *   and FOLIO-SHP-001 per overlap between two boxes
 *   where an agent placed one of them (`slideOverlapWarnings`).
 */
export function slideContentWarnings(where: { deck: string; slide: string }, spec: SlideSpec, pack: Pack, at: string, hooked: Record<string, { input: unknown; output: unknown } | null> = {}, slides: string[] = []): FolioWarning[] {
  const root = slideRoot(spec);
  if (!root) return [makeWarning("FOLIO-SPEC-003", where, { reason: `root "${spec.root}" names no element` }, { at })];
  const layout = pack.layouts[root.layout];
  if (!layout) return [makeWarning("FOLIO-SPEC-002", where, { layout: root.layout, pack: pack.name }, { at })];
  const out: FolioWarning[] = slidePropProblems(spec, pack).map(({ jsonPath, reason }) => makeWarning("FOLIO-SPEC-001", where, { layout: root.layout, jsonPath, reason }, { at, subject: jsonPath }));
  const props = resolveAliases(root.props, layout.aliases);
  const resolved = slideLayout(pack, root.layout, props)!;
  for (const [slotName, slot] of Object.entries(resolved.slots)) {
    const limit = pack.rules.maxChars[slot.role];
    const raw = props[slotName];
    if (!limit || typeof raw !== "string") continue;
    const value = hookedTextOf(raw, hooked[slotName]);
    const chars = [...plainText(value)].length;
    if (chars > limit) out.push(makeWarning("FOLIO-TXT-001", { ...where, slot: slotName }, { slot: slotName, chars, limit }, { at }));
  }
  for (const d of draftsOf(pack, spec, `<deck>/${where.slide}`)) out.push(makeWarning("FOLIO-DRF-001", { ...where, slot: d.slot }, { slot: d.slot, what: d.what, add: d.add, rm: d.rm }, { at }));
  out.push(...linkWarnings(where, resolved, props, slides, at));
  out.push(...slideOverlapWarnings(where, pack, root.layout, resolved, props, at));
  return out;
}

/**
 * FOLIO-LNK-001 per link (inline or whole-slot) to a slide id that is not in
 * the deck's slide list. URLs are never checked here; a link that is not a
 * valid target is drawn inert and not reported.
 *
 * @param where - deck and slide id.
 * @param layout - the slide's resolved layout.
 * @param props - the slide's props (slot contents).
 * @param slides - every slide id in the deck.
 * @param at - the time of the check.
 * @returns one warning per slot per missing target, the slot and target named.
 */
export function linkWarnings(where: { deck: string; slide: string }, layout: ResolvedLayout, props: Record<string, unknown>, slides: string[], at: string): FolioWarning[] {
  const out: FolioWarning[] = [];
  const missing = new Set<string>();
  for (const [slotName, slot] of Object.entries(layout.slots)) {
    if (slot.link) {
      const target = parseLinkTarget(slot.link);
      if (target?.kind === "slide" && !slides.includes(target.id)) out.push(makeWarning("FOLIO-LNK-001", { ...where, slot: slotName }, { slot: slotName, target: target.id }, { at, subject: target.id }));
    }
    const value = props[slotName];
    if (typeof value !== "string") continue;
    for (const run of parseMarkup(value)) {
      if (!run.link) continue;
      const target = parseLinkTarget(run.link);
      if (target?.kind === "slide" && !slides.includes(target.id)) {
        if (missing.has(`${slotName}/${target.id}`)) continue;
        missing.add(`${slotName}/${target.id}`);
        out.push(makeWarning("FOLIO-LNK-001", { ...where, slot: slotName }, { slot: slotName, target: target.id }, { at, subject: target.id }));
      }
    }
  }
  return out;
}
