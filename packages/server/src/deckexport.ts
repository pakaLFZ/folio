/**
 * The `.folio.zip` deck archive: the deck folder, its pack at the pinned
 * version, the hook cache that shows its figures without Python, a manifest of
 * every page and every file's sha256, and a README. What goes in and the
 * manifest are decided in `@folio/core` (`deckexport.ts`); `folio deck export`
 * writes the archive to a file and `POST /<deck>/export-folio` streams it to
 * the editor's Download menu.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { relative } from "./posixpath.js";
import { zipSync, type Zippable } from "fflate";
import {
  cacheGapNotes, DECK_EXPORT_FORMAT, deckFileKept, isRawDataFile, EXPORT_FOLIO_TOML, EXPORT_SUFFIX, exportReadme, hookKeysOf, manifestWarnings, MANIFEST_FILE, packFileKept, pathCandidates, README_FILE,
  slideDetail, undrawnSlots, type DeckExportManifest, type DeckExportOptions, type DeckFileSize, type SlideDetail,
} from "@folio/core";
import type { FolioApp } from "./app.js";
import type { DeckStore } from "./deckstore.js";
import { readJson } from "./fsutil.js";
import { hookedSlots } from "./hooks/slots.js";
import { cachedExt } from "./hooks/state.js";
import { sendProblem, type Router } from "./httpkit.js";
import { sendExport } from "./downloads.js";
import { deckOr404 } from "./routes-deck.js";
import type { LoadedPack } from "./workspace.js";

const SKIPPED_DIRS = new Set([".shots", ".git", "__pycache__", "node_modules"]);
const FILE_EXTS = /\.(png|jpe?g|svg|gif|webp|pdf|json|csv|txt|py)$/i;
/** Files already compressed: stored in the zip as they are, never deflated again. */
const STORED_EXTS = /\.(png|jpe?g|gif|webp|pdf|zip|pptx|docx|xlsx|gz|woff2?)$/i;

/**
 * The zip entries, already-compressed files marked to be stored: the same
 * bytes inside, far less time spent deflating pictures that do not shrink.
 */
export function zipEntries(entries: Record<string, Uint8Array>): Zippable {
  return Object.fromEntries(Object.entries(entries).map(([path, bytes]) => [path, STORED_EXTS.test(path) ? [bytes, { level: 0 }] : bytes]));
}

export const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/**
 * Every file under a folder, `/`-separated and relative to it, sorted.
 *
 * @param keep - decides on each relative file path, given its size in bytes.
 */
export function listFiles(dir: string, keep: (path: string, bytes: number) => boolean): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      const rel = relative(dir, full).split("\\").join("/");
      const stat = statSync(full);
      if (stat.isDirectory()) {
        if (!SKIPPED_DIRS.has(name)) walk(full);
      } else if (keep(rel, stat.size)) out.push(rel);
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

/** Notes on a hook cache that is missing or incomplete while `cache: true` promises it. */
function hookCacheGaps(store: DeckStore, pack: LoadedPack, states: Record<string, Record<string, { key?: string; goodKey?: string; phase?: string }>>): string[] {
  const hooked: { slide: string; slot: string }[] = [];
  for (const slide of store.slideIds()) {
    for (const f of hookedSlots(store, slide, store.readSlide(slide)?.spec ?? null, pack)) if (f.kind === "ok") hooked.push({ slide, slot: f.slot.slot });
  }
  const cached = new Set<string>();
  for (const slide of Object.values(states)) for (const s of Object.values(slide)) for (const k of [s.key, s.goodKey]) if (k && cachedExt(store, k)) cached.add(k);
  return cacheGapNotes(states, hooked, cached);
}

/** The page details of every slide, with notes on files the slides refer to that cannot be carried. */
function slideDetails(store: DeckStore, pack: LoadedPack): { slides: SlideDetail[]; notes: string[] } {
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
    return slideDetail(pack.pack, i + 1, id, record?.spec ?? null, record?.error ?? null, files);
  });
  return { slides, notes };
}

/**
 * Whether a deck file goes into the zip: the export rule, then the raw-data
 * rule unless `options.raw`; a raw file left out is pushed onto `skipped`
 * and never read.
 */
function deckFileFilter(keys: ReadonlySet<string>, options: DeckExportOptions, skipped: DeckFileSize[]): (path: string, bytes: number) => boolean {
  return (path, bytes) => {
    if (!deckFileKept(path, keys, options)) return false;
    if (options.raw || !isRawDataFile(path, bytes)) return true;
    skipped.push({ path, bytes });
    return false;
  };
}

