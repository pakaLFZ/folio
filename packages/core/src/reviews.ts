/**
 * Reviews, pure part: a review is a comment whose first message is an
 * agent's (`kind: "review"`). Its text cites pages as `@<slide id>`
 * (`@s012`); this file finds those cites, resolves them to page numbers by
 * the deck order, reports the ids that name no slide, picks the review's
 * anchor slide, and splits the text into plain parts and cites for drawing.
 */
import type { FolioComment } from "./comments.js";

/** A cited page: the slide id and its 1-based place in the deck order. */
export interface PageCite {
  slide: string;
  page: number;
}

/** A piece of a message: plain text, or a cite of a slide in the deck. */
export type CitePart = { text: string } | { cite: PageCite; raw: string };

/** `@` after the start or a character that is not a word character, then an id. */
const CITE = /(^|[^A-Za-z0-9_@])@([A-Za-z0-9][A-Za-z0-9_-]*)/g;
/** An id shaped like a slide id: `s` and digits. */
const SLIDE_SHAPED = /^s\d+$/;

/** Whether a comment is a review. */
export function isReview(comment: Pick<FolioComment, "kind">): boolean {
  return comment.kind === "review";
}

/**
 * Every `@id` token in a text, with where it starts and ends.
 *
 * @param text - a message.
 * @returns tokens in order; a trailing `-` or `_` is not part of the id.
 */
function citeTokens(text: string): { id: string; start: number; end: number }[] {
  const out: { id: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(CITE)) {
    const id = m[2]!.replace(/[-_]+$/, "");
    const start = m.index! + m[1]!.length;
    out.push({ id, start, end: start + 1 + id.length });
  }
  return out;
}

/**
 * The page cites of a text.
 *
 * @param text - a review message.
 * @param order - the deck's slide ids in presentation order.
 * @returns `cites`: each slide of the deck the text cites, once, in the order
 *   first cited, with its page number; `unknown`: each slide-shaped id
 *   (`s` and digits) that is not in the deck, once. Any other `@word` is
 *   plain text and in neither list.
 */
export function parseCites(text: string, order: readonly string[]): { cites: PageCite[]; unknown: string[] } {
  const cites: PageCite[] = [];
  const unknown: string[] = [];
  for (const { id } of citeTokens(text)) {
    const index = order.indexOf(id);
    if (index >= 0 && !cites.some((c) => c.slide === id)) cites.push({ slide: id, page: index + 1 });
    if (index < 0 && SLIDE_SHAPED.test(id) && !unknown.includes(id)) unknown.push(id);
  }
  return { cites, unknown };
}

/**
 * A text split into plain parts and cites, to draw cites as page chips.
 *
 * @param text - a message.
 * @param order - the deck's slide ids in presentation order.
 * @returns parts in order whose plain texts and raw cites join back to `text`;
 *   a token that names no slide of the deck stays inside a plain part.
 */
export function citeParts(text: string, order: readonly string[]): CitePart[] {
  return citePartsByPage(text, Object.fromEntries(order.map((id, i) => [id, i + 1])));
}

/**
 * A text split into plain parts and cites, by a page table instead of the
 * deck order (the board knows a row's cited pages, not the whole order).
 *
 * @param text - a message.
 * @param pages - page numbers by slide id; an id not in it stays plain text.
 * @returns parts as `citeParts` gives them.
 */
export function citePartsByPage(text: string, pages: Readonly<Record<string, number>>): CitePart[] {
  const parts: CitePart[] = [];
  let at = 0;
  for (const t of citeTokens(text)) {
    const page = Object.hasOwn(pages, t.id) ? pages[t.id] : undefined;
    if (page === undefined) continue;
    if (t.start > at) parts.push({ text: text.slice(at, t.start) });
    parts.push({ cite: { slide: t.id, page }, raw: text.slice(t.start, t.end) });
    at = t.end;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/**
 * The slide a review is anchored on.
 *
 * @param text - the review's first message.
 * @param order - the deck's slide ids in presentation order.
 * @param slide - the slide asked for, if any; it wins.
 * @returns the slide asked for, else the first cited slide, else the deck's
 *   first slide, or null for a deck without slides.
 */
export function reviewAnchor(text: string, order: readonly string[], slide?: string | null): string | null {
  return slide || parseCites(text, order).cites[0]?.slide || order[0] || null;
}

/**
 * The refusal for cites that name no slide.
 *
 * @param unknown - the ids, from `parseCites`.
 * @param order - the deck's slide ids.
 * @returns e.g. `unknown slide cites: @s099 (the deck has s001..s012)`.
 */
export function unknownCitesMessage(unknown: readonly string[], order: readonly string[]): string {
  const has = order.length ? `the deck has ${order.length > 2 ? `${order[0]}..${order.at(-1)}` : order.join(", ")}` : "the deck has no slides";
  return `unknown slide cites: ${unknown.map((id) => `@${id}`).join(", ")} (${has})`;
}
