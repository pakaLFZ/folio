/**
 * Long-running services attached to the server (checks, hooks, comments), and
 * the routes they add. Filled in as each service is built.
 */
import type { FolioApp, Router } from "@folio/server";

export interface Services {
  close: () => Promise<void>;
}

/**
 * Start the services for a running app.
 *
 * @param app - the server state.
 * @returns a handle to stop them.
 */
export function startServices(app: FolioApp): Services {
  void app;
  return { close: async () => {} };
}

/**
 * Register the services' routes.
 *
 * @param router - the router.
 * @param app - the server state.
 * @param services - the running services.
 */
export function extraRoutes(router: Router, app: FolioApp, services: Services): void {
  void router;
  void app;
  void services;
}
