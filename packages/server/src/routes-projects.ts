/**
 * The project routes: `GET /api/projects` (projects with their decks),
 * `POST /api/projects` (create a project) and `POST /api/decks/:deck/move`
 * (move a deck into or out of a project). They share the server functions the
 * CLI and the MCP server call.
 */
import { relative } from "./posixpath.js";
import type { FolioApp } from "./app.js";
import { deckRow } from "./deckwatch.js";
import { createProject, listProjects, projectName } from "./projects.js";
import { readBody, sendJson, sendProblem, type Router } from "./httpkit.js";
import { deckOr404 } from "./routes-deck.js";

/** Register the project routes. */
export function projectRoutes(router: Router, app: FolioApp): void {
  router.on("GET", "/api/projects", (_req, res) => {
    const projects = listProjects(app.workspace).map(({ name, decks }) => ({ name, decks: decks.map((store) => deckRow(store, app.config.decksDir)) }));
    sendJson(res, 200, { projects });
  });

  router.on("POST", "/api/projects", async (req, res) => {
    const body = (await readBody<{ name?: unknown }>(req)) ?? {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    let made: { name: string; dir: string };
    try {
      made = createProject(app.config, name);
    } catch (error) {
      return sendProblem(res, 409, "Project refused", (error as Error).message);
    }
    sendJson(res, 201, { name: made.name, dir: relative(app.config.root, made.dir) });
  });

  router.on("POST", "/api/decks/:deck/move", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const body = (await readBody<{ project?: unknown }>(req)) ?? {};
    const project = body.project;
    if (project !== null && typeof project !== "string") return sendProblem(res, 422, "Move refused", "project must be a project name or null");
    let moved: ReturnType<typeof app.remountDeck>;
    try {
      moved = app.remountDeck(store, project === null ? null : project);
    } catch (error) {
      return sendProblem(res, 409, "Move refused", (error as Error).message);
    }
    sendJson(res, 200, { token: moved.token, project: projectName(moved.dir, app.config.decksDir), dir: relative(app.config.root, moved.dir) });
  });
}
