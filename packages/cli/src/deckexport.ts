/**
 * `folio deck export <deck>`: the deck folder, its pack at the pinned version,
 * the hook cache that shows its figures without Python, a manifest of every
 * page and every file's sha256, and a README, in one `.folio.zip`. What goes
 * in and the manifest are decided in `@folio/core` (`deckexport.ts`).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { zipSync } from "fflate";
import {
  DECK_EXPORT_FORMAT, deckFileKept, EXPORT_FOLIO_TOML, EXPORT_SUFFIX, exportReadme, hookKeysOf, manifestWarnings, MANIFEST_FILE, packFileKept, pathCandidates, README_FILE,
  slideDetail, undrawnSlots, type DeckExportManifest, type DeckExportOptions, type SlideDetail,
} from "@folio/core";
import { FolioApp, findWorkspace, loadConfig, printDeck, readJson, reprintIfRedrawn, writeFreshFile, type DeckStore, type LoadedPack } from "@folio/server";
import { openDeck } from "./deckcmds.js";
import { importDeckCommand } from "./deckimport.js";
import { withFigures } from "./figures.js";
import { configureServices } from "./services.js";

const USAGE = "usage: folio deck export <deck> [--out FILE.folio.zip | --dir DIR] [--with-comments] [--without-cache] [--pdf] | folio deck import <file.folio.zip> [--into WORKSPACE] [--name NAME] [--pack-as NAME]";
const SKIPPED_DIRS = new Set([".shots", ".git", "__pycache__", "node_modules"]);
const FILE_EXTS = /\.(png|jpe?g|svg|gif|webp|pdf|json|csv|txt|py)$/i;

export const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/** `folio deck export | import` */
export async function deckCommand(args: string[]): Promise<number> {
  if (args[0] === "export") return exportDeckCommand(args.slice(1));
  if (args[0] === "import") return importDeckCommand(args.slice(1));
  throw new Error(USAGE);
}

/**
 * Every file under a folder, `/`-separated and relative to it, sorted.
 *
 * @param keep - decides on each relative file path.
 */
export function listFiles(dir: string, keep: (path: string) => boolean): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      const rel = relative(dir, full).split("\\").join("/");
      if (statSync(full).isDirectory()) {
        if (!SKIPPED_DIRS.has(name)) walk(full);
      } else if (keep(rel)) out.push(rel);
    }
  };
  walk(dir);
  return out.sort();
}

/** The hook cache keys a deck's slot states name. */
function deckHookStates(store: DeckStore): Record<string, Record<string, { key?: string; goodKey?: string; phase?: string }>> {
  const dir = join(store.stateDir, "hooks", "slots");
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), readJson(join(dir, f), {})]));
}

interface Found {
  slides: SlideDetail[];
  notes: string[];
}

/** The page details of every slide, with notes on files the slides refer to that cannot be carried. */
function slideDetails(store: DeckStore, pack: LoadedPack | undefined): Found {
  const notes: string[] = [];
  const slides = store.slideIds().map((id, i) => {
    const record = store.readSlide(id);
    const files: string[] = [];
    const props = record?.spec?.elements[record.spec.root]?.props ?? {};
    for (const ref of pathCandidates(props)) {
      const full = isAbsolute(ref) ? ref : resolve(store.dir, ref);
      const inside = !relative(store.dir, full).startsWith("..") && !isAbsolute(relative(store.dir, full));
      if (inside && existsSync(full)) files.push(relative(store.dir, full));
      else if (existsSync(full)) notes.push(`${id} refers to ${ref}, outside the deck folder: not carried`);
      else if (FILE_EXTS.test(ref) && ref.includes("/")) notes.push(`${id} refers to ${ref}, which does not exist`);
    }
    return slideDetail(pack?.pack ?? null, i + 1, id, record?.spec ?? null, record?.error ?? null, files);
  });
  return { slides, notes };
}

/** The deck's and the pack's files under their zip paths. */
function collectFiles(store: DeckStore, pack: LoadedPack, options: DeckExportOptions, notes: string[]): Record<string, Uint8Array> {
  const states = deckHookStates(store);
  const keys = hookKeysOf(Object.values(states));
  if (options.cache) for (const u of undrawnSlots(states)) notes.push(`${u.slide}/${u.slot} has no drawn output (${u.phase}): it is drawn again on import, which needs the hook's runtime; folio pdf draws it first`);
  const folder = basename(store.dir);
  const entries: Record<string, Uint8Array> = {};
  for (const f of listFiles(store.dir, (p) => deckFileKept(p, keys, options))) entries[`decks/${folder}/${f}`] = readFileSync(join(store.dir, f));
  for (const f of listFiles(pack.dir, packFileKept)) entries[`templates/${pack.pack.name}/${f}`] = readFileSync(join(pack.dir, f));
  return entries;
}

