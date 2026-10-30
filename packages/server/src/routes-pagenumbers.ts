/**
 * A deck's page numbers: read them, and turn them on or off (optionally moved
 * to another corner) in one revision-checked write. A value the pack's own
 * types refuse is answered 422 naming the field and the fix.
 */
import { deckPageNumbersProblem } from "@folio/core";
import type { FolioApp } from "./app.js";
import { readBody, sendJson, sendProblem, type Router } from "./httpkit.js";
import { deckOr404, ifMatch, workerOf } from "./routes-deck.js";

/**
 * Register `GET` and `POST /:deck/page-numbers`.
 *
 * GET gives `{pageNumbers, revision}`; POST takes `{"value": true|false|{...}}`
 * and an optional `If-Match`, and answers like a deck write.
 */
export function pageNumberRoutes(router: Router, app: FolioApp): void {
  router.on("GET", "/:deck/page-numbers", (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    sendJson(res, 200, { pageNumbers: store.deck.pageNumbers ?? false, revision: store.deckRevision() });
  });
  router.on("POST", "/:deck/page-numbers", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const pack = app.workspace.packOf(store)?.pack;
    if (!pack) return sendProblem(res, 404, "Pack not installed", `Pack ${store.deck.template} is not installed, so its page numbers cannot be checked.`);
    const body = await readBody<{ value?: unknown }>(req);
    const value = body?.value;
    if (value !== true && value !== false && (typeof value !== "object" || value === null || Array.isArray(value))) {
      return sendProblem(res, 400, "Bad value", 'page numbers value must be true, false, or an object {"position": "bottom-right"}');
    }
    if (value === true && !pack.pageNumbers) {
      return sendProblem(res, 422, "Page numbers refused", `pack ${store.deck.template} declares no pageNumbers (position, inset, style, format) in pack.json; add one before turning page numbers on.`);
    }
    const result = await store.writePageNumbers(value, ifMatch(req) ?? null, workerOf(req), (v) => deckPageNumbersProblem(pack, v));
    if (!result.ok) return sendProblem(res, result.status, result.status === 409 ? "Revision conflict" : "Page numbers refused", result.reason, result.status === 409 ? { current: store.deckRevision() } : undefined);
    app.deckTouched(store);
    const revision = store.deckRevision();
    sendJson(res, 200, { pageNumbers: value, revision }, { etag: `"${revision}"` });
  });
}
