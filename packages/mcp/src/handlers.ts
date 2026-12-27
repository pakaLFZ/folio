/**
 * The tool handlers: one function per tool, each calling the same core/server
 * functions the CLI verb calls. They return values; a refusal is thrown and
 * the caller turns it into an `isError` result, never a stack trace.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { EXPORT_FOLIO_TOML, makeSlideSpec, parseCites, rankOf, slotPointer, summarize, type Box, type PatchOp, type SlideSpec } from "@folio/core";
import {
  archive, commentPlace, CommentService, createDeck, createReview, listReviews, createFolder, deckRow, DEFAULT_PACK, defaultDeckArchive, findWorkspace,
  listComments, listFolders, loadConfig, loadPackDir, manifestEntry, moveDeckIntoFolder, readComment, slideWriteGuard, toPosix,
} from "@folio/server";
import { deckIn, deckOfComment, openApp, openDeck } from "./resolve.js";
import { missingLayout, missingPack, missingPackWorkspace, missingSlide } from "./refusals.js";

export type ToolHandler = (args: Record<string, unknown>) => Promise<unknown>;

/** A string argument; undefined and non-strings read as "". */
function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A props argument, or the empty object when it is not one. */
function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * The slot a patch path names, or null when the path already addresses the
 * slide document. `patch_slide` accepts the same slot names `new_slide`
 * speaks: a leading `/slot-name` (`/body`) or `props.<slot>` (`props.body`),
 * mapped to `/elements/<root>/props/<slot>` before the patch is applied. A
 * path whose first token is the document key (`/root`, `/elements`) is a raw
 * slide-document path and is left alone.
 */
function slotReference(path: string): string | null {
  if (path.startsWith("props.")) return path.slice("props.".length) || null;
  if (!path.startsWith("/")) return null;
  const rest = path.slice(1);
  const top = rest.split("/", 1)[0] ?? "";
  if (top === "" || top === "root" || top === "elements") return null;
  return rest;
}

/** Map every slot-name path (and `from`) in a patch to its slide-document path. */
function patchSlotPaths(spec: SlideSpec, ops: PatchOp[]): PatchOp[] {
  return ops.map((op) => {
    const next = { ...op };
    const slot = slotReference(op.path);
    if (slot) next.path = slotPointer(spec, slot);
    if (typeof next.from === "string") {
      const from = slotReference(next.from);
      if (from) next.from = slotPointer(spec, from);
    }
    return next;
  });
}

/** `folio`'s deck list: every deck with its row, slide count and warning summary. */
async function listDecks(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const withArchived = args.archived === true;
    const decks = [...app.workspace.decks.values()]
      .filter((store) => (store.reloadDeck(), withArchived || !store.deck.archived))
      .map((store) => {
        const summary = summarize(app.warnings.deckWarnings(store));
        return { ...deckRow(store, app.config.decksDir), slides: store.slideIds().length, warnings: { error: summary.error, warning: summary.warning, note: summary.note } };
      });
    return { decks };
  } finally {
    await app.close();
  }
}

/** `folio slide list <deck>`: id, layout, title and findings by severity, in order. */
async function listSlides(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const store = deckIn(app, str(args.deck));
    const active = app.warnings.deckWarnings(store).filter((w) => w.state !== "absent");
    const slides = store.slideIds().map((id) => {
      const entry = manifestEntry(store.readSlide(id)!);
      const summary = summarize(active.filter((w) => w.location.slide === id));
      return { id, layout: entry.layout, title: entry.title, warnings: { error: summary.error, warning: summary.warning, note: summary.note } };
    });
    return { slides };
  } finally {
    await app.close();
  }
}

/** `folio show <deck>/<id>`: the slide's spec, revision and any read error. */
async function readSlide(args: Record<string, unknown>): Promise<unknown> {
  const { store } = openDeck(str(args.deck), str(args.workspace));
  const id = str(args.slide);
  const record = store.readSlide(id);
  if (!record) throw new Error(missingSlide(str(args.deck), id, store.slideIds()));
  return record;
}

/** `folio new <deck> --template --props`: one filled slide, refused before any write. */
async function newSlide(args: Record<string, unknown>): Promise<unknown> {
  const deck = str(args.deck);
  const { workspace, store } = openDeck(deck, str(args.workspace));
  const layout = str(args.layout);
  const pack = workspace.packOf(store);
  if (!pack) throw new Error(missingPack(store.deck.template, workspace.config.templatesDir, [...workspace.packs.keys()]));
  if (!pack.pack.layouts[layout]) throw new Error(missingLayout(layout, pack.pack.name, Object.keys(pack.pack.layouts)));
  const after = args.after ? str(args.after) : null;
  if (after && !store.slideIds().includes(after)) throw new Error(missingSlide(deck, after, store.slideIds()));
  const refused = slideWriteGuard(pack)?.(null, makeSlideSpec(layout, record(args.props)));
  if (refused) throw new Error(`refused, nothing written; no slide was made:\n${refused}`);
  return store.newSlide(layout, record(args.props), str(args.worker) || "mcp", after);
}

