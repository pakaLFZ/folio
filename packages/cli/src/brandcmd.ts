/**
 * `folio brand <deck> [PATH=VALUE ...] [--clear PATH]... [--clear-all]`:
 * read, set and clear a deck's brand override of its pack. With no edit it
 * prints the resolved override; an edit is one revision-checked write, refused
 * naming every bad path when the pack's own keys do not accept the result.
 */
import { parseArgs } from "node:util";
import { brandEntries, brandWriteProblem, editBrand, formatBrandProblem, resolveBrand } from "@folio/core";
import { recordDeckWrite } from "@folio/server";
import { openDeck } from "./deckcmds.js";

const USAGE = "usage: folio brand <deck> [PATH=JSON ...] [--clear PATH]... [--clear-all] [--rev REV] [--worker NAME] [--json]";

/** `colors.magenta=#003366` as a path and a value; a value that is not JSON is a string. */
function parseAssignment(text: string): [string, unknown] {
  const at = text.indexOf("=");
  if (at <= 0) throw new Error(`expected PATH=VALUE, got ${text}\n${USAGE}`);
  const raw = text.slice(at + 1);
  try {
    return [text.slice(0, at), JSON.parse(raw)];
  } catch {
    return [text.slice(0, at), raw];
  }
}

/** Print the deck's brand as `path = value` lines, or as JSON. */
function printBrand(brand: unknown, json: boolean | undefined, extra: Record<string, unknown> = {}): void {
  const entries = brandEntries(brand);
  if (json) return void process.stdout.write(`${JSON.stringify({ ...extra, brand: brand ?? {}, entries })}\n`);
  if (!entries.length) process.stdout.write("no brand overrides: the deck follows its pack\n");
  for (const e of entries) process.stdout.write(`${e.path} = ${JSON.stringify(e.value)}\n`);
}

/** `folio brand <deck> ...` */
export async function brandCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { clear: { type: "string", multiple: true }, "clear-all": { type: "boolean" }, rev: { type: "string" }, worker: { type: "string" }, json: { type: "boolean" } } });
  if (!positionals[0]) throw new Error(USAGE);
  const { workspace, store } = openDeck(positionals[0]);
  const pack = workspace.packOf(store)?.pack;
  if (!pack) throw new Error(`pack ${store.deck.template} is not installed`);
  const edit = { set: Object.fromEntries(positionals.slice(1).map(parseAssignment)), clear: values.clear ?? [], clearAll: values["clear-all"] ?? false };
  if (!Object.keys(edit.set).length && !edit.clear.length && !edit.clearAll) {
    printBrand(store.deck.brand, values.json, { revision: store.deckRevision() });
    for (const p of resolveBrand(pack, store.deck.brand).problems) process.stderr.write(`invalid, not applied: ${formatBrandProblem(p)}\n`);
    return 0;
  }
  const next = editBrand(store.deck.brand, edit);
  const worker = values.worker ?? "cli";
  const result = await recordDeckWrite(store, worker, ["brand"], () => store.writeBrand(next, values.rev ?? null, worker, (brand) => brandWriteProblem(pack, brand)));
  if (!result.ok) {
    process.stderr.write(`${result.status} ${result.reason}\n`);
    return result.status === 409 ? 3 : 2;
  }
  if (values.json) printBrand(next, true, { revision: store.deckRevision() });
  else process.stdout.write(`${brandEntries(next).length} brand override${brandEntries(next).length === 1 ? "" : "s"}\n`);
  return 0;
}
