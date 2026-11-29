/**
 * `folio connect <ssh-host>`, run on the user's own machine: start or find folio on the host, forward its port here
 * and open the deck list in this machine's browser (`spec/live/session-opener.md`).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { parseArgs } from "node:util";
import { browserCommand } from "./homecmd.js";
import { forwardArgs } from "./sshline.js";

const REACH_MS = 20_000;

export const CONNECT_USAGE =
  "usage: folio connect <ssh-host> [workspace] [--local-port N] [--no-open]\n  start or find folio on an ssh host, forward its port here and open it in this machine's browser";

/** The server's address in what `folio` printed on the host. */
export function parseRemoteBase(text: string): { base: string; port: number } | null {
  const hit = /(?:folio is serving|started folio for) .* at (http:\/\/127\.0\.0\.1:(\d+)\S*?)\/?\s*$/m.exec(text);
  return hit ? { base: hit[1]!, port: Number(hit[2]) } : null;
}

export function remoteCommand(workspace?: string): string {
  const cd = workspace ? `cd '${workspace.replace(/'/g, "'\\''")}' && ` : "";
  return `bash -lc "${cd}FOLIO_NO_OPEN=1 folio"`;
}

function portFree(port: number): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer().once("error", () => done(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => done(true)));
  });
}

async function pickLocalPort(wanted: number): Promise<number> {
  if (await portFree(wanted)) return wanted;
  return new Promise((done, fail) => {
    const probe = createServer().once("error", fail);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => done(port));
    });
  });
}

async function reachable(url: string, ssh: ChildProcess): Promise<boolean> {
  for (const deadline = Date.now() + REACH_MS; Date.now() < deadline && ssh.exitCode === null; await new Promise((r) => setTimeout(r, 400))) {
    const ok = await fetch(`${url}api/whoami`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok).catch(() => false);
    if (ok) return true;
  }
  return false;
}

export async function connectCommand(args: string[]): Promise<number> {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { "local-port": { type: "string" }, "no-open": { type: "boolean" } } });
  const host = positionals[0];
  if (!host) return (process.stderr.write(`${CONNECT_USAGE}\n`), 1);
  process.stdout.write(`asking ${host} for its folio server\n`);
  const remote = spawnSync("ssh", ["-tt", "-o", "LogLevel=ERROR", host, remoteCommand(positionals[1])], { encoding: "utf8", stdio: ["inherit", "pipe", "pipe"] });
  const found = parseRemoteBase(`${remote.stdout ?? ""}`);
  if (!found) return (process.stderr.write(`no folio server address came back from ${host}:\n${remote.stdout ?? ""}${remote.stderr ?? ""}`), 1);
  const local = values["local-port"] ? Number(values["local-port"]) : await pickLocalPort(found.port);
  const ssh = spawn("ssh", forwardArgs(host, found.port, local), { stdio: "inherit" });
  process.once("exit", () => ssh.kill());
  for (const signal of ["SIGTERM", "SIGHUP"] as const) process.once(signal, () => (ssh.kill(), process.exit(1)));
  const url = `${found.base.replace("127.0.0.1", "localhost").replace(`:${found.port}`, `:${local}`)}/`;
  if (!(await reachable(url.replace("localhost", "127.0.0.1"), ssh))) {
    ssh.kill();
    return (process.stderr.write(`the forward to ${host} port ${found.port} did not answer on local port ${local}\n`), 1);
  }
  const browser = values["no-open"] ? null : browserCommand();
  if (browser) spawn(browser[0]!, [...browser.slice(1), url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  process.stdout.write(`${browser ? "opened" : "open"} ${url} (forwarded to ${host} port ${found.port}); Ctrl-C closes the forward\n`);
  let closed = false;
  process.once("SIGINT", () => ((closed = true), ssh.kill()));
  await new Promise((done) => ssh.once("exit", done));
  if (closed) return (process.stdout.write("forward closed\n"), 0);
  process.stderr.write(`the ssh forward to ${host} ended (exit ${ssh.exitCode}); run folio connect ${host} again\n`);
  return 1;
}
