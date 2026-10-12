/**
 * `folio pack ...` and `folio ack`. A pack is one portable folder; export
 * copies the one a deck uses, import validates a folder (or a git URL) and
 * installs it. A pack that is replaced moves to `templates/.archive/`.
 */
import { cpSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { execa } from "execa";
import { packJsonSchema } from "@folio/core";
import { archive, findWorkspace, FolioApp, loadConfig, loadPackDir } from "@folio/server";
import { openDeck } from "./deckcmds.js";
import { attachServices } from "./services.js";

const SKIP = (src: string) => !/__pycache__|\/\.git(\/|$)/.test(src);

/**
 * Validate a pack folder.
 *
 * @returns the pack's name and version; throws listing every problem.
 */
function validate(dir: string): { name: string; version: number } {
  const result = loadPackDir(dir);
  if (!result.ok) throw new Error(`${dir} is not a valid pack:\n  ${result.problems.join("\n  ")}\nThe pack.json schema: folio pack schema`);
  return { name: result.loaded.pack.name, version: result.loaded.pack.version };
}

/**
 * Fetch a pack given as a git URL into a temporary folder.
 *
 * @returns the local folder.
 */
async function fetchPack(source: string): Promise<string> {
  if (!/^(https?|git|ssh):\/\/|^git@/.test(source)) return resolve(source);
  const dir = mkdtempSync(join(tmpdir(), "folio-pack-"));
  await execa("git", ["clone", "--depth", "1", source, dir]);
  return dir;
}

/** `folio pack schema | check <dir> | export <deck> [--out dir] | import <dir|git-url>` */
export async function packCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { out: { type: "string" } } });
  const [verb, target] = positionals;
  if (verb === "schema") return void process.stdout.write(`${JSON.stringify(packJsonSchema(), null, 2)}\n`), 0;
  if (verb === "check") {
    const p = validate(resolve(target ?? "."));
    process.stdout.write(`${p.name}@${p.version} is a valid pack\n`);
    return 0;
  }
  if (verb === "export") {
    const { workspace, store } = openDeck(target ?? ".");
    const loaded = workspace.packOf(store);
    if (!loaded) throw new Error(`pack ${store.deck.template} is not installed in ${workspace.config.templatesDir}`);
    const out = resolve(values.out ?? `${loaded.pack.name}-v${loaded.pack.version}`);
    if (existsSync(out)) throw new Error(`${out} already exists; choose another --out`);
    cpSync(loaded.dir, out, { recursive: true, filter: SKIP });
    process.stdout.write(`exported ${loaded.pack.name}@${loaded.pack.version} to ${out}\n`);
    return 0;
  }
  if (verb === "import") {
    if (!target) throw new Error("usage: folio pack import <folder|git-url>");
    const source = await fetchPack(target);
    const p = validate(source);
    const config = loadConfig(findWorkspace("."));
    const dest = join(config.templatesDir, p.name);
    if (existsSync(dest)) process.stdout.write(`previous ${p.name} moved to ${archive(dest, join(config.templatesDir, ".archive"))}\n`);
    cpSync(source, dest, { recursive: true, filter: SKIP });
    process.stdout.write(`installed ${p.name}@${p.version} at ${dest}; decks use it as "template": "${p.name}@${p.version}"\n`);
    return 0;
  }
  throw new Error("usage: folio pack schema | check <dir> | export <deck> [--out DIR] | import <dir|git-url>");
}

/** `folio ack <warning-id> --reason "..." [--until YYYY-MM-DD] [--deck D]`: acknowledge a warning. */
export async function ackCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { reason: { type: "string" }, until: { type: "string" }, deck: { type: "string" }, worker: { type: "string" } } });
  const id = positionals[0];
  if (!id || !values.reason?.trim()) throw new Error('usage: folio ack <warning-id> --reason "why this is fine" [--until YYYY-MM-DD]');
  const app = new FolioApp(loadConfig(findWorkspace(values.deck ?? ".")));
  attachServices(app, false);
  const decks = values.deck ? [app.workspace.findDeck(values.deck)!] : [...app.workspace.decks.values()];
  for (const store of decks) {
    const warning = app.warnings.deckWarnings(store).find((w) => w.id === id && w.state !== "absent");
    if (!warning) continue;
    if (warning.source === "comment") throw new Error("a comment cannot be acknowledged; it closes when its thread is resolved");
    app.warnings.acknowledge(store, warning, { by: values.worker ?? "cli", reason: values.reason.trim(), at: new Date().toISOString(), status: "accepted", ...(values.until ? { until: values.until } : {}) });
    process.stdout.write(`acknowledged ${warning.code} on ${warning.location.slide}${warning.location.slot ? `/${warning.location.slot}` : ""}\n`);
    await app.close();
    return 0;
  }
  await app.close();
  throw new Error(`no active warning ${id}; ids are printed by folio check --json`);
}



/** `folio codes`: the warning code catalog as Markdown, the source of docs/warnings.md. */
export async function codesCommand(): Promise<number> {
  const { WARNING_CODES } = await import("@folio/core");
  const lines = ["# folio warning codes", "", "Every warning folio reports, from `packages/core/src/warnings.ts`. A warning never fails a build; `error` is a severity label only. Codes are never reused.", ""];
  for (const [code, e] of Object.entries(WARNING_CODES)) {
    lines.push(`## ${code}`, "", `- Severity: ${e.severity}; kind: ${e.kind}; source: ${e.source}`, `- Message: ${e.template.replace(/\{(\w+)\}/g, "<$1>")}`, "");
  }
  process.stdout.write(`${lines.join("\n")}`);
  return 0;
}
