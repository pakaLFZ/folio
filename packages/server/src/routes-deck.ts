/**
 * Per-deck JSON API under `/<deck8>/`. Every write goes through the deck store
 * (atomic, revision-checked, logged) and is published at once.
 */
import { readdirSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { packJsonSchema, type PatchOp } from "@folio/core";
import type { FolioApp } from "./app.js";
import type { DeckStore } from "./deckstore.js";
import { readBody, sendFile, sendJson, sendProblem, type Router } from "./httpkit.js";

/**
 * Who is writing, from the request.
 *
 * @param req - the request.
 * @returns the `X-Folio-Worker` header, or `user` for the browser.
 */
export function workerOf(req: IncomingMessage): string {
  const header = req.headers["x-folio-worker"];
  return (Array.isArray(header) ? header[0] : header) || "user";
}

/**
 * The revision a write was made against.
 *
 * @param req - the request.
 * @returns the `If-Match` value without quotes, or null when absent.
 */
function ifMatch(req: IncomingMessage): string | null {
  const value = req.headers["if-match"];
  return value ? value.replace(/^W\//, "").replace(/"/g, "") : null;
}

/**
 * Look up the deck named in the route, or answer 404.
 *
 * @returns the deck, or null after a 404 has been sent.
 */
export function deckOr404(app: FolioApp, res: ServerResponse, token: string): DeckStore | null {
  const store = app.workspace.decks.get(token);
  if (!store) sendProblem(res, 404, "No such deck", `No deck is mounted at /${token}/.`);
  return store ?? null;
}

/**
 * Register the deck routes.
 *
 * @param router - the router.
 * @param app - the server state.
 */
export function deckRoutes(router: Router, app: FolioApp): void {
  router.on("GET", "/:deck/manifest", (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (store) sendJson(res, 200, { token: store.token, title: store.deck.title, template: store.deck.template, slides: app.freshManifest(store) });
  });
  router.on("GET", "/:deck/slides/:id", (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const record = store.readSlide(p.id!);
    if (!record) return sendProblem(res, 404, "No such slide", `Slide ${p.id} does not exist.`);
    sendJson(res, 200, record, { etag: `"${record.rev}"` });
  });
  router.on("PATCH", "/:deck/slides/:id", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const ops = await readBody<PatchOp[]>(req);
    if (!Array.isArray(ops)) return sendProblem(res, 400, "Bad patch", "The body must be a JSON Patch array.");
    const result = await store.patchSlide(p.id!, ops, ifMatch(req), workerOf(req));
    if (!result.ok) return sendProblem(res, result.status, result.status === 409 ? "Revision conflict" : "Patch refused", result.reason, { current: result.current });
    app.slideTouched(store, p.id!);
    sendJson(res, 200, { id: p.id, rev: result.rev, spec: result.spec }, { etag: `"${result.rev}"` });
  });
  router.on("POST", "/:deck/slides", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const body = await readBody<{ layout: string; props?: Record<string, unknown>; after?: string | null }>(req);
    const pack = app.workspace.packOf(store);
    if (!body?.layout || !pack?.pack.layouts[body.layout]) return sendProblem(res, 422, "Unknown layout", `Layout ${body?.layout} is not in the deck's pack.`);
    const made = await store.newSlide(body.layout, body.props ?? {}, workerOf(req), body.after ?? null);
    app.slideTouched(store, made.id);
    app.deckTouched(store);
    sendJson(res, 201, made);
  });
  slideActionRoutes(router, app);
  router.on("GET", "/:deck/pack", (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const loaded = app.workspace.packOf(store);
    if (!loaded) return sendProblem(res, 404, "Pack not installed", `Pack ${store.deck.template} is not installed in ${app.config.templatesDir}.`);
    const hooks = Object.fromEntries(Object.entries(loaded.hooks).map(([k, h]) => [k, { name: h.name, version: h.version, inputs: h.inputs, description: h.description }]));
    sendJson(res, 200, { pack: loaded.pack, hooks, prompt: loaded.catalog.prompt() });
  });
  router.on("GET", "/:deck/figures", (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (store) sendJson(res, 200, { files: listFigures(store.dir) });
  });
  router.on("GET", "/:deck/files/*rest", (req, res, p, url) => {
    const store = deckOr404(app, res, p.deck!);
    if (store && !sendFile(res, store.dir, p.rest!, url.searchParams.has("v"))) sendProblem(res, 404, "No such file", p.rest!);
  });
  router.on("GET", "/packs/:pack/*rest", (_req, res, p) => {
    const loaded = app.workspace.packs.get(p.pack!);
    if (!loaded || !sendFile(res, loaded.dir, p.rest!)) sendProblem(res, 404, "No such pack file", `${p.pack}/${p.rest}`);
  });
  router.on("GET", "/api/pack-schema", (_req, res) => sendJson(res, 200, packJsonSchema()));
}

/** Duplicate, archive and reorder. */
function slideActionRoutes(router: Router, app: FolioApp): void {
  router.on("POST", "/:deck/slides/:id/duplicate", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const made = await store.duplicateSlide(p.id!, workerOf(req));
    if (!made) return sendProblem(res, 404, "No such slide", `Slide ${p.id} cannot be read.`);
    app.slideTouched(store, made.id);
    app.deckTouched(store);
    sendJson(res, 201, made);
  });
  router.on("POST", "/:deck/slides/:id/archive", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const moved = await store.archiveSlide(p.id!, workerOf(req));
    if (!moved) return sendProblem(res, 404, "No such slide", `Slide ${p.id} does not exist.`);
    app.slideTouched(store, p.id!);
    app.deckTouched(store);
    sendJson(res, 200, { archived: moved });
  });
  router.on("POST", "/:deck/order", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const body = await readBody<{ id: string; index: number }>(req);
    const order = await store.reorder(body.id, body.index, workerOf(req));
    app.deckTouched(store);
    sendJson(res, 200, { order });
  });
}

/**
 * Pictures in a deck folder that a figure slot may show.
 *
 * @param dir - the deck folder.
 * @returns deck-relative paths of png, jpg, svg, gif and webp files, skipping
 *   `.folio`, `slides`, `comments` and any archive.
 */
export function listFigures(dir: string): string[] {
  const entries = readdirSync(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && /\.(png|jpe?g|svg|gif|webp)$/i.test(e.name))
    .map((e) => `${e.parentPath.slice(dir.length + 1)}${e.parentPath.length > dir.length ? "/" : ""}${e.name}`)
    .filter((p) => !/(^|\/)(\.folio|\.archive|slides|comments)(\/|$)/.test(p))
    .sort();
}
