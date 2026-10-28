/**
 * `folio folder`: a folder is a directory under `decks/` that holds decks, the
 * way a folder does. `create` makes the folder (and its `folder.json`
 * marker), `list` prints each folder with its decks, and `move` renames a
 * deck's folder into or out of a folder, keeping its token.
 */
import { parseArgs } from "node:util";
import { createFolder, deckRow, findWorkspace, listFolders, loadConfig, moveDeckIntoFolder, relative, Workspace } from "@folio/server";
import { openDeck } from "./deckcmds.js";

const USAGE = "usage: folio folder create <name>\n       folio folder list [--json]\n       folio folder move <deck> --into <name> | --out";

/** Open the workspace around the current folder. */
function workspaceOf(cwd: string): Workspace {
  return new Workspace(loadConfig(findWorkspace(cwd)));
}

/** `folio folder create <name> | list [--json] | move <deck> --into <name> | --out` */
export async function folderCommand(args: string[]): Promise<number> {
  if (args[0] === "create") return createCommand(args.slice(1));
  if (args[0] === "list") return listCommand(args.slice(1));
  if (args[0] === "move") return moveCommand(args.slice(1));
  throw new Error(USAGE);
}

/** `folio folder create <name>`: the folder and its `folder.json`. */
async function createCommand(args: string[]): Promise<number> {
  const { positionals } = parseArgs({ args, allowPositionals: true, options: {} });
  if (!positionals[0]) throw new Error("usage: folio folder create <name>");
  const workspace = workspaceOf(process.cwd());
  const made = createFolder(workspace.config, positionals[0]);
  process.stdout.write(`created ${relative(workspace.config.root, made.dir)}\n`);
  return 0;
}

/** `folio folder list [--json]`: every folder with its decks, empty ones included. */
async function listCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, allowPositionals: true, options: { json: { type: "boolean" } } });
  const workspace = workspaceOf(process.cwd());
  const folders = listFolders(workspace).map(({ name, decks }) => ({ name, decks: decks.map((store) => deckRow(store, workspace.config.decksDir)) }));
  if (values.json) return (process.stdout.write(`${JSON.stringify({ folders })}\n`), 0);
  if (!folders.length) return (process.stdout.write("no folders\n"), 0);
  for (const folder of folders) {
    process.stdout.write(`${folder.name}\n`);
    for (const deck of folder.decks) process.stdout.write(`  ${deck.token} ${deck.title}\n`);
    if (!folder.decks.length) process.stdout.write("  (empty)\n");
  }
  return 0;
}

/** `folio folder move <deck> --into <name> | --out`: rename the deck's folder, token unchanged. */
async function moveCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { into: { type: "string" }, out: { type: "boolean" } } });
  const deck = positionals[0];
  if (!deck || (values.into && values.out) || (!values.into && !values.out)) throw new Error("usage: folio folder move <deck> --into <name> | --out");
  const { workspace, store } = openDeck(deck);
  const moved = await moveDeckIntoFolder(store, values.out ? null : values.into!, workspace.config);
  process.stdout.write(`${relative(workspace.config.root, store.dir)} -> ${relative(workspace.config.root, moved.dir)}\n`);
  return 0;
}
