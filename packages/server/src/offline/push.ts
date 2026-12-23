/**
 * Sending a copy's edits back to the deck they came from (spec/live/offline.md).
 * A slide the host has not changed since takes the edit; one changed on both
 * sides keeps the host's version, and the edited one is added right after it
 * as a new slide. Nothing on the host is ever overwritten or removed once it
 * has moved on. The marks are written after every step, so a link that drops
 * half way resumes without sending anything twice.
 */
import { existsSync, readFileSync } from "node:fs";
import { basename, isAbsolute, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathCandidates, type SlideSpec } from "@folio/core";
import { DeckStore } from "../deckstore.js";
import { copyDir, countEdits, editsOf, readMarks, writeMarks, type CopyEdits, type CopyMarks } from "./copies.js";
import { Host, HostRefused } from "./host.js";

/** What a push did, by the host's slide ids. */
export interface PushReport {
  token: string;
  title: string;
  sent: string[];
  added: string[];
  removed: string[];
  /** Slides changed on both sides: the host's slide and the new one holding the version edited here. */
  copied: { slide: string; copy: string }[];
  moved: boolean;
  /** Slides that could not be sent, each with the reason; they stay in the copy. */
  left: { slide: string; reason: string }[];
}

/** One push: the copy, its marks and the host's present state. */
interface Push {
  host: Host;
  root: string;
  token: string;
  store: DeckStore;
  marks: CopyMarks;
  /** The host's revision of each slide. */
  there: Map<string, string>;
  hostOrder: string[];
  files: Set<string>;
  /** The host's id of a slide added here. */
  placed: Map<string, string>;
  report: PushReport;
}

/** Every string of a value replaced through a map. */
function replaceStrings(value: unknown, map: ReadonlyMap<string, string>): unknown {
  if (typeof value === "string") return map.get(value) ?? value;
  if (Array.isArray(value)) return value.map((v) => replaceStrings(v, map));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceStrings(v, map)]));
  return value;
}

/** The slide with every picture the host lacks uploaded and named by its path there. */
async function carryPictures(p: Push, spec: SlideSpec): Promise<SlideSpec> {
  const renamed = new Map<string, string>();
  for (const ref of pathCandidates(spec.elements)) {
    if (isAbsolute(ref) || ref.includes("..") || p.files.has(ref) || !/\.(png|jpe?g|svg|gif|webp)$/i.test(ref) || !existsSync(join(p.store.dir, ref))) continue;
    const res = await p.host.send(`${p.token}/figures`, { method: "POST", headers: { "x-file-name": encodeURIComponent(basename(ref)) }, body: new Uint8Array(readFileSync(join(p.store.dir, ref))) });
    renamed.set(ref, ((await res.json()) as { path: string }).path);
  }
  return renamed.size ? (replaceStrings(spec, renamed) as SlideSpec) : spec;
}

/** The host's id of the nearest slide before one of the copy's, null at the start. */
function follows(p: Push, id: string): string | null {
  const order = p.store.slideIds();
  for (let i = order.indexOf(id) - 1; i >= 0; i--) {
    const there = p.placed.get(order[i]!) ?? order[i]!;
    if (p.hostOrder.includes(there)) return there;
  }
  return null;
}

/** Add a slide of the copy to the host after another, or first; returns its new id there. */
async function paste(p: Push, spec: SlideSpec, after: string | null): Promise<string> {
  const { ids } = await p.host.json<{ ids: string[] }>("POST", `${p.token}/slides/paste`, { slides: [spec], after });
  const id = ids[0]!;
  const first = p.hostOrder[0];
  if (after === null && first) await p.host.json("POST", `${p.token}/order`, { ids: [id], before: first });
  p.hostOrder.splice(after === null ? 0 : p.hostOrder.indexOf(after) + 1, 0, id);
  return id;
}

function mark(p: Push, id: string, local: string, remote: string | null): void {
  p.marks.slides[id] = { local, remote };
  writeMarks(p.root, p.token, p.marks);
}

/** Whether the host still has the revision an edit was made on; when it takes the edit, the new revision, else null. */
async function replaceSlide(p: Push, id: string, spec: SlideSpec): Promise<string | null> {
  const from = p.marks.slides[id]!.remote;
  if (from === null || p.there.get(id) !== from) return null;
  try {
    const ops = [{ op: "replace", path: "/elements", value: spec.elements }, { op: "replace", path: "/root", value: spec.root }];
    return (await p.host.json<{ rev: string }>("PATCH", `${p.token}/slides/${id}`, ops, { "if-match": `"${from}"` })).rev;
  } catch (error) {
    if (error instanceof HostRefused && error.status === 409) return null;
    throw error;
  }
}

