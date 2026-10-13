/**
 * Box edits with undo and redo (spec/slides/drawing.md, "Layout slots as
 * boxes"): every move, resize, nudge or reset of a box goes through the
 * shapes' revision-checked writes, and what it changed is kept per slide, so
 * Ctrl+Z puts the box back and Ctrl+Y (or Ctrl+Shift+Z) does it again, each
 * as one write. An edit is recorded when its patch is built, in the order of
 * the write queue, and an undo picks its edit in that same queue, so a key
 * pressed while an edit is still on its way undoes that edit, not the one
 * before it. Text keeps its own history inside the slot.
 */
import { applySlidePatch, type PatchOp, type SlideSpec } from "@folio/core";
import type { DeckStore } from "./deckState";
import { geometryOf, restoreOps, type Geometry } from "./slotBoxes";
import { writeShape } from "./shapeWrites";

interface Entry {
  id: string;
  name: string;
  before: Geometry;
  after: Geometry;
}

const LIMIT = 50;
const histories = new WeakMap<DeckStore, { undo: Entry[]; redo: Entry[] }>();
const same = (a: Geometry, b: Geometry) => JSON.stringify(a) === JSON.stringify(b);

function historyOf(store: DeckStore) {
  const found = histories.get(store) ?? { undo: [], redo: [] };
  histories.set(store, found);
  return found;
}

function geometryNow(store: DeckStore, id: string, name: string): Geometry | null {
  const spec = store.get().slides[id]?.spec;
  return spec ? geometryOf(spec, name) : null;
}

/** The geometry a patch leaves, or null when it does not apply. */
function geometryAfter(spec: SlideSpec, ops: PatchOp[], name: string): Geometry | null {
  const next = applySlidePatch(spec, ops);
  return next.ok ? geometryOf(next.spec, name) : null;
}

/** Take an entry off a stack it may be on. */
function drop(stack: Entry[], entry: Entry): void {
  const at = stack.indexOf(entry);
  if (at >= 0) stack.splice(at, 1);
}

/**
 * Write a box edit and remember it for undo.
 *
 * @param build - the patch, from the slide as it then stands.
 */
export async function writeBox(store: DeckStore, id: string, name: string, build: (spec: SlideSpec) => PatchOp[]): Promise<void> {
  const history = historyOf(store);
  let entry: Entry | null = null;
  await writeShape(store, id, name, (spec) => {
    const ops = build(spec);
    const [before, after] = [geometryOf(spec, name), geometryAfter(spec, ops, name)];
    if (entry) drop(history.undo, entry);
    entry = after && !same(before, after) ? { id, name, before, after } : null;
    if (!entry) return ops;
    history.undo.push(entry);
    if (history.undo.length > LIMIT) history.undo.shift();
    history.redo.length = 0;
    return ops;
  });
  const now = geometryNow(store, id, name);
  if (entry && !(now && same(now, (entry as Entry).after))) drop(history.undo, entry);
}

/**
 * Undo or redo the last box edit on a slide, after every edit already queued.
 *
 * @returns once it is written, or there was none.
 */
export async function stepBox(store: DeckStore, id: string, direction: "undo" | "redo"): Promise<void> {
  const history = historyOf(store);
  const [from, to] = direction === "undo" ? [history.undo, history.redo] : [history.redo, history.undo];
  await writeShape(store, id, "", () => []);
  const at = from.map((e) => e.id).lastIndexOf(id);
  if (at < 0) return;
  const entry = from.splice(at, 1)[0]!;
  const target = direction === "undo" ? entry.before : entry.after;
  to.push(entry);
  await writeShape(store, id, entry.name, (spec) => restoreOps(spec, entry.name, target));
  const now = geometryNow(store, id, entry.name);
  if (now && same(now, target)) return;
  drop(to, entry);
  from.push(entry);
}
