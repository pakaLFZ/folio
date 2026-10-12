// Browser check for the Slide tab's template manager: the Template bank and Templates sections open by default
// with their counts; every pack in templates/ listed, the deck's own marked "In use"; selecting another pack
// shows its layouts as previews with a note and no insert button, and writes nothing; the deck's cards still
// insert; a collapsed section folds to nothing, is inert, and stays collapsed after a reload.
// Serves its own copy of decks/example-b, with a second pack "plain" (nus-icl renamed, one layout).
import { chromium } from "playwright";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { settle } from "./lib/page.mjs";
import { start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example-b"] });
const plainDir = join(root, "templates/plain");
cpSync(join(root, "templates/nus-icl"), plainDir, { recursive: true });
const plain = JSON.parse(readFileSync(join(plainDir, "pack.json"), "utf8"));
writeFileSync(join(plainDir, "pack.json"), JSON.stringify({ ...plain, name: "plain", layouts: { title: plain.layouts.title } }));
const server = await start(root);
const deckJson = () => readFileSync(join(server.deckDir("example-b"), "deck.json"), "utf8");
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));

const listed = (await (await fetch(`${server.base}/api/packs`)).json()).packs.map((p) => `${p.name}:${Object.keys(p.layouts).length}`);
check("GET /api/packs lists both packs", listed.join() === "nus-icl:3,plain:1", listed.join());

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${server.token("example-b")}/?slide=s001`, { waitUntil: "load" });
const panel = page.locator('aside[aria-label="Deck panel"]');
const header = (title) => panel.locator("h3 > button[aria-expanded]").filter({ hasText: title });
const headerState = async (title) => [await header(title).getAttribute("aria-expanded"), (await header(title).innerText()).replace(/\s+/g, "")];
const inserts = () => panel.getByRole("button", { name: /^Insert .* slide$/ }).count();
const group = (name) => panel.locator("button[aria-pressed]").filter({ hasText: name });
await page.getByRole("button", { name: "Insert title slide" }).waitFor();
await until(async () => (await headerState("Template bank"))[1] === "Templatebank2");

const bank = await headerState("Template bank");
const templates = await headerState("Templates");
check("both sections open with counts", bank.join() === "true,Templatebank2" && templates.join() === "true,Templates3", `${bank} | ${templates}`);
const ownRow = (await group("nus-icl").innerText()).replace(/\s+/g, " ");
check("deck's pack is in use and selected", /3 layouts/.test(ownRow) && /In use/.test(ownRow) && (await group("nus-icl").getAttribute("aria-pressed")) === "true", ownRow);
check("deck's layouts insert", (await inserts()) === 3, `insert buttons ${await inserts()}`);

const before = deckJson();
await group("plain").click();
await until(async () => (await headerState("Templates"))[1] === "Templates1");
const previews = await panel.locator("[data-layout-preview]").count();
const note = await panel.getByText("Slides in this deck use nus-icl").count();
check("another pack shows previews only", previews === 1 && (await inserts()) === 0 && note === 1, `previews ${previews}, insert buttons ${await inserts()}, note ${note}`);
check("selecting a group writes nothing", deckJson() === before && (await group("plain").getAttribute("aria-pressed")) === "true", "deck.json unchanged");
await group("nus-icl").click();
await page.getByRole("button", { name: "Insert title slide" }).waitFor();

await header("Template bank").click();
await settle(page);
const folded = await panel.locator('[id][inert]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
check("collapsed bank folds to nothing and is inert", (await headerState("Template bank"))[0] === "false" && folded.length === 1 && folded[0] === 0, `inert heights ${folded}`);
await page.reload({ waitUntil: "load" });
await page.getByRole("button", { name: "Insert title slide" }).waitFor();
const kept = [(await headerState("Template bank"))[0], (await headerState("Templates"))[0]];
check("collapse state remembered after reload", kept.join() === "false,true", kept.join());

const order = () => JSON.parse(deckJson()).order.length;
const count = order();
await page.getByRole("button", { name: "Insert note-figure slide" }).click();
const grew = await until(() => order() === count + 1, 5000);
check("a card in the Templates section still inserts", !!grew, `${count} -> ${order()}`);

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
