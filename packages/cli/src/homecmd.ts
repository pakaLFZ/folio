/**
 * `folio` alone: open the deck list of this workspace, or of the default one,
 * starting its server in the background when none runs; `folio stop` stops it
 * (`spec/live/home.md`).
 */
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ensureChromium, findWorkspace, folioVersion, loadConfig, loadPlaywright, readJson } from "@folio/server";
import { older, startedWith, workspaceWithDecks } from "./hostworkspace.js";
import { openChecked } from "./opencmd.js";
import { findServer } from "./queuecmds.js";

const SHIPPED_PACK = fileURLToPath(new URL("../../../templates/lectern/", import.meta.url));
const START_MS = 20_000;
const STOP_MS = 15_000;
export const HOME_PORT = 4320;
const WORKSPACE_TOML = `[workspace]\ndecks = "decks"\ntemplates = "templates"\n\n[server]\nport = ${HOME_PORT}\n`;

/** Where `folio` alone works outside any workspace. */
export function defaultWorkspace(home = homedir(), env = process.env): string {
  if (env.FOLIO_HOME) return env.FOLIO_HOME;
  return existsSync(join(home, "Documents")) ? join(home, "Documents", "folio") : join(home, "folio-decks");
}

/**
 * Make a workspace with `folio.toml` and the shipped `lectern` pack, unless it has a `folio.toml` already.
 *
 * @returns true when it was made now.
 */
