/**
 * `folio slide rm|move|dup|list`: the editor rail's own actions (archive, reorder,
 * duplicate) from the CLI, through the same `DeckStore` methods the server routes
 * call, so a running server and open browsers see the change live.
 */
import { parseArgs } from "node:util";
import { summarize, type FolioSeverity, type FolioWarning, parseLinkTarget, parseMarkup, resolveOverrides, slideRoot, type Pack, type SlideSpec } from "@folio/core";
import { loadConfig, manifestEntry, FolioApp, findWorkspace, recordDeckWrite, type DeckStore } from "@folio/server";
import { openDeck } from "./deckcmds.js";

/** The slide right after `after` in the current order, or null when `after` is last or missing. */
function landingAfter(store: DeckStore, after: string, moving: string[]): string | null {
  const rest = store.slideIds().filter((id) => !moving.includes(id));
  const at = rest.indexOf(after);
  if (at < 0) throw new Error(`no such slide ${after}`);
  return at + 1 < rest.length ? rest[at + 1]! : null;
}

const RM_USAGE = "usage: folio slide rm <deck> <id>[,<id>...] [--worker NAME] [--json]";

/** `folio slide rm <deck> <id>[,<id>...]`: archive the slides (never delete). */
export async function slideRmCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { worker: { type: "string" }, json: { type: "boolean" } } });
  if (!positionals[0] || !positionals[1]) throw new Error(RM_USAGE);
  const { store } = openDeck(positionals[0]);
  const ids = positionals[1].split(",");
  const worker = values.worker ?? "cli";
  const archived = await recordDeckWrite(store, worker, ["slide rm"], () => store.archiveSlides(ids, worker));
  const missing = ids.filter((id) => !archived.includes(id));
  if (values.json) process.stdout.write(`${JSON.stringify({ archived, missing })}\n`);
  else {
    process.stdout.write(`archived ${archived.join(", ") || "none"}\n`);
    if (missing.length) process.stderr.write(`not found: ${missing.join(", ")}\n`);
  }
  return missing.length ? 2 : 0;
}

const MOVE_USAGE = "usage: folio slide move <deck> <id> (--to N | --after ID | --before ID) [--worker NAME] [--json]";

/** `folio slide move <deck> <id> --to N | --after ID | --before ID`. */
export async function slideMoveCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { to: { type: "string" }, after: { type: "string" }, before: { type: "string" }, worker: { type: "string" }, json: { type: "boolean" } } });
  const [deckRef, id] = positionals;
  if (!deckRef || !id) throw new Error(MOVE_USAGE);
  if ([values.to, values.after, values.before].filter((v) => v !== undefined).length !== 1) throw new Error(MOVE_USAGE);
  const { store } = openDeck(deckRef);
  if (!store.slideIds().includes(id)) throw new Error(`no such slide ${id}`);
  const worker = values.worker ?? "cli";
  const order = values.to !== undefined
    ? await recordDeckWrite(store, worker, ["slide move"], () => store.reorder(id, Number(values.to), worker))
    : await recordDeckWrite(store, worker, ["slide move"], () => store.moveSlides([id], values.before !== undefined ? values.before : landingAfter(store, values.after!, [id]), worker));
  if (!order) {
    process.stderr.write(`409 the landing slide is gone or is the slide being moved\n`);
    return 3;
  }
  process.stdout.write(values.json ? `${JSON.stringify({ order })}\n` : `${id} moved; order: ${order.join(", ")}\n`);
  return 0;
}

const DUP_USAGE = "usage: folio slide dup <deck> <id> [--after ID] [--worker NAME] [--json]";

