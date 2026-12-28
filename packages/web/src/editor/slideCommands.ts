/**
 * What the rail's menu and key bindings do to the selected slides: cut,
 * copy, paste, duplicate and delete. Delete archives (the files move to
 * `slides/.archive/<date>/`), so it can be undone by hand; cut copies then
 * archives, so nothing is erased either. Copied slides are kept in the
 * browser's storage, so every tab of the workspace pastes them, and also put
 * on the system clipboard as JSON and, for other programs, as pictures
 * (clipOffer.ts).
 */
import type { SlideSpec } from "@folio/core";
import { api } from "../api";
import { boot } from "../boot";
import type { DeckStore } from "./deckState";
import { markCopied } from "./elementCommands";
import { offerSlides } from "./clipOffer";
import { addPages, namedPages } from "./pages";
import { selectedIds } from "./railSelection";

const SLIDE_CLIP_KEY = "folio.slide-clip";

/** Copied slides and the pack they were made in. */
interface SlideClip { template: string; specs: SlideSpec[] }

/** The copied slides, read from the browser's storage so every tab of the workspace pastes them. */
function slideClip(): SlideClip | null {
  try {
    return JSON.parse(localStorage.getItem(SLIDE_CLIP_KEY) ?? "null") as SlideClip | null;
  } catch {
    return null;
  }
}

export const slidesLabel = (n: number): string => (n === 1 ? "1 slide" : `${n} slides`);

const template = (): string => boot.deck?.template ?? "";

/** The specs of some slides, loading any not yet loaded. */
async function specsOf(store: DeckStore, ids: string[]): Promise<SlideSpec[]> {
  await Promise.all(ids.map((id) => store.ensure(id)));
  return ids.flatMap((id) => store.get().slides[id]?.spec ?? []);
}

/** Put slides after another as new ones and select them. */
function insert(store: DeckStore, specs: SlideSpec[], after: string | null, verb: string): void {
  addPages(store, specs, after);
  store.notify(`${verb} ${slidesLabel(specs.length)}`);
}

/** Copy some slides into the clipboard, without notifying. */
async function copyIds(store: DeckStore, ids: string[]): Promise<SlideSpec[]> {
  const specs = await specsOf(store, ids);
  if (!specs.length) return specs;
  const slides = ids.flatMap((id) => (store.get().slides[id]?.spec ? [{ id, spec: store.get().slides[id]!.spec! }] : []));
  const clip: SlideClip = { template: template(), specs };
  try {
    localStorage.setItem(SLIDE_CLIP_KEY, JSON.stringify(clip));
  } catch {
    store.notify("Copy failed: the browser's storage is full or switched off", "error");
    return [];
  }
  markCopied("slides");
  offerSlides(store.get().token, store.get().pack ?? boot.pack ?? null, slides, JSON.stringify({ folio: "slides", template: clip.template, slides: specs }, null, 2));
  return specs;
}

/** Copy the selected slides. */
export async function copySlides(store: DeckStore): Promise<void> {
  const specs = await copyIds(store, selectedIds(store.get()));
  if (specs.length) store.notify(`Copied ${slidesLabel(specs.length)}`);
}

/** Copy the selected slides, then archive them in one request: nothing is erased. */
export async function cutSlides(store: DeckStore): Promise<void> {
  const ids = selectedIds(store.get());
  const specs = await copyIds(store, ids);
  if (!specs.length) return;
  try {
    const done = await api.archiveMany(store.get().token, await namedPages(store, ids));
    store.notify(`Cut ${slidesLabel(done.archived.length)}`);
  } catch (error) {
    store.notify(`Cut failed: ${(error as Error).message}`, "error");
  }
}

/** Whether there is anything to paste into this deck. */
export const canPaste = (): boolean => {
  const clip = slideClip();
  return clip !== null && clip.template === template();
};

/** Paste the copied slides after the current slide. */
export async function pasteSlides(store: DeckStore): Promise<void> {
  const clip = slideClip();
  if (!clip) return store.notify("Nothing copied yet: select slides and press Copy first.", "error");
  if (clip.template !== template()) return store.notify(`The copied slides use ${clip.template}; this deck uses ${template()}.`, "error");
  insert(store, clip.specs, store.get().current, "Pasted");
}

/** Copy and paste the selected slides in one step, right after the last of them. */
export async function duplicateSlides(store: DeckStore): Promise<void> {
  const ids = selectedIds(store.get());
  const specs = await specsOf(store, ids);
  if (specs.length) insert(store, specs, ids[ids.length - 1]!, "Duplicated");
}

/** Archive the selected slides. */
export async function deleteSlides(store: DeckStore): Promise<void> {
  const ids = selectedIds(store.get());
  if (!ids.length) return;
  try {
    const done = await api.archiveMany(store.get().token, await namedPages(store, ids));
    store.notify(`Moved ${slidesLabel(done.archived.length)} to the archive`);
  } catch (error) {
    store.notify(`Delete failed: ${(error as Error).message}`, "error");
  }
}