/** `folio patch <deck>/<id>`: apply a JSON Patch against a revision. */
async function patchSlide(args: Record<string, unknown>): Promise<unknown> {
  const deck = str(args.deck);
  const id = str(args.slide);
  const { workspace, store } = openDeck(deck, str(args.workspace));
  const record = store.readSlide(id);
  if (!record) throw new Error(missingSlide(deck, id, store.slideIds()));
  const ops = args.ops;
  if (!Array.isArray(ops)) throw new Error("ops must be a JSON Patch array");
  const patched = record.spec ? patchSlotPaths(record.spec, ops as PatchOp[]) : (ops as PatchOp[]);
  const result = await store.patchSlide(id, patched, args.rev ? str(args.rev) : null, str(args.worker) || "mcp", slideWriteGuard(workspace.packOf(store)));
  if (!result.ok) throw new Error(`${result.status} ${result.reason}${result.current ? ` (current rev ${result.current.rev})` : ""}`);
  return { id, rev: result.rev };
}

/** `folio comments <deck>`: open comments (or all), sorted by rank. */
async function listCommentsHandler(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const store = deckIn(app, str(args.deck));
    const withArchived = args.all === true;
    const comments = listComments(store, withArchived)
      .filter((c) => withArchived || c.status !== "resolved")
      .sort((a, b) => rankOf(a) - rankOf(b));
    return { deck: store.token, comments: comments.map((c) => ({ ...c, place: commentPlace(app, store, c) })) };
  } finally {
    await app.close();
  }
}

/** `folio comment show <cid>`: one comment's whole thread, anywhere in the workspace. */
async function readCommentHandler(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const cid = str(args.comment);
    const store = deckOfComment(app, cid);
    const comment = readComment(store, cid);
    return comment && { ...comment, place: commentPlace(app, store, comment) };
  } finally {
    await app.close();
  }
}

/** `folio comment reply <cid>`: append a message; no screenshots without a running server. */
async function replyComment(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const cid = str(args.comment);
    const text = str(args.text);
    if (!text) throw new Error("a reply needs text");
    const store = deckOfComment(app, cid);
    return new CommentService(app).reply(store, cid, str(args.worker) || "mcp", text, args.answered === true);
  } finally {
    await app.close();
  }
}

/** `folio review add <deck>`: an agent's review; unknown cites are refused. No screenshots without a running server. */
async function addReview(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const region = Array.isArray(args.region) && args.region.length === 4 && args.region.every((n) => typeof n === "number") ? (args.region as Box) : null;
    return createReview(new CommentService(app), deckIn(app, str(args.deck)), { text: str(args.text), slide: str(args.slide) || null, region }, str(args.worker) || "mcp");
  } finally {
    await app.close();
  }
}

/** `folio review list <deck>`: reviews with their anchor page and cited pages. */
async function listReviewsHandler(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const store = deckIn(app, str(args.deck));
    const order = store.slideIds();
    const reviews = listReviews(store, args.all === true).map((c) => ({ ...c, page: order.indexOf(c.slide) + 1, cites: parseCites(c.thread[0]?.text ?? "", order).cites }));
    return { deck: store.token, reviews };
  } finally {
    await app.close();
  }
}

const SKIP = (src: string) => !/__pycache__|\/\.git(\/|$)/.test(toPosix(src));

/** The workspace a new deck belongs to, as `folio init-deck` decides it: the nearest folio.toml, else the root (writing the minimal one). */
function workspaceOfNewDeck(dir: string, workspace?: string): string {
  const found = findWorkspace(dir);
  if (existsSync(join(found, "folio.toml"))) return found;
  const root = workspace ? resolve(workspace) : process.cwd();
  if (!existsSync(join(root, "folio.toml"))) {
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "folio.toml"), EXPORT_FOLIO_TOML);
  }
  return root;
}

/** A pack source as a local folder, or a git URL cloned into a temp folder. */
function fetchPack(source: string): string {
  if (!/^(https?|git|ssh):\/\/|^git@/.test(source)) return resolve(source);
  const dir = mkdtempSync(join(tmpdir(), "folio-pack-"));
  try {
    execFileSync("git", ["clone", "--depth", "1", source, dir], { stdio: "pipe", windowsHide: true });
  } catch (error) {
    const detail = (error as { stderr?: Buffer }).stderr?.toString().trim() || (error as Error).message;
    throw new Error(`git clone ${source} failed: ${detail}`);
  }
  return dir;
}

/** Validate a pack folder with `loadPackDir`, naming every problem. */
function validatePack(dir: string): { name: string; version: number; layouts: number; roles: number } {
  const result = loadPackDir(dir);
  if (!result.ok) throw new Error(`${dir} is not a valid pack:\n  ${result.problems.join("\n  ")}\nThe pack.json schema: folio pack schema`);
  const { pack } = result.loaded;
  return { name: pack.name, version: pack.version, layouts: Object.keys(pack.layouts).length, roles: Object.keys(pack.roles).length };
}

