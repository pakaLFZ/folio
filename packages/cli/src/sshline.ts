/**
 * The ssh forward a user runs on their own machine to reach a folio server on an ssh host, and the advice that
 * names it (`spec/live/session-opener.md`).
 */
import { hostname, userInfo } from "node:os";

/** Whether this process arrived over SSH, and so is a forward away from the user's browser. */
export const overSsh = (env: NodeJS.ProcessEnv = process.env): boolean => !!(env.SSH_CONNECTION || env.SSH_TTY);

/** Whether this process runs in a plain ssh terminal, not one inside VS Code: there the user's browser is reached only through the session's opener, and a VS Code window elsewhere is not the user's screen. */
export const plainSsh = (env: NodeJS.ProcessEnv = process.env): boolean => overSsh(env) && !env.VSCODE_IPC_HOOK_CLI && env.TERM_PROGRAM !== "vscode";

const FORWARD_OPTIONS = ["-N", "-o", "ExitOnForwardFailure=yes", "-o", "ServerAliveInterval=30"];

/** The ssh arguments that forward local port `local` to `remote` on the host's loopback. */
export function forwardArgs(host: string, remote: number, local = remote): string[] {
  return [...FORWARD_OPTIONS, "-L", `${local}:127.0.0.1:${remote}`, host];
}

/** The whole ssh command the user runs on their machine to forward `port`. */
export function forwardLine(port: number | string, host = hostname(), user = userInfo().username): string {
  return `ssh ${forwardArgs(`${user}@${host}`, Number(port)).join(" ")}`;
}

/** What to run on the laptop when nothing could open `url` from here. */
export function sshAdvice(url: string, host = hostname(), user = userInfo().username): string {
  const port = new URL(url).port;
  return `On your laptop run:\n  ${forwardLine(port, host, user)}\n  then open ${url.replace("127.0.0.1", "localhost")}\nor let folio do both: folio connect ${user}@${host}\n`;
}
