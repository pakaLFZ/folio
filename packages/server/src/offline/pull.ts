/**
 * Keeping a deck's copy as new as the deck: the slides that changed on the
 * host are read one by one and written into the copy with their marks, with
 * the pictures they name. A slide edited here is never touched. Hook output
 * drawn since the last whole copy is not carried (spec/live/offline.md).
 */
import { existsSync, rmSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { pathCandidates, revisionOf, type SlideSpec } from "@folio/core";
import { DeckStore } from "../deckstore.js";
import { atomicWrite, formatJson } from "../fsutil.js";
import { copyDir, countEdits, editsOf, hasCopy, readMarks, writeMarks, type CopyMarks } from "./copies.js";
import { Host, HostRefused } from "./host.js";

/** Write a slide of the host into the copy and mark it. */
function writeSlide(store: DeckStore, marks: CopyMarks, id: string, spec: SlideSpec, rev: string): void {
  const text = formatJson(spec);
  atomicWrite(join(store.slidesDir, `${id}.json`), text);
  marks.slides[id] = { local: revisionOf(text), remote: rev };
}

/** Bring in the pictures a slide names that the copy lacks; one the host refuses is left out. */
async function bringPictures(host: Host, token: string, dir: string, spec: SlideSpec): Promise<void> {
  for (const ref of pathCandidates(spec.elements)) {
    if (isAbsolute(ref) || ref.includes("..") || !/\.(png|jpe?g|svg|gif|webp)$/i.test(ref) || existsSync(join(dir, ref))) continue;
    try {
      const res = await host.send(`${token}/files/${ref.split("/").map(encodeURIComponent).join("/")}`);
      atomicWrite(join(dir, ref), new Uint8Array(await res.arrayBuffer()));
    } catch (error) {
      if (!(error instanceof HostRefused)) throw error;
    }
  }
}

/** The copy's `deck.json` with the host's title and order. */
function writeDeck(store: DeckStore, title: string, order: string[]): void {
  if (store.deck.title === title && store.deck.order.join() === order.join()) return;
  atomicWrite(join(store.dir, "deck.json"), formatJson({ ...store.deck, title, order }));
}

/**
 * Bring the host's changes into a copy that holds no edits.
 *
 * @param host - the server the copy came from.
 * @param root - the copies' workspace.
 * @param token - the deck.
 * @param pictures - whether the pictures the slides name are brought in too.
 * @returns how many slides were brought in or taken out.
 */
export async function pullCopy(host: Host, root: string, token: string, pictures = true): Promise<number> {
  const store = new DeckStore(copyDir(root, token));
  const marks = readMarks(root, token);
  const manifest = await host.manifest(token);
  const stale = manifest.slides.filter((s) => marks.slides[s.id]?.remote !== s.rev);
  const fresh: { id: string; rev: string; spec: SlideSpec }[] = [];
  for (const { id } of stale) {
    const record = await host.slide(token, id);
    if (!record.spec) continue;
    if (pictures) await bringPictures(host, token, store.dir, record.spec);
    fresh.push({ id, rev: record.rev, spec: record.spec });
  }
  // An edit made here while the host was being read wins: look again right before writing.
  if (countEdits(editsOf(new DeckStore(store.dir), marks))) return 0;
  for (const s of fresh) writeSlide(store, marks, s.id, s.spec, s.rev);
  const order = manifest.slides.map((s) => s.id);
  const gone = Object.keys(marks.slides).filter((id) => !order.includes(id));
  for (const id of gone) {
    rmSync(join(store.slidesDir, `${id}.json`), { force: true });
    delete marks.slides[id];
  }
  writeDeck(store, manifest.title, order);
  marks.order = order;
  if (fresh.length || gone.length) writeMarks(root, token, marks);
  return fresh.length + gone.length;
}

/**
 * Note a slide the host has just saved in its copy, so the copy is current at
 * once; a copy that was not at the revision the save started from is left for the next pull.
 *
 * @param from - the revision the save was made on.
 */
export function noteSaved(root: string, token: string, id: string, from: string | null, saved: { rev: string; spec: SlideSpec }): void {
  if (!hasCopy(root, token)) return;
  const store = new DeckStore(copyDir(root, token));
  const marks = readMarks(root, token);
  const mark = marks.slides[id];
  if (!mark || mark.remote !== from || store.readSlide(id)?.rev !== mark.local) return;
  writeSlide(store, marks, id, saved.spec, saved.rev);
  writeMarks(root, token, marks);
}