/** `folio slide dup <deck> <id> [--after ID]`: duplicate right after itself, then optionally move. */
export async function slideDupCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { after: { type: "string" }, worker: { type: "string" }, json: { type: "boolean" } } });
  const [deckRef, id] = positionals;
  if (!deckRef || !id) throw new Error(DUP_USAGE);
  const { store } = openDeck(deckRef);
  const worker = values.worker ?? "cli";
  const sourceId = id;
  const made = await recordDeckWrite(store, worker, ["slide dup"], () => store.duplicateSlide(sourceId, worker));
  if (!made) throw new Error(`no valid slide ${id} in ${deckRef}`);
  if (values.after !== undefined && values.after !== id) {
    const after = values.after;
    await recordDeckWrite(store, worker, ["slide move"], () => store.moveSlides([made.id], landingAfter(store, after, [made.id]), worker));
  }
  process.stdout.write(values.json ? `${JSON.stringify(made)}\n` : `${made.id} rev ${made.rev}\n`);
  return 0;
}

const LIST_USAGE = "usage: folio slide list <deck> [--json]";

/** Active findings by severity, as `status` and the report summary count them. */
function severityCounts(warnings: FolioWarning[]): Record<FolioSeverity, number> {
  const { error, warning, note } = summarize(warnings);
  return { error, warning, note };
}

/** The counts in words: "1 error, 2 warnings, 1 note", or "0 warnings". */
function countsText(counts: Record<FolioSeverity, number>): string {
  const parts = (["error", "warning", "note"] as const).filter((level) => counts[level] > 0).map((level) => `${counts[level]} ${level}${counts[level] === 1 ? "" : "s"}`);
  return parts.length ? parts.join(", ") : "0 warnings";
}

/** `folio slide list <deck>`: id, layout, title text, links and findings by severity, in presentation order. */
export async function slideListCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { json: { type: "boolean" } } });
  if (!positionals[0]) throw new Error(LIST_USAGE);
  const app = new FolioApp(loadConfig(findWorkspace(positionals[0])));
  try {
    const store = app.workspace.findDeck(positionals[0]);
    if (!store) throw new Error(`no deck at ${positionals[0]}; decks live under ${app.config.decksDir}`);
    const pack = app.workspace.packOf(store)?.pack;
    const active = app.warnings.deckWarnings(store).filter((w) => w.state !== "absent");
    const rows = store.slideIds().map((id) => {
      const record = store.readSlide(id)!;
      const entry = manifestEntry(record);
      return { id, layout: entry.layout, title: entry.title, links: slideLinks(record, pack), counts: severityCounts(active.filter((w) => w.location.slide === id)) };
    });
    if (values.json) process.stdout.write(`${JSON.stringify(rows)}\n`);
    else for (const r of rows) {
      const links = r.links.length ? `  -> ${r.links.map((l) => `${l.slot} ${l.target}`).join(", ")}` : "";
      process.stdout.write(`${r.id}  ${r.layout ?? "(unreadable)"}  ${JSON.stringify(r.title)}  ${countsText(r.counts)}${links}\n`);
    }
    return 0;
  } finally {
    await app.close();
  }
}

/** A slide's links, whole-slot and inline, each `{slot, target}` in slot order. */
function slideLinks(record: { spec: SlideSpec | null }, pack: Pack | undefined): { slot: string; target: string }[] {
  if (!record.spec || !pack) return [];
  const root = slideRoot(record.spec);
  if (!root) return [];
  const layout = resolveOverrides(pack, root.layout, root.props.overrides).layout ?? pack.layouts[root.layout];
  if (!layout) return [];
  const out: { slot: string; target: string }[] = [];
  for (const [name, slot] of Object.entries(layout.slots)) {
    if (slot.link) out.push({ slot: name, target: slot.link });
    const value = root.props[name];
    if (typeof value !== "string") continue;
    const runs = parseMarkup(value);
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i]!;
      if (!run.link || !parseLinkTarget(run.link)) continue;
      out.push({ slot: name, target: run.link });
      // One link may span several runs (a subscript or bold inside its text); count the group once.
      while (i + 1 < runs.length && runs[i + 1]!.link === run.link) i++;
    }
  }
  return out;
}
