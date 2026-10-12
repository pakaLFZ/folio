/**
 * Long-running services attached to the app (hooks, comments), their routes,
 * and the text they add to `check`, `status` and `pdf`. Filled in as each
 * service is built.
 */
import type { DeckStore, FolioApp, Router } from "@folio/server";

export interface Services {
  close: () => Promise<void>;
}

/**
 * Attach the services' warning providers to an app (used by every command).
 *
 * @param app - the app.
 */
export function configureServices(app: FolioApp): void {
  void app;
}

/**
 * Start the services for a serving app.
 *
 * @param app - the server state.
 * @returns a handle to stop them.
 */
export function startServices(app: FolioApp): Services {
  configureServices(app);
  return { close: async () => {} };
}

/**
 * Register the services' routes.
 */
export function extraRoutes(router: Router, app: FolioApp, services: Services): void {
  void router;
  void app;
  void services;
}

/**
 * The open-comment table printed before warnings.
 *
 * @returns text, empty when the deck has no open comments.
 */
export function commentPreamble(app: FolioApp, store: DeckStore): string {
  void app;
  void store;
  return "";
}

/**
 * One line on the hook queue for `status`.
 *
 * @returns text, empty when nothing is queued.
 */
export function queueLine(app: FolioApp): string {
  void app;
  return "";
}