export function ensureWorkspace(dir: string, pack = SHIPPED_PACK): boolean {
  if (existsSync(join(dir, "folio.toml"))) return false;
  mkdirSync(join(dir, "decks"), { recursive: true });
  writeFileSync(join(dir, "folio.toml"), WORKSPACE_TOML);
  if (existsSync(pack)) cpSync(pack, join(dir, "templates", "lectern"), { recursive: true });
  return true;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Downloads Chromium here, in the caller's terminal, rather than leaving the first PDF/PPTX/shot to do it inside the background server. A refusal (opt-out or a failed download) only warns: browsing decks needs no browser. */
async function downloadChromiumHere(): Promise<void> {
  try {
    await ensureChromium(await loadPlaywright());
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
  }
}

/** Start `folio serve <root>` detached, its output in `.folio/serve.log`; resolves with the base URL once it answers. With `FOLIO_SAY_PID` its process id is printed at once, so the desktop app can end a server that is still starting. */
async function startServer(config: { root: string; port: number }): Promise<string> {
  mkdirSync(join(config.root, ".folio"), { recursive: true });
  const log = join(config.root, ".folio", "serve.log");
  const out = openSync(log, "w");
  const server = spawn(process.execPath, [process.argv[1]!, "serve", config.root, "--port", String(config.port)], { detached: true, stdio: ["ignore", out, out], windowsHide: true });
  server.unref();
  if (process.env.FOLIO_SAY_PID) process.stdout.write(`folio starting ${config.root} (pid ${server.pid})\n`);
  for (const deadline = Date.now() + START_MS; Date.now() < deadline; await sleep(300)) {
    const base = await findServer({ config });
    if (base) return base;
  }
  const tail = readFileSync(log, "utf8").trim().split("\n").slice(-8).join("\n");
  throw new Error(`the server did not answer within ${START_MS / 1000} s; ${log} ends with:\n${tail}`);
}

/** The command that opens a URL in this machine's browser, or null when there is none to open here. */
export function browserCommand(platform = process.platform, env = process.env): string[] | null {
  if (env.SSH_CONNECTION || env.SSH_TTY) return null;
  if (platform === "darwin") return ["open"];
  if (platform === "win32") return ["rundll32", "url.dll,FileProtocolHandler"];
  if (!env.DISPLAY && !env.WAYLAND_DISPLAY) return null;
  return spawnSync("xdg-open", ["--version"], { stdio: "ignore" }).error ? null : ["xdg-open"];
}

/** Open the deck list in the local browser, else through VS Code's forward, checked, else print it. */
async function openHome(base: string): Promise<void> {
  if (process.env.FOLIO_NO_OPEN) return void process.stdout.write(`open ${base}/ in a browser\n`);
  const browser = browserCommand();
  if (browser) {
    spawn(browser[0]!, [...browser.slice(1), `${base}/`], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    process.stdout.write(`opened ${base}/\n`);
  } else if (process.env.SSH_CONNECTION || process.env.SSH_TTY) await openChecked(base);
  else process.stdout.write(`open ${base}/ in a browser\n`);
}

interface ServerRecord {
  pid: number;
  port: number;
  version?: string;
}

const recordOf = (root: string) => readJson<ServerRecord | null>(join(root, ".folio", "server.json"), null);

/** While it stands, another server is taking the old one's place: what waits on the old one waits for it (`movedOn`). */
const movingFile = (root: string) => join(root, ".folio", "moving");

/** After a server's stream has ended: the address of the server that took its place, or null when it was stopped for good. */
export async function movedOn(root: string): Promise<string | null> {
  for (let i = 0; i < 200 && existsSync(movingFile(root)); i += 1) await sleep(200);
  return findServer({ config: loadConfig(root) });
}

/**
 * Start this folio in the place of an older one that serves the workspace, on the same port; when it does not start, the older
 * one is started again.
 *
 * @returns the address, and whether it is this folio's now.
 */
async function takeOver(config: { root: string; port: number }, running: string): Promise<string> {
  const record = recordOf(config.root);
  if (!record || !older(record.version ?? "", folioVersion())) return running;
  const before = startedWith(record.pid);
  writeFileSync(movingFile(config.root), `${process.pid}\n`);
  try {
    if ((await stopCommand([config.root])) !== 0) return running;
    try {
      const base = await startServer({ ...config, port: record.port });
      process.stdout.write(`folio moved from ${record.version ?? "an older one"} to ${folioVersion()}\n`);
      return base;
    } catch (error) {
      if (!before) throw error;
      spawn(before[0]!, before.slice(1), { detached: true, stdio: "ignore", cwd: homedir(), windowsHide: true }).unref();
      for (const deadline = Date.now() + START_MS; Date.now() < deadline; await sleep(300)) {
        const base = await findServer({ config });
        if (!base) continue;
        process.stdout.write(`folio ${folioVersion()} did not start, so the older one goes on: ${(error as Error).message.split("\n")[0]}\n`);
        return base;
      }
      throw error;
    }
  } finally {
    rmSync(movingFile(config.root), { force: true });
  }
}

/**
 * `folio` alone, in a terminal. The desktop app runs it too: with `FOLIO_FIND` it serves the workspace that has decks,
 * `FOLIO_HOME` first, and with `FOLIO_TAKE_OVER` in the place of an older server.
 */
export async function homeCommand(): Promise<number> {
  const here = findWorkspace(".");
  const found = process.env.FOLIO_FIND ? workspaceWithDecks(process.env.FOLIO_HOME) : null;
  const root = found ?? (existsSync(join(here, "folio.toml")) && !process.env.FOLIO_FIND ? here : defaultWorkspace());
  if (ensureWorkspace(root)) process.stdout.write(`made the folio workspace ${root} with the lectern pack\n`);
  const config = loadConfig(root);
  const running = await findServer({ config });
  if (!running && !process.env.FOLIO_NO_OPEN) await downloadChromiumHere();
  const base = running ? (process.env.FOLIO_TAKE_OVER ? await takeOver(config, running) : running) : await startServer(config);
  process.stdout.write(`${running ? "folio is serving" : "started folio for"} ${root} at ${base}/\n`);
  await openHome(base);
  process.stdout.write("the server keeps running; folio stop stops it\n");
  return 0;
}

/** `folio stop [workspace]`: exit 0 once the server's process is gone, 1 when none runs. */
export async function stopCommand(args: string[]): Promise<number> {
  const { positionals } = parseArgs({ args, allowPositionals: true });
  const found = findWorkspace(positionals[0] ?? ".");
  const root = existsSync(join(found, "folio.toml")) || positionals[0] ? found : defaultWorkspace();
  const record = recordOf(root);
  const alive = (pid: number) => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  if (!record || !alive(record.pid)) {
    process.stderr.write(`no folio server is running for ${root}\n`);
    return 1;
  }
  process.kill(record.pid, "SIGTERM");
  for (const deadline = Date.now() + STOP_MS; Date.now() < deadline; await sleep(200)) {
    if (!alive(record.pid)) return (process.stdout.write(`stopped the folio server for ${root} (pid ${record.pid})\n`), 0);
  }
  process.stderr.write(`the folio server (pid ${record.pid}) is still running after ${STOP_MS / 1000} s\n`);
  return 1;
}
