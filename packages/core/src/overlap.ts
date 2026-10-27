/**
 * Overlap: two boxes on a slide cover each other. Pure geometry — no render,
 * no DOM — so `folio check` and `folio status` agree. Only slots an agent
 * placed (an added slot, or a layout slot whose box the slide overrides) are
 * reported against the rest of the slide; the pack's own layouts never warn
 * against each other, so the shipped packs stay quiet (spec/slides/shapes.md).
 */
import { overridesOf, type ResolvedLayout } from "./overrides.js";
import type { Box, Pack, Role } from "./pack.js";
import { makeWarning, type FolioWarning } from "./warnings.js";

/** A box that draws, with its name and role. */
interface Occupied {
  name: string;
  role: Role;
  box: Box;
  /** Whether an agent placed it: an added slot, or a layout slot whose box the slide overrides. */
  placed: boolean;
}

/** Below this, an overlap is sub-point template rounding, not a collision. */
const HAIR = 0.5;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The overlap of two boxes on one axis, in pt; zero or less when they do not meet. */
function axisOverlap(a: number, aw: number, b: number, bw: number): number {
  return Math.min(a + aw, b + bw) - Math.max(a, b);
}

/** Whether two boxes overlap by more than a hair on both axes, and by how much. */
function boxesOverlap(a: Box, b: Box): { dx: number; dy: number } | null {
  const dx = axisOverlap(a[0], a[2], b[0], b[2]);
  const dy = axisOverlap(a[1], a[3], b[1], b[3]);
  return dx > HAIR && dy > HAIR ? { dx, dy } : null;
}

/** Whether a slot draws something: a non-empty string, or an object value. */
function draws(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.length > 0;
  return typeof value === "object" && !Array.isArray(value);
}

/** The part of a slot name after its last `:`; the whole name when there is none. */
function suffix(name: string): string {
  return name.slice(name.lastIndexOf(":") + 1);
}

/** Whether a label or caption slot describes a figure slot by name (`label:a` describes `fig:a`). */
function describesFigure(labelName: string, labelRole: Role, figureName: string): boolean {
  if (labelRole !== "label" && labelRole !== "caption") return false;
  const colon = labelName.indexOf(":");
  const prefix = colon === -1 ? labelName : labelName.slice(0, colon);
  if (prefix !== "label" && prefix !== "caption") return false;
  return figureName.startsWith("fig:") && suffix(figureName) === suffix(labelName);
}

/** Whether one slot sits `below` another, directly or through a chain. */
function belowChain(layout: ResolvedLayout, from: string, target: string): boolean {
  const seen = new Set<string>();
  for (let next: string | undefined = layout.slots[from]?.below?.slot; next; next = layout.slots[next]?.below?.slot) {
    if (next === target) return true;
    if (seen.has(next)) return false;
    seen.add(next);
  }
  return false;
}

/** Whether a pair is an intended overlap: below flow, or a label/caption describing its figure. */
function intended(layout: ResolvedLayout, a: Occupied, b: Occupied): boolean {
  if (belowChain(layout, a.name, b.name) || belowChain(layout, b.name, a.name)) return true;
  if (b.role === "figure" && describesFigure(a.name, a.role, b.name)) return true;
  if (a.role === "figure" && describesFigure(b.name, b.role, a.name)) return true;
  return false;
}

/**
 * The slide's overlap warnings: one `FOLIO-SHP-001` per pair of boxes that
 * cover each other, where an agent placed at least one of them.
 *
 * @param where - deck and slide id.
 * @param pack - the slide's pack.
 * @param layoutName - the slide's layout name.
 * @param layout - the resolved layout (overrides laid over it).
 * @param props - the slide's props, with aliases applied.
 * @param at - the time of the check (ISO).
 * @returns one warning per unintended overlap; the pack's own layouts, a
 *   slot flowing `below` another, and a label or caption on the figure it
 *   describes are never reported.
 */
export function slideOverlapWarnings(where: { deck: string; slide: string }, pack: Pack, layoutName: string, layout: ResolvedLayout, props: Record<string, unknown>, at: string): FolioWarning[] {
  const base = pack.layouts[layoutName]?.slots ?? {};
  const over = overridesOf(props);
  const overSlots: Record<string, unknown> = over && typeof over === "object" && !Array.isArray(over) ? (((over as { slots?: unknown }).slots as Record<string, unknown>) ?? {}) : {};
  const agentPlaced = (name: string): boolean => {
    if (!(name in base)) return true;
    const o = overSlots[name];
    return !!o && typeof o === "object" && !Array.isArray(o) && (o as { box?: unknown }).box !== undefined;
  };

  const occupied: Occupied[] = [];
  for (const [name, slot] of Object.entries(layout.slots)) {
    if (!draws(props[name])) continue;
    occupied.push({ name, role: slot.role, box: slot.box, placed: agentPlaced(name) });
  }

  const out: FolioWarning[] = [];
  for (let i = 0; i < occupied.length; i += 1) {
    for (let j = i + 1; j < occupied.length; j += 1) {
      const a = occupied[i]!;
      const b = occupied[j]!;
      if (!a.placed && !b.placed) continue;
      if (intended(layout, a, b)) continue;
      const hit = boxesOverlap(a.box, b.box);
      if (!hit) continue;
      const primary = a.placed && b.placed ? [a.name, b.name].sort()[0]! : a.placed ? a.name : b.name;
      const other = primary === a.name ? b.name : a.name;
      const subject = [a.name, b.name].sort().join("|");
      out.push(makeWarning("FOLIO-SHP-001", { ...where, slot: primary }, { a: primary, b: other, dx: round1(hit.dx), dy: round1(hit.dy) }, { at, subject, fix: { description: `Move or resize ${primary} or ${other} so their boxes do not overlap.`, applicability: "review" } }));
    }
  }
  return out;
}
