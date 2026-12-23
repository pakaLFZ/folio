/**
 * The deck's pages as the user has them: the server's list with what waits in
 * the outbox done to it (`pageSends.ts`). A page added shows at once under an
 * id of its own and takes the server's when that comes, keeping its place on
 * the screen (`keyOf`) and whatever was typed on it meanwhile.
 */
import { applySlidePatch, insertSlides, type SlideSpec } from "@folio/core";
import { boot, type ManifestEntry, type SlideRecord } from "../boot";
import { Outbox, outbox } from "../comments/outbox";
import type { DeckState, DeckStore } from "./deckState";
import { isNew, isPageItem, layoutOf, moved, newId, type PageAnswer, type PageItem, type QueuedMove, type QueuedPages } from "./pageSends";
import { selectSlides } from "./railSelection";

/** Where pages wait: the outbox; in a saved copy, which takes its pages itself, a queue of its own that lasts as long as the page. */
export const pageBox: Outbox = boot.source?.kind === "offline" ? new Outbox("folio-pages", null) : outbox;

/** How long what the server did for this page stands against older news from the stream, in ms. */
const NEWS_MS = 2000;

/** Something the server has done, which a list it sent before does not show yet: slides made after another, or a move. */
type Fresh = { made: ManifestEntry[]; after: string | null } | Pick<QueuedMove, "ids" | "before">;

/** A list with something done to it that it may already show. */
function redone(list: ManifestEntry[], fresh: Fresh): ManifestEntry[] {
  const known = new Map(list.map((e) => [e.id, e]));
  const order = [...known.keys()];
  if (!("made" in fresh)) return moved(order, fresh).map((id) => known.get(id)!);
  const lacking = fresh.made.filter((e) => !known.has(e.id));
  lacking.forEach((e) => known.set(e.id, e));
  return lacking.length ? insertSlides(order, lacking.map((e) => e.id), fresh.after).map((id) => known.get(id)!) : list;
}

const sameOrder = (a: ManifestEntry[], b: ManifestEntry[]) => a.length === b.length && a.every((e, i) => e.id === b[i]!.id);

const entryOf = (id: string, spec: SlideSpec): ManifestEntry => ({ id, rev: "", layout: layoutOf(spec), title: "", error: null });

export class Pages {
  /** The slides this page had made: never hidden as someone else's news. */
  private readonly made = new Set<string>();
  private readonly keys = new Map<string, string>();
  private fresh: Fresh[] = [];
  private last: { raw: ManifestEntry[]; items: unknown; shown: ManifestEntry[] } | null = null;

  /**
   * @param raw - the list as the server last gave it.
   * @param box - where pages wait; null where nothing is ever added.
   */
  constructor(private readonly token: string, public raw: ManifestEntry[], readonly box: Outbox | null = null) {}

  private waiting(): PageItem[] {
    return (this.box?.get() ?? []).filter((q): q is PageItem => isPageItem(q) && q.deck === this.token);
  }

  /** What a page is called on the screen for as long as it is there, whatever the server names it. */
  keyOf = (id: string): string => this.keys.get(id) ?? id;

  /** The server gave its list: what it shows of what it did for this page needs no more holding. */
  told(raw: ManifestEntry[]): void {
    this.raw = raw;
    this.fresh = this.fresh.filter((f) => !sameOrder(redone(raw, f), raw));
  }

  /** Hold on to what the server just did, against news that is older. */
  hold(fresh: Fresh): void {
    this.fresh = [...this.fresh, fresh];
    this.last = null;
  }

  /** A slide was archived: it is not held as one just made. */
  gone(id: string): void {
    for (const f of this.fresh) if ("made" in f) f.made = f.made.filter((e) => e.id !== id);
    this.last = null;
  }

  /** Stop holding: the server's list is what it is. */
  release(fresh: Fresh): void {
    this.fresh = this.fresh.filter((f) => f !== fresh);
    this.last = null;
  }

  /** The list with what waits done to it. While a send is out, slides it may have made are not shown twice. */
  shown(): ManifestEntry[] {
    const items = this.box?.get();
    if (this.last?.raw === this.raw && this.last.items === items) return this.last.shown;
    const waiting = this.waiting().filter((q) => q.kind !== "edit");
    const base = this.fresh.reduce(redone, this.raw);
    const shown = waiting.length ? this.arranged(base, waiting) : base;
    this.last = { raw: this.raw, items, shown };
    return shown;
  }

  private arranged(base: ManifestEntry[], waiting: PageItem[]): ManifestEntry[] {
    const out = waiting.filter((q): q is QueuedPages => q.kind === "pages" && !!q.tried);
    const entries = new Map(base.filter((e) => this.made.has(e.id) || out.every((q) => q.seen.includes(e.id))).map((e) => [e.id, e]));
    let order = [...entries.keys()];
    for (const q of waiting) {
      if (q.kind === "move") order = moved(order, q);
      if (q.kind !== "pages") continue;
      q.temps.forEach((id, i) => entries.set(id, entryOf(id, q.specs[i]!)));
      order = insertSlides(order, q.temps, q.after);
    }
    return order.map((id) => entries.get(id)!);
  }

  /** Whether an edit of a slide has to wait its turn: the server does not have the page, or not yet all that was typed on it. */
  waits = (id: string): boolean => isNew(id) || this.waiting().some((q) => q.kind === "edit" && q.slide === id);

  /** A slide with the edits that wait for it. */
  withEdits(record: SlideRecord): SlideRecord {
    return this.waiting().reduce((r, q) => {
      const next = q.kind === "edit" && q.slide === r.id && r.spec ? applySlidePatch(r.spec, q.ops) : null;
      return next?.ok ? { ...r, spec: next.spec } : r;
    }, record);
  }

