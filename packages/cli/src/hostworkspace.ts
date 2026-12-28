/**
 * What the desktop app asks of the folio on a computer (`spec/live/home.md`): the workspace a person already has there, so that no
 * empty one is made beside it, and whether the server that serves it is older than this folio.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

/** How many folders deep decks lie in a workspace. */
const DEEP = 4;
/** Where programs put what they throw away; a workspace there is a try-out, never the user's. */
const PASSING = /^(\/private)?(\/tmp|\/var\/tmp|\/var\/folders)\//;

function folders(dir: string): string[] {
  const found: string[] = [];
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory() && !entry.name.startsWith(".")) found.push(join(dir, entry.name));
  } catch {
    return [];
  }
  return found;
}

/** How many decks a workspace holds. */
export function decksIn(root: string): number {
  let count = 0;
  const look = (dir: string, left: number) => {
    if (existsSync(join(dir, "deck.json"))) return void (count += 1);
    if (left) for (const each of folders(dir)) look(each, left - 1);
  };
  look(join(root, "decks"), DEEP);
  return count;
}

/** The folders folio servers of this user serve now, read from what their processes were started with. */
function served(): string[] {
  if (process.platform === "win32") return [];
  const listed = spawnSync("ps", ["-u", String(process.getuid!()), "-o", "args="], { encoding: "utf8" }).stdout ?? "";
  const found: string[] = [];
  for (const line of listed.split("\n")) {
    const dir = /folio(?:\.mjs)? serve (\/.+?)(?: --.*)?$/.exec(line.trim())?.[1];
    if (dir && !PASSING.test(dir)) found.push(dir);
  }
  return found;
}

/** Of some folders, the workspace with the most decks, the first of equals; null when none has any. */
function fullest(places: string[]): string | null {
  const seen = new Set<string>();
  let best: { root: string; decks: number } | null = null;
  for (const place of places) {
    if (!place || !existsSync(join(place, "folio.toml"))) continue;
    const root = realpathSync(place);
    if (seen.has(root)) continue;
    seen.add(root);
    const decks = decksIn(root);
    if (decks > (best?.decks ?? 0)) best = { root, decks };
  }
  return best?.root ?? null;
}

/**
 * The user's workspace: the one asked for if it has decks, else the fullest in the home folder, two folders deep, else the
 * fullest a server of theirs serves elsewhere.
 *
 * @returns null when there are no decks anywhere.
 */
export function workspaceWithDecks(asked: string | undefined, home = homedir()): string | null {
  if (asked && decksIn(resolve(asked))) return resolve(asked);
  const places = [join(home, "Documents", "folio"), join(home, "folio-decks")];
  for (const near of folders(home)) places.push(near, ...folders(near));
  return fullest(places) ?? fullest(served());
}

/** What a process was started with, or null where the system does not say. */
export function startedWith(pid: number): string[] | null {
  try {
    return readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean);
  } catch {
    if (process.platform === "win32") return null;
    const line = spawnSync("ps", ["-ww", "-o", "args=", "-p", String(pid)], { encoding: "utf8" }).stdout?.trim();
    return line ? line.split(" ") : null;
  }
}

/** Whether version `a` comes before `b`; a server that recorded none is from before versions were recorded. */
export function older(a: string, b: string): boolean {
  const [x, y] = [a.split("."), b.split(".")];
  for (let i = 0; i < 3; i += 1) {
    const [m, n] = [parseInt(x[i] || "-1", 10), parseInt(y[i] || "-1", 10)];
    if (m !== n) return m < n;
  }
  return false;
}
