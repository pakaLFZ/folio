/**
 * Folders: folders under `decks/` that hold decks, the way a folder does.
 * A deck's folder is structural — the name of its folder's parent under
 * `decks/`, nothing stored in `deck.json` — so moving a deck renames its
 * folder and keeps its token, comments and undo history intact. A folder
 * folder is marked by a visible `folder.json` (`{ "name": <name> }`) so an
 * empty folder keeps existing, and is also recognised when it holds a deck
 * subfolder (a hand-made nested deck).
 */
import { existsSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { atomicWrite, formatJson, readJson, renameFolderRetrying } from "./fsutil.js";
import { relative } from "./posixpath.js";
import type { WorkspaceConfig } from "./config.js";
import type { DeckStore } from "./deckstore.js";
import type { Workspace } from "./workspace.js";
import { subdirs } from "./workspace.js";

/** Windows names a folder cannot have, compared against the slug. */
const WINDOWS_RESERVED = new Set(["con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"]);

/**
 * The folder name a folder name gives, the same rule a deck title gives.
 *
 * @param name - the folder name.
 * @returns lower case, runs of anything but letters and digits made one hyphen.
 */
export function folderSlug(name: string): string {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

/**
 * The rule a folder name breaks, or null when it is allowed.
 *
 * @param name - the raw folder name.
 * @returns the broken rule, naming it, or null.
 */
export function folderNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (/[\\/]/.test(name)) return "a folder name may not contain / or \\";
  if (trimmed === "." || trimmed === ".." || trimmed.startsWith(".")) return "a folder name may not be . or .. or start with .";
  if (trimmed.endsWith(".") || trimmed.endsWith(" ")) return "a folder name may not end in . or a space";
  const slug = folderSlug(trimmed);
  if (WINDOWS_RESERVED.has(slug)) return `"${slug}" is a Windows-reserved name`;
  return null;
}

/**
 * The folder name (slug) a deck sits in.
 *
 * @param dir - the deck folder.
 * @param decksDir - the workspace's decks folder.
 * @returns the folder name, or null when the deck sits directly under `decks/`.
 */
export function folderSlugOf(dir: string, decksDir: string): string | null {
  const rel = relative(decksDir, dir);
  if (!rel || rel === ".." || rel.startsWith("../")) return null;
  const parts = rel.split("/");
  return parts.length > 1 ? parts[0]! : null;
}

/**
 * A folder's display name: the `name` in its `folder.json` as typed,
 * else its folder name. Only the folder is the slug.
 *
 * @param dir - the folder.
 */
export function folderDisplayName(dir: string): string {
  const parsed = readJson<{ name?: unknown } | null>(join(dir, "folder.json"), null);
  const name = typeof parsed?.name === "string" ? parsed.name.trim() : "";
  return name || basename(dir);
}

/**
 * The display name of the folder a deck sits in.
 *
 * @param dir - the deck folder.
 * @param decksDir - the workspace's decks folder.
 * @returns the folder's name as typed, or null under `decks/` directly.
 */
export function folderName(dir: string, decksDir: string): string | null {
  const slug = folderSlugOf(dir, decksDir);
  return slug === null ? null : folderDisplayName(join(decksDir, slug));
}

/** Whether a folder under `decks/` is a folder: it holds a `folder.json` marker or a deck subfolder. */
export function isFolioFolder(dir: string): boolean {
  if (existsSync(join(dir, "folder.json"))) return true;
  return subdirs(dir).some((sub) => existsSync(join(dir, sub, "deck.json")));
}

/**
 * The folder names under a decks dir, sorted by name.
 *
 * @param decksDir - the workspace's decks folder.
 * @returns one name per folder that is a folder (a deck folder is skipped, a
 *   folder with neither `deck.json` nor a marker or deck is ignored).
 */
export function folderDirs(decksDir: string): string[] {
  const names: string[] = [];
  for (const name of subdirs(decksDir)) {
    const dir = join(decksDir, name);
    if (existsSync(join(dir, "deck.json"))) continue;
    if (isFolioFolder(dir)) names.push(name);
  }
  return names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));
}

/**
 * Folders with their decks, in name order, empty folders included.
 *
 * @param workspace - the loaded workspace.
 * @returns one entry per folder; `decks` is the mounted stores in it. The
 *   name is the folder's display name, not its folder slug.
 */
export function listFolders(workspace: Workspace): { name: string; decks: DeckStore[] }[] {
  const byName = new Map<string, DeckStore[]>();
  for (const store of workspace.decks.values()) {
    const name = folderName(store.dir, workspace.config.decksDir);
    if (name === null) continue;
    const list = byName.get(name);
    if (list) list.push(store);
    else byName.set(name, [store]);
  }
  const empty = folderDirs(workspace.config.decksDir).map((slug) => folderDisplayName(join(workspace.config.decksDir, slug))).filter((name) => !byName.has(name));
  return [...byName.keys(), ...empty].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })).map((name) => ({ name, decks: byName.get(name) ?? [] }));
}

/**
 * Create a folder with its `folder.json` marker.
 *
 * @param config - the workspace.
 * @param name - the folder name.
 * @returns the folder's name as typed, its folder slug and its path. Throws
 *   naming the rule broken, a name collision with a deck or an existing folder.
 */
export function createFolder(config: WorkspaceConfig, name: string): { name: string; slug: string; dir: string } {
  const problem = folderNameProblem(name);
  if (problem) throw new Error(problem);
  const slug = folderSlug(name);
  if (!slug) throw new Error("a folder name needs at least one letter or digit; its folder is named after it");
  const dir = join(config.decksDir, slug);
  const rel = relative(config.root, dir);
  if (existsSync(dir)) {
    if (existsSync(join(dir, "deck.json"))) throw new Error(`${rel} is a deck; choose another folder name`);
    throw new Error(`${rel} already exists; choose another name`);
  }
  mkdirSync(dir, { recursive: true });
  const display = name.trim();
  atomicWrite(join(dir, "folder.json"), formatJson({ name: display }));
  return { name: display, slug, dir };
}

/**
 * Move a deck into or out of a folder, keeping its directory name and token.
 *
 * @param store - the deck to move.
 * @param folder - the folder name to move into, or null to move out.
 * @param config - the workspace.
 * @returns the deck's token, its new folder and its new directory. Throws naming
 *   the refusal: an unknown folder, a deck already there, a name collision,
 *   or moving out a deck that has no folder.
 */
export async function moveDeckIntoFolder(store: DeckStore, folder: string | null, config: WorkspaceConfig): Promise<{ token: string; folder: string | null; dir: string }> {
  const deckDirName = basename(store.dir);
  const decksDir = config.decksDir;
  const current = folderSlugOf(store.dir, decksDir);
  let target: string;
  if (folder === null) {
    if (current === null) throw new Error(`${relative(config.root, store.dir)} is already outside any folder`);
    target = join(decksDir, deckDirName);
  } else {
    const problem = folderNameProblem(folder);
    if (problem) throw new Error(problem);
    const slug = folderSlug(folder);
    const folderDir = join(decksDir, slug);
    if (!isFolioFolder(folderDir)) throw new Error(`folder ${slug} does not exist; run folio folder create ${slug} first`);
    if (current === slug) throw new Error(`${relative(config.root, store.dir)} is already in folder ${slug}`);
    target = join(folderDir, deckDirName);
  }
  if (existsSync(target)) throw new Error(`${relative(config.root, target)} already exists; a move never replaces a folder`);
  await renameFolderRetrying(store.dir, target);
  return { token: store.token, folder: folder === null ? null : folderName(target, decksDir), dir: target };
}
