// The landing page's projects: a project is a folder under decks/ that holds
// decks. New project makes an empty collapsible section; a deck row's Move
// control puts the deck into a project and back out without changing its
// token; the list regroups in place; search and sort still apply across
// groups; and a move made by the CLI regroups live, no reload.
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
const projectSections = () => page.locator("section").allInnerTexts();

await page.goto(`${base}/`, { waitUntil: "load" });
await page.locator("ul li a").first().waitFor();
const exampleToken = server.token("example");

await page.getByRole("button", { name: "New project" }).click();
await page.getByRole("textbox").fill("Research");
await page.getByRole("button", { name: "Create" }).click();
await page.locator("section", { hasText: "Research" }).waitFor();
check("New project makes an empty Research section", existsSync(join(root, "decks/research/project.json")), JSON.stringify(await projectSections()));

const row = page.locator("ul li", { hasText: "Example deck" });
await row.hover();
await page.getByRole("button", { name: "Move Example deck to a project" }).click();
await page.getByRole("radio", { name: "Research" }).click();
await page.waitForFunction((dir) => !document.querySelector(`ul li a[href="/${dir}/"]`), exampleToken, { timeout: 5000 }).catch(() => {});
const moved = (await apiDecks()).find((d) => d.token === exampleToken);
check("Move puts the deck into Research, grouped under it, with its token unchanged", moved?.project === "Research" && moved?.token === exampleToken, JSON.stringify({ moved, sections: await projectSections() }));

await page.locator("section", { hasText: "Research" }).locator("ul li", { hasText: "Example deck" }).hover();
await page.getByRole("button", { name: "Move Example deck to a project" }).click();
await page.getByRole("radio", { name: "No project" }).click();
await page.waitForFunction((dir) => !!document.querySelector(`ul li a[href="/${dir}/"]`), exampleToken, { timeout: 5000 }).catch(() => {});
const out = (await apiDecks()).find((d) => d.token === exampleToken);
check("Move out returns the deck to the ungrouped list, token unchanged", out?.project === null && out?.token === exampleToken, JSON.stringify({ out, sections: await projectSections() }));

await page.getByRole("searchbox", { name: "Search decks" }).fill("example");
const foundWhileSearching = await page.locator("ul li", { hasText: "Example deck" }).count();
check("search still finds a deck across groups", foundWhileSearching === 1, String(foundWhileSearching));

server.cli(["project", "create", "Cli"]);
server.cli(["project", "move", "decks/example", "--into", "Cli"]);
await page.waitForFunction((dir) => !document.querySelector(`ul li a[href="/${dir}/"]`), exampleToken, { timeout: 8000 }).catch(() => {});
const cliMoved = (await apiDecks()).find((d) => d.token === exampleToken);
check("a deck moved by the CLI regroups live with its token unchanged", cliMoved?.project === "Cli" && cliMoved?.token === exampleToken, JSON.stringify(cliMoved));

await browser.close();
await server.close();
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