/** The folio version, from the CLI's package. */
function folioVersion(): string {
  return (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;
}

interface ExportInput {
  store: DeckStore;
  pack: LoadedPack;
  options: DeckExportOptions;
  warnings: DeckExportManifest["warnings"];
  pdf: Buffer | null;
}

/** Build the zip's entries: the files, the README, folio.toml, the PDF and last the manifest over them all. */
function buildEntries(input: ExportInput): { entries: Record<string, Uint8Array>; manifest: DeckExportManifest } {
  const { store, pack, options } = input;
  const folder = basename(store.dir);
  const { slides, notes } = slideDetails(store, pack);
  const entries = collectFiles(store, pack, options, notes);
  const pdfName = input.pdf ? `${folder}.pdf` : null;
  const head: Omit<DeckExportManifest, "files"> = {
    format: DECK_EXPORT_FORMAT, folio: folioVersion(), exportedAt: new Date().toISOString(),
    deck: { id: store.deck.id, title: store.deck.title, folder, template: store.deck.template },
    pack: { name: pack.pack.name, version: pack.pack.version, folder: `templates/${pack.pack.name}` },
    options: { ...options, pdf: pdfName }, slides, warnings: input.warnings, notes,
  };
  entries[README_FILE] = Buffer.from(exportReadme(head));
  entries["folio.toml"] = Buffer.from(EXPORT_FOLIO_TOML);
  if (input.pdf && pdfName) entries[pdfName] = input.pdf;
  const files = Object.fromEntries(Object.entries(entries).map(([p, b]) => [p, sha256(b)]).sort(([a], [b]) => a!.localeCompare(b!)));
  const manifest = { ...head, files };
  entries[MANIFEST_FILE] = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  return { entries, manifest };
}

/** Print the deck the way `folio pdf` does, after its hook figures are drawn. */
async function printedPdf(deck: string): Promise<Buffer> {
  return withFigures(deck, 120_000, async ({ headless, store, remeasure }) => {
    const print = () => printDeck(headless.app, store, headless.browser, headless.base);
    return (await reprintIfRedrawn(store, await print(), remeasure, print)).pdf;
  });
}

/** The deck, its pack and the stored warnings, read after any printing. */
async function readDeck(deck: string): Promise<{ store: DeckStore; pack: LoadedPack; warnings: DeckExportManifest["warnings"] }> {
  const target = openDeck(deck).store;
  const app = new FolioApp(loadConfig(findWorkspace(target.dir)));
  try {
    configureServices(app);
    const store = app.workspace.findDeck(target.dir)!;
    const pack = app.workspace.packOf(store);
    if (!pack) throw new Error(`pack ${store.deck.template} is not installed in ${app.config.templatesDir}; an export carries the pack, so it must load`);
    return { store, pack, warnings: manifestWarnings(app.warnings.deckWarnings(store)) };
  } finally {
    await app.close();
  }
}

/** Write the zip: `--out` exactly (refused when it exists), else a free numbered name in `--dir`. */
function writeZip(bytes: Uint8Array, folder: string, out: string | undefined, dir: string | undefined): string {
  if (!out) return writeFreshFile(resolve(dir ?? "."), folder, bytes, EXPORT_SUFFIX);
  const path = resolve(out);
  if (existsSync(path)) throw new Error(`${path} already exists; an export never replaces a file (leave out --out for a numbered name)`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes, { flag: "wx" });
  return path;
}

/** `folio deck export <deck> [--out FILE | --dir DIR] [--with-comments] [--without-cache] [--pdf]` */
export async function exportDeckCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { out: { type: "string" }, dir: { type: "string" }, "with-comments": { type: "boolean" }, "without-cache": { type: "boolean" }, pdf: { type: "boolean" } } });
  if (!positionals[0] || (values.out && values.dir)) throw new Error(USAGE);
  const options = { comments: Boolean(values["with-comments"]), cache: !values["without-cache"] };
  const pdf = values.pdf ? await printedPdf(positionals[0]) : null;
  const { store, pack, warnings } = await readDeck(positionals[0]);
  const { entries, manifest } = buildEntries({ store, pack, options, warnings, pdf });
  const path = writeZip(zipSync(entries), manifest.deck.folder, values.out, values.dir);
  const say = [
    `wrote ${path}: ${manifest.slides.length} slides, pack ${manifest.pack.name}@${manifest.pack.version}, ${Object.keys(manifest.files).length} files with their sha256${pdf ? `, ${manifest.options.pdf}` : ""}`,
    `${manifest.warnings.length} warnings at export time${options.comments ? "; comments included" : ""}${options.cache ? "" : "; no hook cache: hooks run again on import"}`,
    ...manifest.notes.map((n) => `note: ${n}`),
    `open it elsewhere: folio deck import ${basename(path)}`,
  ];
  process.stdout.write(`${say.join("\n")}\n`);
  return 0;
}