/** The workspace a pack import installs into, as `folio pack import --into` decides it. */
function packImportWorkspace(into: string | undefined) {
  const root = into ? resolve(into) : findWorkspace(".");
  if (!existsSync(join(root, "folio.toml"))) {
    if (!into) throw new Error(missingPackWorkspace());
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "folio.toml"), EXPORT_FOLIO_TOML);
  }
  return loadConfig(root);
}

/** `folio init-deck <dir>`: a deck folder and its workspace, through `createDeck`. */
async function initDeck(args: Record<string, unknown>): Promise<unknown> {
  const dir = str(args.dir);
  if (!dir) throw new Error("usage: init_deck needs a dir, e.g. { dir: \"decks/talk\" }");
  const target = resolve(dir);
  const template = str(args.template) || DEFAULT_PACK;
  const title = str(args.title) || dir;
  const config = loadConfig(workspaceOfNewDeck(target, args.workspace ? str(args.workspace) : undefined));
  const { store, installed } = createDeck(config, target, title, template);
  return { dir: store.dir, token: store.token, title: store.deck.title, template: store.deck.template, installed };
}

/** `folio pack import <folder|git-url>`: validate, install and archive the replaced pack. */
async function packImport(args: Record<string, unknown>): Promise<unknown> {
  const source = str(args.source);
  if (!source) throw new Error("usage: pack_import needs a source: a pack folder or a git url");
  const local = fetchPack(source);
  const p = validatePack(local);
  const config = packImportWorkspace(args.into ? str(args.into) : undefined);
  const dest = join(config.templatesDir, p.name);
  const archived = existsSync(dest) ? archive(dest, join(config.templatesDir, ".archive")) : null;
  cpSync(local, dest, { recursive: true, filter: SKIP });
  return { name: p.name, version: p.version, dir: dest, workspace: config.root, archived, layouts: p.layouts, roles: p.roles };
}

/** `folio deck export <deck>`: the `.folio.zip` through the Download menu's archive. */
async function deckExport(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const store = deckIn(app, str(args.deck));
    const { bytes, manifest, file } = defaultDeckArchive(app, store);
    const out = args.out ? str(args.out) : undefined;
    if (out) {
      const path = resolve(out);
      if (existsSync(path)) throw new Error(`${path} already exists; an export never replaces a file (leave out out for the base64 return)`);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes, { flag: "wx" });
      return { path, file, manifest };
    }
    return { file, bytesBase64: Buffer.from(bytes).toString("base64"), manifest };
  } finally {
    await app.close();
  }
}

/**
 * `check` and `shot` live in `render.ts` so the Chromium import is lazy and
 * the pure handlers never pull Playwright in.
 */
async function checkHandler(args: Record<string, unknown>): Promise<unknown> {
  const { check } = await import("./render.js");
  return check(args);
}

async function fitsHandler(args: Record<string, unknown>): Promise<unknown> {
  const { fits } = await import("./render.js");
  return fits(args);
}

async function shotHandler(args: Record<string, unknown>): Promise<unknown> {
  const { shot } = await import("./render.js");
  return shot(args);
}

/** `folio folder create <name>`: a folder and its `folder.json`. */
async function createFolderHandler(args: Record<string, unknown>): Promise<unknown> {
  const name = str(args.name);
  if (!name) throw new Error('usage: create_folder needs a name, e.g. { name: "Talks" }');
  const config = loadConfig(findWorkspace(str(args.workspace) || "."));
  return createFolder(config, name);
}

/** `folio folder list`: every folder with its decks, empty ones included. */
async function listFoldersHandler(args: Record<string, unknown>): Promise<unknown> {
  const app = openApp(str(args.workspace));
  try {
    const folders = listFolders(app.workspace).map(({ name, decks }) => ({ name, decks: decks.map((store) => deckRow(store, app.config.decksDir)) }));
    return { folders };
  } finally {
    await app.close();
  }
}

/** `folio folder move <deck> --into <name> | --out`: rename the deck's folder, token unchanged. */
async function moveDeck(args: Record<string, unknown>): Promise<unknown> {
  const deck = str(args.deck);
  if (!deck) throw new Error("usage: move_deck needs a deck, e.g. { deck: \"talk\", folder: \"Talks\" }");
  const folder = args.folder === null || args.folder === undefined || str(args.folder) === "" ? null : str(args.folder);
  const { workspace, store } = openDeck(deck, str(args.workspace));
  return await moveDeckIntoFolder(store, folder, workspace.config);
}

/** The dispatch table, keyed by tool name; a literal type so each tool is a precise property. */
export const HANDLERS = {
  init_deck: initDeck,
  list_decks: listDecks,
  list_slides: listSlides,
  read_slide: readSlide,
  new_slide: newSlide,
  patch_slide: patchSlide,
  pack_import: packImport,
  check: checkHandler,
  fits: fitsHandler,
  shot: shotHandler,
  deck_export: deckExport,
  list_comments: listCommentsHandler,
  read_comment: readCommentHandler,
  reply_comment: replyComment,
  add_review: addReview,
  list_reviews: listReviewsHandler,
  create_folder: createFolderHandler,
  list_folders: listFoldersHandler,
  move_deck: moveDeck,
} satisfies Record<string, ToolHandler>;

export type ToolName = keyof typeof HANDLERS;
