/**
 * Opening a page in the browser of the machine an SSH session came from, through that session
 * (`spec/live/session-opener.md`). The session carries two forwards set in the user's ssh config: the server's port
 * home (`LocalForward 4320 127.0.0.1:4320`) and a return channel to `folio opener` on the user's machine
 * (`RemoteForward`). Both ends share a secret in `~/.folio/opener.json`.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ASK_MS = 2000;

/** What `~/.folio/opener.json` holds: the return channel's port and the shared secret. */
export interface OpenerConfig {
  port: number;
  token: string;
}

export const openerFile = (home = homedir()): string => join(home, ".folio", "opener.json");

/** The opener settings, or null when the file is missing, unreadable or incomplete. */
export function readOpener(path = openerFile()): OpenerConfig | null {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<OpenerConfig>;
    return typeof parsed.port === "number" && typeof parsed.token === "string" && parsed.token ? { port: parsed.port, token: parsed.token } : null;
  } catch {
    return null;
  }
}

/** The address as the user's machine reaches it through the session's `LocalForward`: the same port on localhost. */
export const homeAddress = (url: string): string => url.replace("//127.0.0.1:", "//localhost:");

/**
 * Ask `folio opener` on the user's machine to open `url`, through the session's return channel.
 *
 * @returns the address opened, or null when there is no channel or it refused.
 */
export async function openThroughSession(url: string, config: OpenerConfig | null = readOpener()): Promise<string | null> {
  if (!config) return null;
  const address = homeAddress(url);
  const res = await fetch(`http://127.0.0.1:${config.port}/open`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: config.token, url: address }),
    signal: AbortSignal.timeout(ASK_MS),
  }).catch(() => null);
  return res?.ok ? address : null;
}