/** Send one edited slide. */
async function sendEdited(p: Push, id: string): Promise<void> {
  const record = p.store.readSlide(id);
  if (!record?.spec) return void p.report.left.push({ slide: id, reason: record?.error ?? "unreadable" });
  const spec = await carryPictures(p, record.spec);
  const taken = await replaceSlide(p, id, spec);
  if (taken) {
    mark(p, id, record.rev, taken);
    return void p.report.sent.push(id);
  }
  const theirs = p.there.has(id) ? await p.host.slide(p.token, id) : null;
  if (theirs?.spec && isDeepStrictEqual(theirs.spec, spec)) return mark(p, id, record.rev, theirs.rev);
  const copy = await paste(p, spec, theirs ? id : follows(p, id));
  // The copy still holds this version while the host's slide has another: null until the next pull brings the host's in.
  mark(p, id, record.rev, null);
  p.report.copied.push({ slide: id, copy });
}

/** Send one slide made here. */
async function sendAdded(p: Push, id: string): Promise<void> {
  const record = p.store.readSlide(id);
  if (!record?.spec) return void p.report.left.push({ slide: id, reason: record?.error ?? "unreadable" });
  const made = await paste(p, await carryPictures(p, record.spec), follows(p, id));
  p.placed.set(id, made);
  p.report.added.push(made);
  mark(p, id, record.rev, null);
}

/** Archive on the host the slides archived here, but for those it changed since. */
async function sendRemoved(p: Push, ids: string[]): Promise<void> {
  for (const id of ids) {
    if (p.there.has(id) && p.there.get(id) === p.marks.slides[id]!.remote) {
      await p.host.json("POST", `${p.token}/slides/archive`, { ids: [id] });
      p.hostOrder = p.hostOrder.filter((x) => x !== id);
      p.report.removed.push(id);
    }
    delete p.marks.slides[id];
    writeMarks(p.root, p.token, p.marks);
  }
}

/** Put the host's slides in the copy's order, unless the host's order changed too. */
async function sendOrder(p: Push, hostWas: string[]): Promise<void> {
  const known = (list: string[], other: string[]) => list.filter((id) => other.includes(id));
  if (known(hostWas, p.marks.order).join() !== known(p.marks.order, hostWas).join()) return;
  const want = p.store.slideIds().map((id) => p.placed.get(id) ?? id).filter((id) => p.hostOrder.includes(id));
  for (let i = want.length - 1; i > 0; i--) {
    if (p.hostOrder.indexOf(want[i - 1]!) < p.hostOrder.indexOf(want[i]!)) continue;
    p.hostOrder = (await p.host.json<{ order: string[] }>("POST", `${p.token}/order`, { ids: [want[i - 1]], before: want[i] })).order;
    p.report.moved = true;
  }
}

/** Run one slide's step; a refusal leaves that slide in the copy and the rest go on. */
async function step(p: Push, slide: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    if (!(error instanceof HostRefused)) throw error;
    p.report.left.push({ slide, reason: error.message });
  }
}

async function sendAll(p: Push, edits: CopyEdits): Promise<void> {
  const hostWas = [...p.hostOrder];
  for (const id of edits.edited) await step(p, id, () => sendEdited(p, id));
  for (const id of p.store.slideIds().filter((id) => edits.added.includes(id))) await step(p, id, () => sendAdded(p, id));
  await step(p, edits.removed.join(", "), () => sendRemoved(p, edits.removed));
  if (edits.moved) await step(p, "order", () => sendOrder(p, hostWas));
  p.marks.order = p.store.slideIds();
  writeMarks(p.root, p.token, p.marks);
}

/**
 * Send a copy's edits to the host.
 *
 * @param host - the server the copy came from.
 * @param root - the copies' workspace.
 * @param token - the deck.
 * @returns what was done, or null when the copy holds no edits. Throws `HostGone` when the link drops; what was sent stays marked.
 */
export async function pushCopy(host: Host, root: string, token: string): Promise<PushReport | null> {
  const store = new DeckStore(copyDir(root, token));
  const marks = readMarks(root, token);
  const edits = editsOf(store, marks);
  if (!countEdits(edits)) return null;
  const manifest = await host.manifest(token);
  const { files } = await host.json<{ files: string[] }>("GET", `${token}/figures`);
  const report: PushReport = { token, title: manifest.title, sent: [], added: [], removed: [], copied: [], moved: false, left: [] };
  const order = manifest.slides.map((s) => s.id);
  await sendAll({ host, root, token, store, marks, there: new Map(manifest.slides.map((s) => [s.id, s.rev])), hostOrder: order, files: new Set(files), placed: new Map(), report }, edits);
  return report;
}
