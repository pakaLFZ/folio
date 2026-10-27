/**
 * A deck's brand override of its pack's colours, fonts and logo: read it, and
 * set or clear it by dotted path in one revision-checked write. A write the
 * pack's own types refuse is answered 422 naming every bad path.
 */
import { brandEntries, brandWriteProblem, editBrand, resolveBrand } from "@folio/core";
import type { FolioApp } from "./app.js";
import { readBody, sendJson, sendProblem, type Router } from "./httpkit.js";
import { deckOr404, ifMatch, workerOf } from "./routes-deck.js";

/**
 * Register `GET` and `POST /:deck/brand`.
 *
 * GET gives `{brand, entries, problems, revision}`; POST takes
 * `{"set": {path: value}, "clear": [path], "clearAll": bool}` and an optional
 * `If-Match`, and answers like a deck write.
 */
export function brandRoutes(router: Router, app: FolioApp): void {
  router.on("GET", "/:deck/brand", (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const pack = app.workspace.packOf(store)?.pack;
    const brand = store.deck.brand ?? {};
    const problems = pack ? resolveBrand(pack, store.deck.brand).problems.map((x) => ({ path: ["brand", ...x.path].join("."), message: x.message })) : [];
    sendJson(res, 200, { brand, entries: brandEntries(brand), problems, revision: store.deckRevision() });
  });
  router.on("POST", "/:deck/brand", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const pack = app.workspace.packOf(store)?.pack;
    if (!pack) return sendProblem(res, 404, "Pack not installed", `Pack ${store.deck.template} is not installed, so its brand cannot be checked.`);
    const edit = await readBody<{ set?: Record<string, unknown>; clear?: string[]; clearAll?: boolean }>(req);
    const next = editBrand(store.deck.brand, edit ?? {});
    const result = await store.writeBrand(next, ifMatch(req) ?? null, workerOf(req), (brand) => brandWriteProblem(pack, brand));
    if (!result.ok) return sendProblem(res, result.status, result.status === 409 ? "Revision conflict" : "Brand refused", result.reason, result.status === 409 ? { current: store.deckRevision() } : undefined);
    app.deckTouched(store);
    const revision = store.deckRevision();
    sendJson(res, 200, { brand: next, entries: brandEntries(next), revision }, { etag: `"${revision}"` });
  });
}