  /** A state with its pages as they now stand; the same state when nothing differs. */
  over(state: DeckState): DeckState {
    const manifest = this.shown();
    const lacking = this.waiting().flatMap((q) => (q.kind === "pages" ? q.temps.flatMap((id, i) => (state.slides[id] ? [] : [this.withEdits({ id, rev: "", spec: q.specs[i]!, error: null })])) : []));
    if (manifest === state.manifest && !lacking.length) return state;
    return { ...state, manifest, slides: lacking.length ? { ...state.slides, ...Object.fromEntries(lacking.map((r) => [r.id, r])) } : state.slides };
  }

  /** The server has made pages: their names, their places in its list, and the state under those names. */
  named(state: DeckState, q: QueuedPages, ids: string[]): DeckState {
    const names = new Map(q.temps.map((temp, i) => [temp, ids[i] ?? temp]));
    names.forEach((id, temp) => (this.made.add(id), this.keys.set(id, this.keyOf(temp))));
    const known = new Map(this.raw.map((e) => [e.id, e]));
    // The stream may have told of the slides but not yet of their places, and lists them at the end meanwhile.
    ids.forEach((id, i) => known.has(id) || known.set(id, entryOf(id, q.specs[i]!)));
    this.raw = insertSlides(this.raw.map((e) => e.id), ids, q.after).map((id) => known.get(id)!);
    const name = (id: string) => names.get(id) ?? id;
    const maybe = (id: string | null) => (id === null ? null : name(id));
    const slides = { ...state.slides };
    names.forEach((id, temp) => {
      const mine = slides[temp];
      delete slides[temp];
      if (mine) slides[id] = { ...mine, id, rev: this.waits(id) ? "" : (known.get(id)?.rev ?? "") };
    });
    const overflow = Object.fromEntries(Object.entries(state.overflow).map(([id, v]) => [name(id), v]));
    return this.over({ ...state, slides, overflow, current: maybe(state.current), selection: { ids: state.selection.ids.map(name), anchor: maybe(state.selection.anchor), head: maybe(state.selection.head) } });
  }
}

/** What the server's answer to an item changes on the page. */
function done(store: DeckStore, q: PageItem, answer: PageAnswer): void {
  const { pages } = store;
  if (q.kind !== "edit") {
    const fresh: Fresh = q.kind === "move" ? q : { after: q.after, made: (answer.ids ?? []).map((id, i) => entryOf(id, q.specs[i]!)) };
    pages.hold(fresh);
    setTimeout(() => (pages.release(fresh), store.set((s) => pages.over(s))), NEWS_MS);
  }
  if (q.kind === "pages" && answer.ids) return store.set((s) => pages.named(s, q, answer.ids!));
  if (q.kind === "move" && answer.order) {
    const known = new Map(pages.raw.map((e) => [e.id, e]));
    if (answer.order.every((id) => known.has(id))) pages.raw = answer.order.map((id) => known.get(id)!);
  }
  const { record } = answer;
  store.set((s) => pages.over(record ? { ...s, slides: { ...s.slides, [record.id]: pages.withEdits(record) } } : s));
}

const FAILED = { pages: "New page not made", move: "Move failed", edit: "Edit not saved" } as const;

/** The server refused an item: what it showed goes, and the user is told why. */
function refused(store: DeckStore, q: PageItem, why: string): void {
  store.set((s) => {
    const next = store.pages.over(s);
    if (q.kind !== "pages" || !q.temps.includes(s.current ?? "")) return next;
    const current = next.manifest.some((e) => e.id === q.after) ? q.after : (next.manifest[0]?.id ?? null);
    return { ...next, current, selectedSlot: null };
  });
  if (q.kind === "edit") void store.resync();
  store.notify(`${FAILED[q.kind]}: ${why}`, "error");
}

/** Keep a deck in step with what waits for it. Returns a function that stops. */
export function followPages(store: DeckStore): () => void {
  const { box } = store.pages;
  if (!box) return () => {};
  const mine = (q: { kind: string; deck: string }): q is PageItem => isPageItem(q) && q.deck === store.get().token;
  const offs = [
    box.onDone((q, answer) => mine(q) && done(store, q, answer as PageAnswer)),
    box.onRefused((q, why) => mine(q) && refused(store, q, why)),
    box.subscribe(() => store.pages.over(store.get()) !== store.get() && store.set((s) => store.pages.over(s))),
  ];
  return () => offs.forEach((off) => off());
}

/**
 * Add pages after a slide and select them, at once.
 *
 * @param specs - the pages, in order.
 * @param after - the slide they follow; at the end when null.
 */
export function addPages(store: DeckStore, specs: SlideSpec[], after: string | null): void {
  const temps = specs.map(newId);
  const { pages } = store;
  pages.box!.add({ kind: "pages", deck: store.get().token, temps, specs, after, seen: pages.raw.map((e) => e.id) });
  store.set((s) => selectSlides(pages.over(s), temps));
}

/** Move slides, in deck order, in front of another (the end when null), at once. */
export function movePages(store: DeckStore, ids: string[], before: string | null): void {
  store.pages.box!.add({ kind: "move", deck: store.get().token, ids, before });
}

/** Slides under the names the server knows them by, once it has made them all. */
export function namedPages(store: DeckStore, ids: string[]): Promise<string[]> {
  const box = store.pages.box;
  const now = () => ids.map((id) => box?.nameOf(id) ?? id);
  if (!box || !now().some(isNew)) return Promise.resolve(now());
  return new Promise((resolve) => {
    const off = box.subscribe(() => now().some(isNew) || (off(), resolve(now())));
  });
}
