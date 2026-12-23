/**
 * The deck editor's state: manifest, loaded slides, live events applied as
 * patches, edits saved with the revision they were made on, and conflicts kept
 * with both versions so nothing typed is lost.
 */
import { useSyncExternalStore } from "react";
import { applySlidePatch, setSlotOp, slotPointer, type MeasuredSlot, type Pack, type PatchOp, type SlideSpec, type StreamMessage } from "@folio/core";
import { api, ApiError } from "../api";
import type { ManifestEntry, SlideRecord } from "../boot";
import type { RailSelection } from "./railSelection";
import type { ShapeContent } from "./shapeModel";
import type { BlockNext } from "./blockModel";
import type { Outbox } from "../comments/outbox";
import { Pages } from "./pages";
import { picturesOf } from "./stateSync";
import type { TextLook } from "./textBoxModel";
import type { NoticeMessage, NoticeTone } from "../ui/notice";

export type EditorMode = "edit" | "view" | "review";

/** The mode a URL names; the retired `comment` (and anything unknown) is Edit. */
export function modeFromUrl(value: string | null): EditorMode {
  return value === "view" || value === "review" ? value : "edit";
}

/** How the open slide is drawn in a mode: Review draws it read-only, as View does. */
export function slideModeOf(mode: EditorMode): "edit" | "view" {
  return mode === "edit" ? "edit" : "view";
}

export interface Conflict {
  slot: string;
  /** The part of the slot the edit wrote, as a JSON Pointer below it (a table cell, `/rows/0/1`); empty for the whole slot. */
  path?: string;
  mine: unknown;
  theirs: SlideRecord;
}

/**
 * The value at a JSON Pointer below a slot's value.
 *
 * @param value - the slot's value.
 * @param path - e.g. `/rows/0/1`; empty for the value itself.
 * @returns the value there, or null when there is none.
 */
export function valueAt(value: unknown, path = ""): unknown {
  let at: unknown = value;
  for (const token of path ? path.slice(1).split("/") : []) {
    if (!at || typeof at !== "object") return null;
    at = (at as Record<string, unknown>)[token.replace(/~1/g, "/").replace(/~0/g, "~")];
  }
  return at ?? null;
}

/** The op that writes an edit: the whole slot, or a `replace` of the part at `path` below it. */
function editOp(spec: SlideSpec, slot: string, value: unknown, path = ""): PatchOp {
  return path ? { op: "replace", path: slotPointer(spec, slot) + path, value } : setSlotOp(spec, slot, value);
}

export interface DeckState {
  token: string;
  title: string;
  manifest: ManifestEntry[];
  slides: Record<string, SlideRecord>;
  current: string | null;
  mode: EditorMode;
  /** The deck's `pageNumbers` setting: true, false, or an override object. */
  pageNumbers?: boolean | { position?: string; inset?: [number, number]; style?: string; format?: string };
  selectedSlot: string | null;
  /** The slides selected in the rail; see railSelection.ts. */
  selection: RailSelection;
  overflow: Record<string, Record<string, MeasuredSlot>>;
  /** Why a slide failed to render, at the revision it failed on. */
  renderErrors?: Record<string, { rev: string; message: string }>;
  conflicts: Record<string, Conflict>;
  connected: boolean;
  notice: NoticeMessage | null;
  /** The deck's pack as last fetched after a pack change; absent until then (the boot pack holds). */
  pack?: Pack;
  /** Whether the Shape tool is on; a drag on the slide then draws `shapeNext`. */
  shapeTool?: boolean;
  /** The kind and options the next shape is drawn with. */
  shapeNext?: ShapeContent;
  /** Whether the Text tool is on; a drag on the slide then draws a text box with `textNext`. */
  textTool?: boolean;
  /** The look the next text box is drawn with. */
  textNext?: TextLook;
  /** The next shape or text box is drawn final rather than as a draft. */
  nextFinal?: boolean;
  /** The block style the Text tool draws with instead of a plain text box; absent or null for a text box. */
  blockNext?: BlockNext | null;
  /** The slide in view as a box being dragged or nudged would leave it, drawn until the write lands (boxPreview.ts). */
  preview?: { id: string; spec: SlideSpec } | null;
  /** The content version of each deck file that changed while open, so a figure or a table reads it again. */
  files?: Record<string, string>;
}