/** The deck's and the pack's files under their zip paths; raw data left out is pushed onto `skipped`. */
function collectFiles(store: DeckStore, pack: LoadedPack, options: DeckExportOptions, notes: string[], skipped: DeckFileSize[]): Record<string, Uint8Array> {
  const states = deckHookStates(store);
  const keys = hookKeysOf(Object.values(states));
  if (options.cache) {
    for (const u of undrawnSlots(states)) notes.push(`${u.slide}/${u.slot} has no drawn output (${u.phase}): it is drawn again on import, which needs the hook's runtime; folio pdf draws it first`);
    notes.push(...hookCacheGaps(store, pack, states));
  }
  const folder = basename(store.dir);
  const entries: Record<string, Uint8Array> = {};
  for (const f of listFiles(store.dir, deckFileFilter(keys, options, skipped))) entries[`decks/${folder}/${f}`] = readFileSync(join(store.dir, f));
  for (const f of listFiles(pack.dir, packFileKept)) entries[`templates/${pack.pack.name}/${f}`] = readFileSync(join(pack.dir, f));
  return entries;
}

/** The folio version, from this package. */
export function folioVersion(): string {
  return (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }).version;
}

export interface DeckArchiveInput {
  store: DeckStore;
  pack: LoadedPack;
  options: DeckExportOptions;
  warnings: DeckExportManifest["warnings"];
  pdf: Buffer | null;
}

export interface DeckArchive {
  bytes: Uint8Array;
  manifest: DeckExportManifest;
  /** `<deck-folder>.folio.zip` */
  file: string;
}

/** The zip: the files, the README, folio.toml, the PDF and last the manifest over them all. */
export function deckArchive(input: DeckArchiveInput): DeckArchive {
  const { store, pack, options } = input;
  const folder = basename(store.dir);
  const { slides, notes } = slideDetails(store, pack);
  const skippedRaw: DeckFileSize[] = [];
  const entries = collectFiles(store, pack, options, notes, skippedRaw);
  skippedRaw.sort((a, b) => a.path.localeCompare(b.path));
  const pdfName = input.pdf ? `${folder}.pdf` : null;
  const head: Omit<DeckExportManifest, "files"> = {
    format: DECK_EXPORT_FORMAT, folio: folioVersion(), exportedAt: new Date().toISOString(),
    deck: { id: store.deck.id, title: store.deck.title, folder, template: store.deck.template },
    pack: { name: pack.pack.name, version: pack.pack.version, folder: `templates/${pack.pack.name}` },
    options: { ...options, raw: !!options.raw, pdf: pdfName }, slides, warnings: input.warnings, notes, skippedRaw,
  };
  entries[README_FILE] = Buffer.from(exportReadme(head));
  entries["folio.toml"] = Buffer.from(EXPORT_FOLIO_TOML);
  if (input.pdf && pdfName) entries[pdfName] = input.pdf;
  const files = Object.fromEntries(Object.entries(entries).map(([p, b]) => [p, sha256(b)]).sort(([a], [b]) => a!.localeCompare(b!)));
  const manifest = { ...head, files };
  entries[MANIFEST_FILE] = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  return { bytes: zipSync(zipEntries(entries)), manifest, file: `${folder}${EXPORT_SUFFIX}` };
}

/** A deck's archive as `folio deck export <deck>` writes it by default: hook cache in, comments and PDF out. */
export function defaultDeckArchive(app: FolioApp, store: DeckStore): DeckArchive {
  return deckArchiveFor(app, store, { comments: false, cache: true }, null);
}

/** The archive `folio deck export` writes for a deck with these options; `pdf` is the deck printed before. */
export function deckArchiveFor(app: FolioApp, store: DeckStore, options: DeckExportOptions, pdf: Buffer | null): DeckArchive {
  const pack = app.workspace.packOf(store);
  if (!pack) throw new Error(`pack ${store.deck.template} is not installed in ${app.config.templatesDir}; an export carries the pack, so it must load`);
  const warnings = manifestWarnings(app.warnings.deckWarnings(store));
  return deckArchive({ store, pack, options, warnings, pdf });
}

/**
 * The Download menu's folio deck item: `POST /<deck>/export-folio` answers
 * the archive through `sendExport` (a download link with `?link=1`, else the
 * bytes); nothing is written to the workspace. `?comments=1` carries the
 * comments, `?pdf=1` the printed deck.
 *
 * @param printPdf - prints a deck; absent where the server has no Chromium.
 */
export function deckExportRoutes(router: Router, app: FolioApp, printPdf?: (store: DeckStore) => Promise<Buffer>): void {
  router.on("POST", "/:deck/export-folio", async (_req, res, p, url) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const withPdf = url.searchParams.get("pdf") === "1";
    if (withPdf && !printPdf) return sendProblem(res, 501, "Folio deck export failed", "this server has no Chromium, so the archive cannot carry a PDF");
    try {
      const pdf = withPdf ? await printPdf!(store) : null;
      const { bytes, manifest, file } = deckArchiveFor(app, store, { comments: url.searchParams.get("comments") === "1", cache: true }, pdf);
      sendExport(app, store, res, url, { file, type: "application/zip", bytes, summary: { slides: manifest.slides.length } });
    } catch (error) {
      sendProblem(res, 500, "Folio deck export failed", (error as Error).message.split("\n")[0]!);
    }
  });
}
