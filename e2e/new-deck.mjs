// The landing page's New deck button, on its own copy of decks/example: the rows carry no counts, the popover
// offers the workspace's pack and the built-in plain@1 (chosen by default), Create makes decks/<slug>/ on the
// running server and lands in its editor, and a second deck of the same title is refused by name in the popover.
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { serve } from "./lib/server.mjs";

const server = await serve({ decks: ["example"] });
const { base, root } = server;
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));

await page.goto(`${base}/`, { waitUntil: "load" });
const row = page.locator("ul li a").first();
await row.waitFor();
const rowText = await row.innerText();
check("a deck row shows its title and address and no counts", !/slides|open|warnings/.test(rowText) && /\/[0-9a-f]{8}\//.test(rowText), JSON.stringify(rowText));

const openForm = async () => {
  await page.getByRole("button", { name: "New deck" }).click();
  await page.getByRole("radio", { name: "plain@1" }).waitFor();
};
await openForm();
const offered = await page.getByRole("radiogroup", { name: "Template" }).getByRole("radio").evaluateAll((els) => els.map((e) => `${e.closest("label").innerText}:${e.getAttribute("aria-checked")}`));
check("the template list holds the workspace's pack and the built-in plain@1, plain@1 chosen", JSON.stringify(offered) === JSON.stringify(["nus-icl@2:false", "plain@1:true"]), JSON.stringify(offered));

await page.getByRole("textbox").fill("Group meeting");
await page.getByRole("button", { name: "Create" }).click();
await page.waitForURL((u) => /^\/[0-9a-f]{8}\/$/.test(u.pathname), { timeout: 10000 }).catch(() => {});
const token = new URL(page.url()).pathname.slice(1, -1);
const deckJson = join(root, "decks/group-meeting/deck.json");
const made = existsSync(deckJson) ? JSON.parse(readFileSync(deckJson, "utf8")) : null;
const editor = await page.locator('[data-chrome="mode"]').waitFor({ timeout: 10000 }).then(() => true, () => false);
const listed = (await (await fetch(`${base}/api/decks`)).json()).decks;
const mounted = listed.find((d) => d.dir === join(root, "decks/group-meeting"));
check("Create makes decks/group-meeting on plain@1 and lands in its editor", made?.title === "Group meeting" && made.template === "plain@1" && mounted?.token === token && editor, `at ${page.url()}, deck ${JSON.stringify(made)}, mounted at ${mounted?.token}, editor ${editor}`);
check("the running server lists the new deck", listed.some((d) => d.title === "Group meeting"), JSON.stringify(listed.map((d) => d.title)));

await page.goto(`${base}/`, { waitUntil: "load" });
await openForm();
await page.getByRole("textbox").fill("group meeting");
await page.getByRole("button", { name: "Create" }).click();
const alert = await page.getByRole("alert").innerText({ timeout: 5000 }).catch(() => "");
check("a title whose folder exists is refused by name, and the page stays", /decks\/group-meeting already exists/.test(alert) && new URL(page.url()).pathname === "/", `${JSON.stringify(alert)} at ${page.url()}`);

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