type Updater = (s: DeckState) => DeckState;

export class DeckStore {
  private state: DeckState;
  private readonly subs = new Set<() => void>();
  private readonly loading = new Map<string, Promise<void>>();
  private readonly editStart = new Map<string, { rev: string; value: unknown }>();
  private readonly commits = new Map<string, Promise<void>>();
  /** Bumped by a beginEdit and by a commit for a slot, so a beginEdit in flight can tell its reply is stale. */
  private readonly beginSeq = new Map<string, number>();

  /** The deck's pages: the server's list, and what waits to be done to it. */
  readonly pages: Pages;

  /** @param box - where new pages and moves wait to be sent; without one the deck only follows the server. */
  constructor(initial: DeckState, box: Outbox | null = null) {
    this.pages = new Pages(initial.token, initial.manifest, box);
    this.state = this.pages.over(initial);
  }

  /** The list to show for the one the server gave. */
  private place(raw: ManifestEntry[]): ManifestEntry[] {
    this.pages.told(raw);
    return this.pages.shown();
  }

  get = (): DeckState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };

  /** Replace the state through an updater and notify subscribers. */
  set(update: Updater): void {
    this.state = update(this.state);
    this.subs.forEach((fn) => fn());
  }

  /** Show a transient notice at the foot of the window; `ms` overrides how long it stays. */
  notify(text: string, tone: NoticeTone = "ok", ms?: number): void {
    this.set((s) => ({ ...s, notice: { text, at: Date.now(), tone, ...(ms ? { ms } : {}) } }));
  }

  /**
   * Make sure a slide's spec is loaded.
   *
   * @param id - the slide id.
   * @returns once the slide is loaded, joining a load already under way. A
   *   slide that changed again while it was being read is read again, until it
   *   is at the manifest's revision or the server has nothing newer.
   */
  ensure(id: string): Promise<void> {
    const entry = this.state.manifest.find((m) => m.id === id);
    const have = this.state.slides[id];
    if (have && (!entry || have.rev === entry.rev)) return Promise.resolve();
    const pending = this.loading.get(id);
    if (pending) return pending;
    const load = this.read(id).finally(() => this.loading.delete(id));
    this.loading.set(id, load);
    return load;
  }

  private async read(id: string, last?: string): Promise<void> {
    const record = this.pages.withEdits(await api.slide(this.state.token, id));
    this.set((s) => ({ ...s, slides: { ...s.slides, [id]: record } }));
    const wanted = this.state.manifest.find((m) => m.id === id)?.rev;
    if (wanted && wanted !== record.rev && record.rev !== last) await this.read(id, record.rev);
  }

  /** Re-read the manifest, every loaded slide whose revision moved, and every picture: which ones changed meanwhile is not known. */
  async resync(): Promise<void> {
    await this.moveTo(await api.manifest(this.state.token));
    this.picturesUnknown();
  }

  /** Take the deck as the server has it: the order, the title and every loaded slide at its revision. */
  async moveTo(now: { title: string; slides: ManifestEntry[] }): Promise<void> {
    this.set((s) => ({ ...s, manifest: this.place(now.slides), title: now.title }));
    await Promise.all(now.slides.filter((e) => this.state.slides[e.id] && this.state.slides[e.id]!.rev !== e.rev).map((e) => this.ensure(e.id)));
  }

  /** A picture has other bytes than the page last drew: draw it from a new address. */
  pictureChanged(path: string, tag: string): void {
    this.applyFile(path, `t${tag.replace(/[^a-z0-9]/gi, "")}`);
  }

  /** Draw every picture of the loaded slides from a new address; one that did not change is answered from the server's validator. */
  private picturesUnknown(): void {
    const stamp = `s${Date.now().toString(36)}`;
    const paths = Object.keys(this.state.slides).flatMap((id) => picturesOf(this.state, id));
    if (paths.length) this.set((s) => ({ ...s, files: { ...s.files, ...Object.fromEntries(paths.map((path) => [path, stamp])) } }));
  }

  /** Fetch the deck's pack again, after a layout was added or changed. */
  async refreshPack(): Promise<void> {
    const { pack } = await api.deckPack(this.state.token);
    this.set((s) => ({ ...s, pack }));
  }

  /**
   * Apply one live message.
   *
   * @param message - a stream message for this deck.
   */
  apply(message: StreamMessage): void {
    const data = message.data as Record<string, unknown>;
    if (message.type === "pack") void this.refreshPack();
    if (message.type === "resync" || message.type === "pack") void this.resync();
    else if (message.type === "order") this.applyOrder(data.order as string[], data.title as string, data.pageNumbers as DeckState["pageNumbers"]);
    else if (message.type === "slide") this.applySlide(data as never);
    else if (message.type === "file") this.applyFile(String(data.path), typeof data.v === "string" ? data.v : null);
  }

  /**
   * A deck file changed: it takes its new content version; a gone one takes a
   * version no cached copy has. Comment files are versioned like every other
   * deck file, so a comment asset read through `fileUrl` can never be served
   * stale from the browser cache.
   */
  private applyFile(path: string, version: string | null): void {
    if (this.state.files?.[path] === version) return;
    this.set((s) => ({ ...s, files: { ...s.files, [path]: version ?? `gone-${Date.now().toString(36)}` } }));
  }

  private applyOrder(order: string[], title: string, pageNumbers?: DeckState["pageNumbers"]): void {
    const known = new Map(this.pages.raw.map((e) => [e.id, e]));
    if (order.some((id) => !known.has(id))) return void this.resync();
    this.set((s) => ({ ...s, title, pageNumbers: pageNumbers === undefined ? s.pageNumbers : pageNumbers, manifest: this.place(order.map((id) => known.get(id)!)) }));
  }

  private applySlide(change: { id: string; rev: string; baseRev: string | null; patch: PatchOp[] | null; removed: boolean; entry: ManifestEntry | null }): void {
    if (change.removed) {
      this.set((s) => {
        const at = s.manifest.findIndex((e) => e.id === change.id);
        this.pages.gone(change.id);
        const manifest = this.place(this.pages.raw.filter((e) => e.id !== change.id));
        const wasCurrent = s.current === change.id;
        const current = wasCurrent ? (manifest[Math.min(at, manifest.length - 1)]?.id ?? null) : s.current;
        const { [change.id]: _slide, ...slides } = s.slides;
        const { [change.id]: _conflict, ...conflicts } = s.conflicts;
        let renderErrors = s.renderErrors;
        if (renderErrors) {
          const { [change.id]: _error, ...rest } = renderErrors;
          renderErrors = rest;
        }
        return {
          ...s,
          manifest,
          current,
          slides,
          conflicts,
          renderErrors,
          selectedSlot: wasCurrent ? null : s.selectedSlot,
          selection: {
            ids: s.selection.ids.filter((id) => id !== change.id),
            anchor: s.selection.anchor === change.id ? null : s.selection.anchor,
            head: s.selection.head === change.id ? null : s.selection.head,
          },
        };
      });
      return;
    }
    const entry = change.entry!;
    const { raw } = this.pages;
    const exists = raw.some((e) => e.id === change.id);
    this.set((s) => ({ ...s, manifest: this.place(exists ? raw.map((e) => (e.id === change.id ? entry : e)) : [...raw, entry]) }));
    const local = this.state.slides[change.id];
    if (!local) return;
    if (local.rev === change.rev) return;
    if (local.spec && change.patch && local.rev === change.baseRev) {
      const next = applySlidePatch(local.spec, change.patch);
      if (next.ok) return void this.set((s) => ({ ...s, slides: { ...s.slides, [change.id]: { id: change.id, rev: change.rev, spec: next.spec, error: null } } }));
    }
    void this.ensure(change.id);
  }

  /**
   * Remember the revision and value a slot had when typing began, from the
   * server's latest slide rather than the local one: a slot may still show an
   * earlier revision while a write of our own (a Keep-mine resolution, an undo)
   * is in flight, and recording that stale value would later read as a worker's
   * change to the slot and raise a false conflict card.
   *
   * @param id - the slide id.
   * @param slot - the slot being edited.
   */
  async beginEdit(id: string, slot: string): Promise<void> {
    const key = `${id}/${slot}`;
    const seq = (this.beginSeq.get(key) ?? 0) + 1;
    this.beginSeq.set(key, seq);
    const revAtIssue = this.state.slides[id]?.rev;
    try {
      if (this.pages.waits(id)) throw new Error("the page as it is here is all there is of it");
      const record = await api.slide(this.state.token, id);
      // A commit for this slot started, or the record's rev moved, while the
      // fetch was in flight: the fetched rev is older than what we now hold,
      // so recording it as editStart would make the next commit patch against
      // a stale revision and raise a false conflict. Discard it.
      if (this.beginSeq.get(key) !== seq || this.state.slides[id]?.rev !== revAtIssue) return;
      if (record.spec) this.editStart.set(key, { rev: record.rev, value: record.spec.elements[record.spec.root]?.props[slot] ?? null });
    } catch {
      if (this.beginSeq.get(key) !== seq) return;
      const local = this.state.slides[id];
      if (local?.spec) this.editStart.set(key, { rev: local.rev, value: local.spec.elements[local.spec.root]?.props[slot] ?? null });
    }
  }

  /**
   * Save one slot, against the revision the edit started from. If the slide
   * moved meanwhile but this slot did not, the edit is re-applied on the newer
   * revision; if this slot moved too, both versions are kept as a conflict.
   *
   * @param id - the slide id.
   * @param slot - the slot name.
   * @param value - the new markup (or a code block's value), or null to clear the slot.
   * @param path - a part of the slot to replace instead of the whole (a table cell, `/rows/0/1`).
   */
  async commit(id: string, slot: string, value: unknown, path = ""): Promise<void> {
    const key = `${id}/${slot}`;
    // Invalidate any beginEdit still in flight for this slot: a commit starting
    // now means that beginEdit's fetched revision is already stale.
    this.beginSeq.set(key, (this.beginSeq.get(key) ?? 0) + 1);
    const previous = this.commits.get(key) ?? Promise.resolve();
    const next = previous.then(() => this.commitNow(id, slot, value, path));
    this.commits.set(key, next);
    try { await next; } finally { if (this.commits.get(key) === next) this.commits.delete(key); }
  }

  private async commitNow(called: string, slot: string, value: unknown, path: string): Promise<void> {
    // The server may have named the page since it was typed on.
    const id = this.pages.box?.nameOf(called) ?? called;
    const record = this.state.slides[id];
    if (!record?.spec) return;
    const current = record.spec.elements[record.spec.root]?.props[slot] ?? null;
    if (JSON.stringify(valueAt(current, path)) === JSON.stringify(value ?? null)) return;
    const start = this.editStart.get(`${id}/${slot}`) ?? { rev: record.rev, value: current };
    this.editStart.delete(`${id}/${slot}`);
    await this.patch(id, [editOp(record.spec, slot, value, path)], start.rev, { slot, path, mine: value ?? "", base: valueAt(start.value, path) });
  }

  /** Apply the deck's shared server history. */
  async historyStep(direction: "undo" | "redo"): Promise<void> {
    try {
      await api.history(this.state.token, direction);
      await this.resync();
    } catch (error) {
      // A refusal (409) means a worker changed a file the entry touched;
      // surface why instead of leaving the key press silent. "Nothing to
      // undo" shares the status code but is not a refusal, so it stays quiet.
      if (error instanceof ApiError && error.status === 409 && !String(error.problem.detail ?? "").includes("nothing to")) {
        this.notify(`${direction} refused: the slide changed while you worked.`, "error");
      }
    }
  }

  /** Text gives its uncommitted browser edits precedence, then uses deck history. */
  async historySlot(id: string, slot: string, direction: "undo" | "redo"): Promise<void> {
    await this.commits.get(`${id}/${slot}`);
    await this.historyStep(direction);
  }

  /**
   * Save an edit of a slide: it shows at once and gives way to the server's
   * answer, so a slow link never holds it up. A failed one is taken back.
   *
   * @returns the saved slide; throws as the request does.
   */
  async save(id: string, ops: PatchOp[], rev: string): Promise<SlideRecord> {
    if (this.pages.waits(id)) return this.saveLater(this.pages.box!.nameOf(id), ops);
    const before = this.state.slides[id];
    const ahead = before?.spec && before.rev === rev ? applySlidePatch(before.spec, ops) : null;
    if (before && ahead?.ok) this.set((s) => ({ ...s, slides: { ...s.slides, [id]: { ...before, spec: ahead.spec } } }));
    try {
      const saved = await api.patch(this.state.token, id, ops, rev);
      const record: SlideRecord = { id, rev: saved.rev, spec: saved.spec, error: null };
      this.set((s) => ({ ...s, slides: { ...s.slides, [id]: record } }));
      return record;
    } catch (error) {
      if (before && ahead?.ok && this.state.slides[id]?.spec === ahead.spec) this.set((s) => ({ ...s, slides: { ...s.slides, [id]: before } }));
      throw error;
    }
  }

  /** Edit a page the server does not have yet: it shows at once and is sent after the page. */
  private saveLater(id: string, ops: PatchOp[]): SlideRecord {
    const before = this.state.slides[id];
    const next = before?.spec ? applySlidePatch(before.spec, ops) : null;
    if (!before || !next?.ok) throw new Error("the page is gone");
    const record = { ...before, spec: next.spec };
    this.set((s) => ({ ...s, slides: { ...s.slides, [id]: record } }));
    this.pages.box!.add({ kind: "edit", deck: this.state.token, slide: id, ops });
    return record;
  }

  /**
   * Send a patch and record the result.
   *
   * @param conflictInfo - what to keep when the revision has moved.
   */
  async patch(id: string, ops: PatchOp[], rev: string, conflictInfo?: { slot: string; path?: string; mine: unknown; base?: unknown }): Promise<void> {
    try {
      await this.save(id, ops, rev);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && conflictInfo) {
        const theirs = error.problem.current as SlideRecord;
        const theirValue = valueAt(theirs.spec?.elements[theirs.spec.root]?.props[conflictInfo.slot], conflictInfo.path);
        if (theirs.spec && JSON.stringify(theirValue) === JSON.stringify(conflictInfo.base ?? null)) return this.patch(id, ops, theirs.rev);
        this.set((s) => ({ ...s, conflicts: { ...s.conflicts, [id]: { ...conflictInfo, theirs } }, slides: { ...s.slides, [id]: theirs } }));
        this.notify(`Slide ${id} was changed by someone else while you typed; choose a version.`, "error");
      } else this.notify(`Save failed: ${(error as Error).message}`, "error");
    }
  }

  /**
   * Settle a conflict.
   *
   * @param id - the slide id.
   * @param keep - `mine` re-applies the user's text on the newer revision.
   */
  async resolveConflict(id: string, keep: "mine" | "theirs"): Promise<void> {
    const conflict = this.state.conflicts[id];
    if (!conflict) return;
    this.set((s) => {
      const { [id]: _gone, ...rest } = s.conflicts;
      return { ...s, conflicts: rest };
    });
    if (keep === "mine" && conflict.theirs.spec) await this.patch(id, [editOp(conflict.theirs.spec, conflict.slot, conflict.mine, conflict.path)], conflict.theirs.rev);
  }

  /** Record that a slide threw while rendering, at a revision. */
  renderFailed(id: string, rev: string, message: string): void {
    const before = this.state.renderErrors?.[id];
    if (before?.rev === rev && before.message === message) return;
    this.set((s) => ({ ...s, renderErrors: { ...s.renderErrors, [id]: { rev, message } } }));
  }

  /** Record a live measurement of one slot of a slide. */
  measured(id: string, m: MeasuredSlot): void {
    const before = this.state.overflow[id]?.[m.slot];
    if (before && before.lines === m.lines && Math.abs(before.overPt - m.overPt) < 0.5 && Math.abs((before.boxPt ?? 0) - (m.boxPt ?? 0)) < 0.5 && JSON.stringify(before.table) === JSON.stringify(m.table) && JSON.stringify(before.lineTexts) === JSON.stringify(m.lineTexts)) return;
    this.set((s) => ({ ...s, overflow: { ...s.overflow, [id]: { ...s.overflow[id], [m.slot]: m } } }));
  }
}

/**
 * Subscribe a component to the store.
 *
 * @param store - the deck store.
 * @returns the current state.
 */
export function useDeck(store: DeckStore): DeckState {
  return useSyncExternalStore(store.subscribe, store.get);
}
