/**
 * `folio serve`: run the server for a workspace on the fixed port band.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { join } from "node:path";
import { FolioApp, atomicWrite, createFolioServer, findWorkspace, formatJson, listenOnBand, loadConfig } from "@folio/server";
import { warnIfStale } from "./headless.js";
import { attachServices } from "./services.js";
import { skillHint } from "./skillcmd.js";

/**
 * Serve a workspace until interrupted.
 *
 * @param args - `[path] [--port N] [--host H] [--expose]`. `--expose` binds all
 *   interfaces and mounts the app behind a random path, printed once.
 * @returns never resolves while serving; 2 when no port is free.
 */
export async function serveCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { port: { type: "string" }, host: { type: "string" }, expose: { type: "boolean" } } });
  const config = loadConfig(findWorkspace(positionals[0] ?? "."));
  warnIfStale();
  if (values.port) config.port = Number(values.port);
  if (values.expose) config.host = values.host ?? "0.0.0.0";
  else if (values.host) config.host = values.host;
  const prefix = values.expose ? `/${randomBytes(18).toString("base64url")}` : "";
  const app = new FolioApp(config);
  app.watchPacks();
  app.watchDecks();
  const services = attachServices(app, true);
  const server = createFolioServer(app, { prefix, extraRoutes: services.routes });
  const port = await listenOnBand(server, config.host, config.port);
  services.setBase(`http://127.0.0.1:${port}${prefix}`);
  atomicWrite(join(config.root, ".folio", "server.json"), formatJson({ port, prefix, pid: process.pid, host: config.host, at: new Date().toISOString() }));
  const shown = config.host === "0.0.0.0" ? "<this-host>" : config.host === "127.0.0.1" ? "localhost" : config.host;
  process.stdout.write(`folio serving ${config.root} at http://${shown}:${port}${prefix}/\n`);
  for (const store of app.workspace.decks.values()) process.stdout.write(`  /${store.token}/  ${store.deck.title}  (${store.dir})\n`);
  for (const [name, problems] of app.workspace.packProblems) process.stdout.write(`  pack ${name} not loaded: ${problems.join("; ")}\n`);
  const hint = skillHint(config.root);
  if (hint) process.stdout.write(`${hint}\n`);
  const stop = async () => {
    await services.close();
    await app.close();
    server.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  return new Promise(() => {});
}
