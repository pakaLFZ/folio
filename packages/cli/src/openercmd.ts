/**
 * `folio opener`, run on the user's own machine: open the browser when folio, tabula or paperbank on an ssh host asks
 * through the ssh session's return channel; `folio opener setup <host>` shares the secret with the host and prints the
 * ssh config lines (`spec/live/session-opener.md`).
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { browserCommand } from "./homecmd.js";
import { openerFile, readOpener, type OpenerConfig } from "./sessionopen.js";

const OPENER_PORT = 4329;
const BODY_LIMIT = 8192;

export const OPENER_USAGE =
  "usage: folio opener [--port N]\n       folio opener setup <ssh-host> [--remote-port N]\n  on your own machine: open the browser when folio on an ssh host asks through your ssh session";

/** The settings on this machine, made with a fresh secret the first time. */
export function ensureOpener(path = openerFile(), port = OPENER_PORT): OpenerConfig {
  const found = readOpener(path);
  if (found) return found;
  const made = { port, token: randomBytes(24).toString("hex") };
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(made, null, 2) + "\n", { mode: 0o600 });
  return made;
}

/** Only a page on the forwarded loopback is opened, never another site. */
export const openable = (url: string): boolean => /^http:\/\/(localhost|127\.0\.0\.1):\d+(\/[^\s]*)?$/.test(url);

function tokenMatches(sent: unknown, token: string): boolean {
  if (typeof sent !== "string" || sent.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(sent), Buffer.from(token));
}

async function readBody(req: IncomingMessage): Promise<string> {
  let text = "";
  for await (const chunk of req) if ((text += chunk).length > BODY_LIMIT) throw new Error("too large");
  return text;
}

function parseAsk(body: string): { token?: unknown; url?: unknown } | null {
  try {
    const parsed = JSON.parse(body) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as { token?: unknown; url?: unknown }) : null;
  } catch {
    return null;
  }
}

/** The opener's HTTP server: `POST /open` with {token, url}; 403 on a wrong secret, 400 on an address it will not open. */
export function openerServer(token: string, open: (url: string) => void): Server {
  return createServer(async (req, res) => {
    const body = req.method === "POST" && req.url === "/open" ? await readBody(req).catch(() => null) : null;
    const asked = body ? parseAsk(body) : null;
    if (!asked) return void res.writeHead(404).end();
    if (!tokenMatches(asked.token, token)) return void res.writeHead(403).end();
    if (typeof asked.url !== "string" || !openable(asked.url)) return void res.writeHead(400).end();
    open(asked.url);
    res.writeHead(200, { "content-type": "application/json" }).end('{"opened":true}');
  });
}

function openInBrowser(url: string): void {
  const browser = browserCommand(process.platform, { ...process.env, SSH_CONNECTION: "", SSH_TTY: "" }) ?? ["xdg-open"];
  spawn(browser[0]!, [...browser.slice(1), url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
}

/** The shell line run on the ssh host: writes its `~/.folio/opener.json` and prints the return channel's port. */
export function setupScript(token: string, remotePort?: number): string {
  const port = remotePort ? String(remotePort) : "$((40000 + $(id -u) % 20000))";
  return `umask 077 && mkdir -p ~/.folio && p=${port} && printf '{"port": %s, "token": "%s"}\\n' "$p" '${token}' > ~/.folio/opener.json && echo "$p"`;
}

function setup(host: string, remotePort: number | undefined, config: OpenerConfig): number {
  const sent = spawnSync("ssh", ["-o", "ClearAllForwardings=yes", host, setupScript(config.token, remotePort)], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  const port = /^(\d+)\s*$/m.exec(sent.stdout ?? "")?.[1];
  if (sent.status !== 0 || !port) return (process.stderr.write(`could not write ~/.folio/opener.json on ${host}\n`), 1);
  process.stdout.write(
    `wrote ~/.folio/opener.json on ${host}. Add to the "Host ${host}" block of ~/.ssh/config:\n    LocalForward 4320 127.0.0.1:4320\n    LocalForward 4321 127.0.0.1:4321\n    LocalForward 8890 127.0.0.1:8890\n    RemoteForward ${Number(port)} 127.0.0.1:${config.port}\nand keep folio opener running here (start it at login).\n`,
  );
  return 0;
}

export async function openerCommand(args: string[]): Promise<number> {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { port: { type: "string" }, "remote-port": { type: "string" } } });
  const config = ensureOpener(openerFile(), values.port ? Number(values.port) : OPENER_PORT);
  if (positionals[0] === "setup") {
    if (!positionals[1]) return (process.stderr.write(`${OPENER_USAGE}\n`), 1);
    return setup(positionals[1], values["remote-port"] ? Number(values["remote-port"]) : undefined, config);
  }
  if (positionals.length) return (process.stderr.write(`${OPENER_USAGE}\n`), 1);
  const server = openerServer(config.token, (url) => (openInBrowser(url), process.stdout.write(`${new Date().toISOString()} opened ${url}\n`)));
  await new Promise<void>((done, fail) => server.once("error", fail).listen(config.port, "127.0.0.1", done));
  process.stdout.write(`folio opener listening on 127.0.0.1:${config.port}; secret in ${openerFile()}\n`);
  await new Promise(() => undefined);
  return 0;
}
