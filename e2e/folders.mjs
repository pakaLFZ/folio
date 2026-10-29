// The landing page's folders: a folder is a directory under decks/ that holds
// decks. The home list browses folders like File Explorer: New folder makes
// an empty folder row, clicking it opens the folder (`?folder=`), Up returns
// to the top; a deck row's Move control puts the deck into a folder and back
// out without changing its token; search at the top finds decks in any
// folder; and a move made by the CLI regroups live, no reload.
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { start, workspace } from "./lib/server.mjs";

const ws = workspace({ decks: ["example"] });
const server = await start(ws);
const { base, root } = server;
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));

const apiDecks = async () => (await (await fetch(`${base}/api/decks`)).json()).decks;
/** The deck's row from /api/decks once its folder is `folder`, or its last row after 8 s. */
async function deckIn(token, folder) {
  let row;
  for (const end = Date.now() + 8000; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
    row = (await apiDecks()).find((d) => d.token === token);
    if (row?.folder === folder) return row;
  }
  return row;
}
const rows = () => page.locator("ul li").allInnerTexts();
const exampleRow = () => page.locator("ul li", { hasText: "Example deck" });

await page.goto(`${base}/`, { waitUntil: "load" });
await page.locator("ul li a").first().waitFor();
const exampleToken = server.token("example");

await page.getByRole("button", { name: "New folder" }).click();
await page.getByRole("textbox").fill("Research");
await page.getByRole("button", { name: "Create" }).click();
await page.getByRole("button", { name: "Open folder Research" }).waitFor();
check("New folder makes an empty Research folder row", existsSync(join(root, "decks/research/folder.json")), JSON.stringify(await rows()));

await exampleRow().hover();
await page.getByRole("button", { name: "Move Example deck to a folder" }).click();
await page.getByRole("radio", { name: "Research" }).click();
const moved = await deckIn(exampleToken, "Research");
await page.getByLabel("Move Example deck", { exact: true }).waitFor({ state: "hidden" });
await exampleRow().waitFor({ state: "detached" });
check("Move puts the deck into Research, off the top level, with its token unchanged", moved?.folder === "Research" && moved?.token === exampleToken, JSON.stringify({ moved, rows: await rows() }));

await page.getByRole("button", { name: "Open folder Research" }).click();
await exampleRow().waitFor();
check("clicking a folder opens it at ?folder=", new URL(page.url()).searchParams.get("folder") === "Research", page.url());

await exampleRow().hover();
await page.getByRole("button", { name: "Move Example deck to a folder" }).click();
await page.getByRole("radio", { name: "No folder" }).click();
const out = await deckIn(exampleToken, null);
await page.getByLabel("Move Example deck", { exact: true }).waitFor({ state: "hidden" });
await exampleRow().waitFor({ state: "detached" });
check("Move out takes the deck out of the open folder, token unchanged", out?.folder === null && out?.token === exampleToken, JSON.stringify({ out, rows: await rows() }));
await page.getByText("This folder is empty.").waitFor();

await page.getByRole("button", { name: "Up" }).click();
await exampleRow().waitFor();
check("Up returns to the top level, where the deck is again", !new URL(page.url()).searchParams.has("folder"), page.url());

await page.getByRole("searchbox", { name: "Search decks" }).fill("example");
const foundWhileSearching = await page.locator("ul li", { hasText: "Example deck" }).count();
check("search still finds a deck across groups", foundWhileSearching === 1, String(foundWhileSearching));

server.cli(["folder", "create", "Cli"]);
server.cli(["folder", "move", "decks/example", "--into", "Cli"]);
const cliMoved = await deckIn(exampleToken, "Cli");
check("a deck moved by the CLI regroups live with its token unchanged", cliMoved?.folder === "Cli" && cliMoved?.token === exampleToken, JSON.stringify(cliMoved));

await browser.close();
await server.stop();
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
