/**
 * Opening a workspace and finding a deck, the same resolution the CLI's
 * `openDeck` and `findWorkspace` use: `findWorkspace` walks up to a folio.toml,
 * `Workspace.findDeck` matches a token, a folder name or a path. Every miss
 * throws a refusal that names what was looked for and where decks live.
 */
import { resolve } from "node:path";
import { findWorkspace, FolioApp, loadConfig, readComment, Workspace, type DeckStore } from "@folio/server";
import { missingComment, missingDeck } from "./refusals.js";

/** Open the workspace for an optional root (default: the current folder). */
export function openWorkspace(workspace?: string): Workspace {
  return new Workspace(loadConfig(findWorkspace(workspace ?? ".")));
}

/** Open the full app state (workspace plus the warning service) for a root. */
export function openApp(workspace?: string): FolioApp {
  return new FolioApp(loadConfig(findWorkspace(workspace ?? ".")));
}

/**
 * Open the workspace around a deck reference and find the deck.
 *
 * @param ref - a deck folder, a folder name under decks/, or a token.
 * @param workspace - optional workspace root; defaults to the current folder.
 * @returns the workspace and the deck. Throws naming what was looked for.
 */
export function openDeck(ref: string, workspace?: string): { workspace: Workspace; store: DeckStore } {
  const ws = openWorkspace(workspace);
  const store = ws.findDeck(resolve(ref)) ?? ws.findDeck(ref);
  if (!store) throw new Error(missingDeck(ref, ws.config.decksDir));
  return { workspace: ws, store };
}

/** Find a deck inside an already-open app, or throw a named refusal. */
export function deckIn(app: FolioApp, ref: string): DeckStore {
  const store = app.workspace.findDeck(resolve(ref)) ?? app.workspace.findDeck(ref);
  if (!store) throw new Error(missingDeck(ref, app.config.decksDir));
  return store;
}

/** The deck that holds a comment id, searching every deck of the workspace. */
export function deckOfComment(app: FolioApp, cid: string): DeckStore {
  for (const store of app.workspace.decks.values()) if (readComment(store, cid)) return store;
  throw new Error(missingComment(cid, app.config.root));
}
