/**
 * The deck's own part of the outbox (spec/live/outbox.md): pages added, pages
 * moved, and edits of a page the server does not have yet. Each is shown at
 * once (`pages.ts`) and sent in order when the server can be reached.
 */
import { moveSlides, type PatchOp, type SlideSpec } from "@folio/core";
import { ApiError, call } from "../api";
import type { ManifestEntry, SlideRecord } from "../boot";

interface Item {
  key: string;
  deck: string;
  at: string;
  tried?: boolean;
  refused?: string;
}

export interface QueuedPages extends Item {
  kind: "pages";
  /** The ids the pages go by until the server has named them. */
  temps: string[];
  specs: SlideSpec[];
  after: string | null;
  /** The slides the deck had: one it did not have, where these belong, may be these. */
  seen: string[];
}

export interface QueuedMove extends Item {
  kind: "move";
  ids: string[];
  before: string | null;
}

export interface QueuedEdit extends Item {
  kind: "edit";
  slide: string;
  ops: PatchOp[];
}

export type PageItem = QueuedPages | QueuedMove | QueuedEdit;
/** What the server answers each with. */
export interface PageAnswer {
  ids?: string[];
  order?: string[];
  record?: SlideRecord;
}

const EDIT_TRIES = 3;
const PREFIX = "new-";

/** Whether an id is a page's own until the server names it. */
export const isNew = (id: string | null | undefined): boolean => !!id?.startsWith(PREFIX);
export const newId = (): string => `${PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const isPageItem = (q: { kind: string }): q is PageItem => q.kind === "pages" || q.kind === "move" || q.kind === "edit";
export const layoutOf = (spec: SlideSpec): string | null => spec.elements[spec.root]?.type ?? null;

/**
 * The slides a send without an answer made after all: new to the deck, side by
 * side among the new ones right after `after`, with these layouts.
 */
export function madeAlready(slides: Pick<ManifestEntry, "id" | "layout">[], q: Pick<QueuedPages, "specs" | "after" | "seen">): string[] | null {
  const fresh = (i: number) => !!slides[i] && !q.seen.includes(slides[i].id);
  const from = q.after === null ? slides.length - q.specs.length : slides.findIndex((s) => s.id === q.after) + 1;
  for (let at = Math.max(0, from); fresh(at); at++) {
    if (q.specs.every((spec, i) => fresh(at + i) && slides[at + i]!.layout === layoutOf(spec))) return q.specs.map((_, i) => slides[at + i]!.id);
  }
  return null;
}

/** What a send that got no answer did, or null when it has to be sent again (a move or an edit always can). */
export async function pageArrived(q: PageItem): Promise<PageAnswer | null> {
  if (q.kind !== "pages") return null;
  const ids = madeAlready((await call<{ slides: ManifestEntry[] }>(`${q.deck}/manifest`)).slides, q);
  return ids && { ids };
}

/** Send an edit against the slide as the server has it now: until it lands nobody else has seen the page. */
async function sendEdit(q: QueuedEdit): Promise<PageAnswer> {
  const path = `${q.deck}/slides/${q.slide}`;
  for (let left = EDIT_TRIES; ; left--) {
    const { rev } = await call<SlideRecord>(path);
    try {
      const saved = await call<{ rev: string; spec: SlideSpec }>(path, { method: "PATCH", json: q.ops, headers: { "if-match": `"${rev}"` } });
      return { record: { id: q.slide, rev: saved.rev, spec: saved.spec, error: null } };
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 409) || left <= 1) throw error;
    }
  }
}

export function postPage(q: PageItem): Promise<PageAnswer> {
  if (q.kind === "pages") return call(`${q.deck}/slides/paste`, { method: "POST", json: { slides: q.specs, after: q.after } });
  if (q.kind === "move") return call(`${q.deck}/order`, { method: "POST", json: { ids: q.ids, before: q.before } });
  return sendEdit(q);
}

/** An item with the pages the server has named under those names; what it made is no news to the others. */
export function renamed<T extends { kind: string }>(q: T, names: Map<string, string>): T {
  if (!names.size) return q;
  const name = (id: string) => names.get(id) ?? id;
  const maybe = (id: string | null) => (id === null ? null : name(id));
  const item = q as { kind: string } as PageItem | { kind: "create"; slide: string };
  if (item.kind === "pages") return { ...item, after: maybe(item.after), seen: [...new Set([...item.seen, ...names.values()])] } as unknown as T;
  if (item.kind === "move") return { ...item, ids: item.ids.map(name), before: maybe(item.before) } as unknown as T;
  return item.kind === "edit" || item.kind === "create" ? ({ ...item, slide: name(item.slide) } as unknown as T) : q;
}

/** What is left when an item is given up: without the pages it would have made, nothing said or done to them stands. */
export function without<T extends { key: string; kind: string }>(all: T[], gone: T): T[] {
  const lost = gone.kind === "pages" ? new Set((gone as unknown as QueuedPages).temps) : new Set<string>();
  return all.flatMap((q) => {
    if (q.key === gone.key) return [];
    if (!lost.size) return [q];
    if (q.kind === "edit" || q.kind === "create") return lost.has((q as unknown as { slide: string }).slide) ? [] : [q];
    if (q.kind === "pages" && lost.has((q as unknown as QueuedPages).after ?? "")) return [{ ...q, after: (gone as unknown as QueuedPages).after }];
    if (q.kind !== "move") return [q];
    const move = q as unknown as QueuedMove;
    const ids = move.ids.filter((id) => !lost.has(id));
    return ids.length && !lost.has(move.before ?? "") ? [{ ...q, ids }] : [];
  });
}

/** An order with a move made in it; as it was when the landing slide is gone. */
export const moved = (order: string[], q: Pick<QueuedMove, "ids" | "before">): string[] => moveSlides(order, q.ids, q.before) ?? order;
