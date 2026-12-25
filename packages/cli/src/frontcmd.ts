/**
 * Two commands the desktop app runs (spec/live/front.md, spec/live/offline.md):
 * `folio front` serves this folio's pages for whichever device the app shows,
 * and `folio offline install` puts a downloaded deck export in place of the
 * deck's copy, unless the copy holds edits that were not sent yet.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { createInterface } from "node:readline";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isToken, parsePackRef } from "@folio/core";
import { copyDir, copyTokens, DeckStore, Front, frontVersion, marksOf, readJson, renameRetrying, unsentEdits, writeMarks, type FrontDevice } from "@folio/server";
import { importDeckCommand } from "./deckimport.js";

export const FRONT_USAGE = "usage: folio front [--port N]\n  run by the desktop app: serve this folio's pages for the device named on its input, one JSON line per change";
export const OFFLINE_USAGE = "usage: folio offline install <file.folio.zip> --root COPIES --token DECK8\n  run by the desktop app: put a deck export in place of the deck's saved copy, unless the copy holds unsent edits (exit 5)";
/** The exit code for a copy left alone because it holds unsent edits. */
export const UNSENT = 5;

/** Listen on the port asked for, or on a free one when it is taken; the address stays the same between runs, so the page's kept choices do too. */
async function listen(front: Front, port: number): Promise<number> {
  const attempt = (at: number) => new Promise<void>((done, fail) => {
    front.server.once("error", fail);
    front.server.listen(at, "127.0.0.1", () => (front.server.off("error", fail), done()));
  });
  await attempt(port).catch(() => attempt(0));
  return (front.server.address() as { port: number }).port;
}

/** `folio front [--port N]`: prints `{"url"}`, then reads one device per line as JSON and ends with its input. */
export async function frontCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: { port: { type: "string", default: "4319" } } });
  const front = new Front();
  const port = await listen(front, Number(values.port));
  process.stdout.write(`${JSON.stringify({ url: `http://127.0.0.1:${port}/`, version: frontVersion() })}\n`);
  for await (const line of createInterface({ input: process.stdin })) {
    try {
      if (line.trim()) front.show(JSON.parse(line) as FrontDevice);
    } catch (error) {
      process.stderr.write(`front: ${(error as Error).message}\n`);
    }
  }
  front.close();
  return 0;
}

/** Put the pack that came with a deck beside the copies; one of another version that other copies use stays, and the deck is refused. */
function installPack(root: string, staging: string, token: string): void {
  for (const name of readdirSync(join(staging, "templates"))) {
    const target = join(root, "templates", name);
    const version = (dir: string) => readJson<{ version?: number }>(join(dir, "pack.json"), {}).version;
    if (existsSync(target) && version(target) !== version(join(staging, "templates", name))) {
      const users = copyTokens(root).filter((t) => t !== token && parsePackRef(new DeckStore(copyDir(root, t)).deck.template).name === name);
      if (users.length) throw new Error(`the copies of ${users.join(", ")} use ${name}@${version(target)}; open them once to refresh them`);
    }
    if (existsSync(target)) rmSync(target, { recursive: true });
    renameSync(join(staging, "templates", name), target);
  }
}

/** Put a folder in another's place; when that fails the old one goes back. */
function swapFolder(target: string, fresh: string, aside: string): void {
  const had = existsSync(target);
  if (had) renameRetrying(target, aside);
  try {
    renameRetrying(fresh, target);
  } catch (error) {
    if (had) renameRetrying(aside, target);
    throw error;
  }
}

/** `folio offline install <zip> --root COPIES --token DECK8` */
export async function offlineCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { root: { type: "string" }, token: { type: "string" } } });
  const [verb, zip] = positionals;
  if (verb !== "install" || !zip || !values.root || !isToken(values.token ?? "")) throw new Error(OFFLINE_USAGE);
  const root = resolve(values.root);
  const token = values.token!;
  const staging = join(root, `.incoming-${token}`);
  rmSync(staging, { recursive: true, force: true });
  try {
    await importDeckCommand([resolve(zip), "--into", staging, "--name", token]);
    if (unsentEdits(root, token)) {
      process.stdout.write(`the copy of ${token} holds edits not sent yet; it was left as it is\n`);
      return UNSENT;
    }
    for (const dir of ["decks", "templates"]) mkdirSync(join(root, dir), { recursive: true });
    if (!existsSync(join(root, "folio.toml"))) copyFileSync(join(staging, "folio.toml"), join(root, "folio.toml"));
    installPack(root, staging, token);
    swapFolder(copyDir(root, token), join(staging, "decks", token), join(staging, "before"));
    const target = copyDir(root, token);
    writeMarks(root, token, marksOf(new DeckStore(target)));
    return 0;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
