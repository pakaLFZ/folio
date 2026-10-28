/**
 * Projects: folders under `decks/` that hold decks, the way a folder does.
 * A deck's project is structural — the name of its folder's parent under
 * `decks/`, nothing stored in `deck.json` — so moving a deck renames its
 * folder and keeps its token, comments and undo history intact. A project
 * folder is marked by a visible `project.json` (`{ "name": <name> }`) so an
 * empty project keeps existing, and is also recognised when it holds a deck
 * subfolder (a hand-made nested deck).
 */
import { existsSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { atomicWrite, formatJson, readJson, renameRetrying } from "./fsutil.js";
import { relative } from "./posixpath.js";
import type { WorkspaceConfig } from "./config.js";
import type { DeckStore } from "./deckstore.js";
import type { Workspace } from "./workspace.js";
import { subdirs } from "./workspace.js";

/** Windows names a folder cannot have, compared against the slug. */
const WINDOWS_RESERVED = new Set(["con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"]);

/**
 * The folder name a project name gives, the same rule a deck title gives.
 *
 * @param name - the project name.
 * @returns lower case, runs of anything but letters and digits made one hyphen.
 */
export function projectSlug(name: string): string {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

/**
 * The rule a project name breaks, or null when it is allowed.
 *
 * @param name - the raw project name.
 * @returns the broken rule, naming it, or null.
 */
export function projectNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (/[\\/]/.test(name)) return "a project name may not contain / or \\";
  if (trimmed === "." || trimmed === ".." || trimmed.startsWith(".")) return "a project name may not be . or .. or start with .";
  if (trimmed.endsWith(".") || trimmed.endsWith(" ")) return "a project name may not end in . or a space";
  const slug = projectSlug(trimmed);
  if (WINDOWS_RESERVED.has(slug)) return `"${slug}" is a Windows-reserved name`;
  return null;
}

/**
 * The project folder name (slug) a deck sits in.
 *
 * @param dir - the deck folder.
 * @param decksDir - the workspace's decks folder.
 * @returns the project folder name, or null when the deck sits directly under `decks/`.
 */
export function projectSlugOf(dir: string, decksDir: string): string | null {
  const rel = relative(decksDir, dir);
  if (!rel || rel === ".." || rel.startsWith("../")) return null;
  const parts = rel.split("/");
  return parts.length > 1 ? parts[0]! : null;
}

/**
 * A project folder's display name: the `name` in its `project.json` as typed,
 * else its folder name. Only the folder is the slug.
 *
 * @param dir - the project folder.
 */
export function projectDisplayName(dir: string): string {
  const parsed = readJson<{ name?: unknown } | null>(join(dir, "project.json"), null);
  const name = typeof parsed?.name === "string" ? parsed.name.trim() : "";
  return name || basename(dir);
}

/**
 * The display name of the project a deck sits in.
 *
 * @param dir - the deck folder.
 * @param decksDir - the workspace's decks folder.
 * @returns the project's name as typed, or null under `decks/` directly.
 */
export function projectName(dir: string, decksDir: string): string | null {
  const slug = projectSlugOf(dir, decksDir);
  return slug === null ? null : projectDisplayName(join(decksDir, slug));
}

/** Whether a folder under `decks/` is a project: it holds a `project.json` marker or a deck subfolder. */
export function isProjectFolder(dir: string): boolean {
  if (existsSync(join(dir, "project.json"))) return true;
  return subdirs(dir).some((sub) => existsSync(join(dir, sub, "deck.json")));
}

/**
 * The project folder names under a decks dir, sorted by name.
 *
 * @param decksDir - the workspace's decks folder.
 * @returns one name per folder that is a project (a deck folder is skipped, a
 *   folder with neither `deck.json` nor a marker or deck is ignored).
 */
export function projectFolders(decksDir: string): string[] {
  const names: string[] = [];
  for (const name of subdirs(decksDir)) {
    const dir = join(decksDir, name);
    if (existsSync(join(dir, "deck.json"))) continue;
    if (isProjectFolder(dir)) names.push(name);
  }
  return names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));
}

/**
 * Projects with their decks, in name order, empty projects included.
 *
 * @param workspace - the loaded workspace.
 * @returns one entry per project; `decks` is the mounted stores in it. The
 *   name is the project's display name, not its folder slug.
 */
export function listProjects(workspace: Workspace): { name: string; decks: DeckStore[] }[] {
  const byName = new Map<string, DeckStore[]>();
  for (const store of workspace.decks.values()) {
    const name = projectName(store.dir, workspace.config.decksDir);
    if (name === null) continue;
    const list = byName.get(name);
    if (list) list.push(store);
    else byName.set(name, [store]);
  }
  const empty = projectFolders(workspace.config.decksDir).map((slug) => projectDisplayName(join(workspace.config.decksDir, slug))).filter((name) => !byName.has(name));
  return [...byName.keys(), ...empty].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })).map((name) => ({ name, decks: byName.get(name) ?? [] }));
}

/**
 * Create a project folder with its `project.json` marker.
 *
 * @param config - the workspace.
 * @param name - the project name.
 * @returns the project's name as typed, its folder slug and its path. Throws
 *   naming the rule broken, a name collision with a deck or an existing folder.
 */
export function createProject(config: WorkspaceConfig, name: string): { name: string; slug: string; dir: string } {
  const problem = projectNameProblem(name);
  if (problem) throw new Error(problem);
  const slug = projectSlug(name);
  if (!slug) throw new Error("a project name needs at least one letter or digit; its folder is named after it");
  const dir = join(config.decksDir, slug);
  const rel = relative(config.root, dir);
  if (existsSync(dir)) {
    if (existsSync(join(dir, "deck.json"))) throw new Error(`${rel} is a deck; choose another project name`);
    throw new Error(`${rel} already exists; choose another name`);
  }
  mkdirSync(dir, { recursive: true });
  const display = name.trim();
  atomicWrite(join(dir, "project.json"), formatJson({ name: display }));
  return { name: display, slug, dir };
}

/**
 * Move a deck folder into or out of a project, keeping its folder name and token.
 *
 * @param store - the deck to move.
 * @param project - the project name to move into, or null to move out.
 * @param config - the workspace.
 * @returns the deck's token, its new project and its new folder. Throws naming
 *   the refusal: an unknown project, a deck already there, a folder collision,
 *   or moving out a deck that has no project.
 */
export function moveDeckIntoProject(store: DeckStore, project: string | null, config: WorkspaceConfig): { token: string; project: string | null; dir: string } {
  const folder = basename(store.dir);
  const decksDir = config.decksDir;
  const current = projectSlugOf(store.dir, decksDir);
  let target: string;
  if (project === null) {
    if (current === null) throw new Error(`${relative(config.root, store.dir)} is already outside any project`);
    target = join(decksDir, folder);
  } else {
    const problem = projectNameProblem(project);
    if (problem) throw new Error(problem);
    const slug = projectSlug(project);
    const projectDir = join(decksDir, slug);
    if (!isProjectFolder(projectDir)) throw new Error(`project ${slug} does not exist; run folio project create ${slug} first`);
    if (current === slug) throw new Error(`${relative(config.root, store.dir)} is already in project ${slug}`);
    target = join(projectDir, folder);
  }
  if (existsSync(target)) throw new Error(`${relative(config.root, target)} already exists; a move never replaces a folder`);
  renameRetrying(store.dir, target);
  return { token: store.token, project: project === null ? null : projectName(target, decksDir), dir: target };
}
