/**
 * `folio project`: a project is a folder under `decks/` that holds decks, the
 * way a folder does. `create` makes the folder (and its `project.json`
 * marker), `list` prints each project with its decks, and `move` renames a
 * deck's folder into or out of a project, keeping its token.
 */
import { parseArgs } from "node:util";
import { createProject, deckRow, findWorkspace, listProjects, loadConfig, moveDeckIntoProject, relative, Workspace } from "@folio/server";
import { openDeck } from "./deckcmds.js";

const USAGE = "usage: folio project create <name>\n       folio project list [--json]\n       folio project move <deck> --into <name> | --out";

/** Open the workspace around the current folder. */
function workspaceOf(cwd: string): Workspace {
  return new Workspace(loadConfig(findWorkspace(cwd)));
}

/** `folio project create <name> | list [--json] | move <deck> --into <name> | --out` */
export async function projectCommand(args: string[]): Promise<number> {
  if (args[0] === "create") return createCommand(args.slice(1));
  if (args[0] === "list") return listCommand(args.slice(1));
  if (args[0] === "move") return moveCommand(args.slice(1));
  throw new Error(USAGE);
}

/** `folio project create <name>`: the project folder and its `project.json`. */
async function createCommand(args: string[]): Promise<number> {
  const { positionals } = parseArgs({ args, allowPositionals: true, options: {} });
  if (!positionals[0]) throw new Error("usage: folio project create <name>");
  const workspace = workspaceOf(process.cwd());
  const made = createProject(workspace.config, positionals[0]);
  process.stdout.write(`created ${relative(workspace.config.root, made.dir)}\n`);
  return 0;
}

/** `folio project list [--json]`: every project with its decks, empty ones included. */
async function listCommand(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, allowPositionals: true, options: { json: { type: "boolean" } } });
  const workspace = workspaceOf(process.cwd());
  const projects = listProjects(workspace).map(({ name, decks }) => ({ name, decks: decks.map((store) => deckRow(store, workspace.config.decksDir)) }));
  if (values.json) return (process.stdout.write(`${JSON.stringify({ projects })}\n`), 0);
  if (!projects.length) return (process.stdout.write("no projects\n"), 0);
  for (const project of projects) {
    process.stdout.write(`${project.name}\n`);
    for (const deck of project.decks) process.stdout.write(`  ${deck.token} ${deck.title}\n`);
    if (!project.decks.length) process.stdout.write("  (empty)\n");
  }
  return 0;
}

/** `folio project move <deck> --into <name> | --out`: rename the deck's folder, token unchanged. */
async function moveCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { into: { type: "string" }, out: { type: "boolean" } } });
  const deck = positionals[0];
  if (!deck || (values.into && values.out) || (!values.into && !values.out)) throw new Error("usage: folio project move <deck> --into <name> | --out");
  const { workspace, store } = openDeck(deck);
  const moved = moveDeckIntoProject(store, values.out ? null : values.into!, workspace.config);
  process.stdout.write(`${relative(workspace.config.root, store.dir)} -> ${relative(workspace.config.root, moved.dir)}\n`);
  return 0;
}
