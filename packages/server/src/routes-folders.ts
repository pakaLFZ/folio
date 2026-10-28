/**
 * The folder routes: `GET /api/folders` (folders with their decks),
 * `POST /api/folders` (create a folder) and `POST /api/decks/:deck/move`
 * (move a deck into or out of a folder). They share the server functions the
 * CLI and the MCP server call.
 */
import { relative } from "./posixpath.js";
import type { FolioApp } from "./app.js";
import { deckRow } from "./deckwatch.js";
import { createFolder, listFolders, folderName } from "./folders.js";
import { readBody, sendJson, sendProblem, type Router } from "./httpkit.js";
import { deckOr404 } from "./routes-deck.js";

/** Register the folder routes. */
export function folderRoutes(router: Router, app: FolioApp): void {
  router.on("GET", "/api/folders", (_req, res) => {
    const folders = listFolders(app.workspace).map(({ name, decks }) => ({ name, decks: decks.map((store) => deckRow(store, app.config.decksDir)) }));
    sendJson(res, 200, { folders });
  });

  router.on("POST", "/api/folders", async (req, res) => {
    const body = (await readBody<{ name?: unknown }>(req)) ?? {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    let made: { name: string; dir: string };
    try {
      made = createFolder(app.config, name);
    } catch (error) {
      return sendProblem(res, 409, "Folder refused", (error as Error).message);
    }
    sendJson(res, 201, { name: made.name, dir: relative(app.config.root, made.dir) });
  });

  router.on("POST", "/api/decks/:deck/move", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const body = (await readBody<{ folder?: unknown }>(req)) ?? {};
    const folder = body.folder;
    if (folder !== null && typeof folder !== "string") return sendProblem(res, 422, "Move refused", "folder must be a folder name or null");
    let moved: Awaited<ReturnType<typeof app.remountDeck>>;
    try {
      moved = await app.remountDeck(store, folder === null ? null : folder);
    } catch (error) {
      return sendProblem(res, 409, "Move refused", (error as Error).message);
    }
    sendJson(res, 200, { token: moved.token, folder: folderName(moved.dir, app.config.decksDir), dir: relative(app.config.root, moved.dir) });
  });
}
