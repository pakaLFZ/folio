/**
 * `folio slot rm|restore|list`: remove a slot of the slide's layout from one
 * slide, put it back, or list the slide's slots with the removed ones marked
 * (spec/slides/overrides.md, "Removing a slot").
 */
import { parseArgs } from "node:util";
import { removedSlots, slideLayout, slideRoot, slotRemove, slotRestore } from "@folio/core";
import { openDeck, splitSlideRef } from "./deckcmds.js";
import { writeShape } from "./shapecmd.js";

const RM_USAGE = "usage: folio slot rm <deck>/<id> <slot> [--rev R] [--worker W] [--json]";
const RESTORE_USAGE = "usage: folio slot restore <deck>/<id> <slot> [--rev R] [--worker W] [--json]";
const LIST_USAGE = "usage: folio slot list <deck>/<id> [--json]";
const USAGE = `${RM_USAGE}\n       ${RESTORE_USAGE}\n       ${LIST_USAGE}`;

/** `folio slot rm|restore|list ...` */
export async function slotCommand(args: string[]): Promise<number> {
  const [sub, ...rest] = args;
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { rev: { type: "string" }, worker: { type: "string" }, json: { type: "boolean" } } });
  if (sub === "rm" || sub === "restore") {
    if (positionals.length < 2) throw new Error(sub === "rm" ? RM_USAGE : RESTORE_USAGE);
    const edit = sub === "rm" ? slotRemove : slotRestore;
    return writeShape(positionals[0]!, values, `slot ${sub}`, (spec, pack) => edit(spec, pack, positionals[1]!));
  }
  if (sub !== "list" || !positionals[0]) throw new Error(USAGE);
  return listSlots(positionals[0], values.json);
}

/** One line per slot of the layout and per slot the slide adds, `removed` where the slide has removed it. */
function listSlots(ref: string, json: boolean | undefined): number {
  const { deck, slide } = splitSlideRef(ref);
  const { workspace, store } = openDeck(deck);
  const pack = workspace.packOf(store)?.pack;
  const record = store.readSlide(slide);
  const root = record?.spec ? slideRoot(record.spec) : null;
  if (!pack || !root || !pack.layouts[root.layout]) throw new Error(`no valid slide ${slide} in ${deck}`);
  const layout = slideLayout(pack, root.layout, root.props)!;
  const rows: { slot: string; role: string; box: number[]; removed: boolean }[] = [];
  for (const [name, slot] of Object.entries(layout.slots)) rows.push({ slot: name, role: slot.role, box: slot.box, removed: false });
  for (const name of removedSlots(pack, root.layout, root.props)) {
    const base = pack.layouts[root.layout]!.slots[name]!;
    rows.push({ slot: name, role: base.role, box: base.box, removed: true });
  }
  if (json) process.stdout.write(`${JSON.stringify({ id: slide, rev: record!.rev, slots: rows })}\n`);
  else for (const r of rows) process.stdout.write(`${r.slot}  ${r.role}  [${r.box.join(", ")}]${r.removed ? `  removed (folio slot restore ${ref} ${r.slot})` : ""}\n`);
  return 0;
}
