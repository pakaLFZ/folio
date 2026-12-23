/**
 * The workspace channel: one watcher over `decks/` that mounts a deck folder
 * the moment its `deck.json` appears, unmounts it when the file goes, and
 * publishes `deck.added`, `deck.changed` and `deck.removed` on the hub under
 * the `workspace` key, whoever wrote the files (the server, the CLI or an
 * agent). A browser subscribes with `/events?decks=workspace`.
 */
import { watchTree, type TreeWatcher } from "./treewatch.js";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { relative } from "./posixpath.js";
import { createdAt, openedAt } from "./deckdates.js";
import { DeckStore } from "./deckstore.js";
import type { Hub } from "./hub.js";
import { folderName } from "./folders.js";
import type { Workspace } from "./workspace.js";

export const WORKSPACE_CHANNEL = "workspace";

const SETTLE_MS = 100;

/** What `rescanDeck` did. */
export type DeckScan =
  | { kind: "none" }
  | { kind: "removed"; token: string; dir: string }
  | { kind: "added"; token: string; dir: string; store: DeckStore }
  | { kind: "changed"; token: string };

/** What a deck list needs to place a deck: the light row of `GET /api/decks`. */
export interface DeckRow {
  token: string;
  title: string;
  template: string;
  dir: string;
  folder: string | null;
  archived: boolean;
  editedAt: string;
  createdAt: string;
  openedAt: string | null;
}

/** The light row of a deck. */
export function deckRow(store: DeckStore, decksDir: string): DeckRow {
  const editedAt = store.editedAt();
  return { token: store.token, title: store.deck.title, template: store.deck.template, dir: store.dir, folder: folderName(store.dir, decksDir), archived: store.deck.archived === true, editedAt, createdAt: createdAt(store.dir, editedAt), openedAt: openedAt(store.dir) };
}

/**
 * The deck folder a changed path under `decks/` belongs to, as its relative
 * path: `deck` for a direct deck, `folder/deck` for one inside a folder.
 *
 * @param rel - the changed path relative to `decksDir`.
 * @returns the deck folder relative to `decksDir`, or null for a path that is
 *   not a deck's row (a folder, the `slides/` folder itself, hidden).
 */
function rowFile(rel: string): string | null {
  if (!rel || rel === "..") return null;
  let deck = rel;
  if (deck.endsWith("/deck.json")) deck = deck.slice(0, -"/deck.json".length);
  else if (deck.includes("/slides/")) deck = deck.slice(0, deck.indexOf("/slides/"));
  else if (deck.endsWith("/slides")) return null;
  const parts = deck.split("/");
  if (parts.length < 1 || parts.length > 2) return null;
  if (parts.some((p) => p === "" || p === ".." || p.startsWith("."))) return null;
  return deck;
}

/**
 * Watch `decks/` for deck folders and their rows.
 *
 * @param workspace - mounts and unmounts decks here.
 * @param hub - publishes the workspace events.
 * @param onMove - called with the re-mounted store when a deck's folder was
 *   renamed to another folder under `decks/` (a move), so its watcher and
 *   manifest can follow.
 * @returns the watcher; close it to stop.
 */
export function watchDeckFolders(workspace: Workspace, hub: Hub, onMove?: (store: DeckStore) => void): TreeWatcher {
  const decksDir = workspace.config.decksDir;
  const timers = new Map<string, NodeJS.Timeout>();
  const known = new Map<string, string>();
  for (const store of workspace.decks.values()) known.set(store.token, store.dir);
  const rescan = (dir: string) => {
    const result = rescanDeck(workspace, hub, dir);
    if (result.kind === "removed") known.set(result.token, result.dir);
    else if (result.kind === "added") {
      const before = known.get(result.token);
      known.set(result.token, result.dir);
      if (before && before !== result.dir) onMove?.(result.store);
    }
  };
  const watcher = watchTree(decksDir, { ignoreInitial: true, depth: 3, ignored: (p) => /(^|\/)\.|\.tmp$/.test(relative(decksDir, p)) });
  watcher.on("all", (_event, path) => {
    const folder = rowFile(relative(decksDir, path));
    if (!folder) return;
    clearTimeout(timers.get(folder));
    timers.set(folder, setTimeout(() => (timers.delete(folder), rescan(join(decksDir, folder))), SETTLE_MS).unref());
  });
  return watcher;
}

/**
 * Bring one deck folder's mount in line with the disk and say what changed.
 *
 * @param dir - `decks/<folder>`.
 * @returns what happened, for `watchDeckFolders` to track a folder move.
 */
export function rescanDeck(workspace: Workspace, hub: Hub, dir: string): DeckScan {
  const mounted = [...workspace.decks.values()].find((s) => s.dir === dir);
  if (!existsSync(join(dir, "deck.json"))) {
    if (mounted && workspace.unmount(mounted)) {
      hub.publish(WORKSPACE_CHANNEL, "deck.removed", { token: mounted.token, dir });
      return { kind: "removed", token: mounted.token, dir };
    }
    return { kind: "none" };
  }
  try {
    if (mounted) {
      mounted.reloadDeck();
      hub.publish(WORKSPACE_CHANNEL, "deck.changed", deckRow(mounted, workspace.config.decksDir));
      return { kind: "changed", token: mounted.token };
    }
    const store = new DeckStore(dir);
    const same = workspace.decks.get(store.token);
    if (same && same.dir !== store.dir) {
      if (!existsSync(join(same.dir, "deck.json"))) workspace.unmount(same);
      else return { kind: "none" }; // a genuine token collision, not a move
    }
    workspace.mount(store);
    hub.publish(WORKSPACE_CHANNEL, "deck.added", deckRow(store, workspace.config.decksDir));
    return { kind: "added", token: store.token, dir: store.dir, store };
  } catch (error) {
    process.stderr.write(`deck ${dir} not mounted: ${(error as Error).message}\n`);
    return { kind: "none" };
  }
}
