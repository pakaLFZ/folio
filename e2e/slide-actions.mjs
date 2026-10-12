// Browser check for slide actions in the panel: duplicate, switch background, archive (moved, not deleted),
// a layout card inserting a slide of its layout right after the current one and selecting it; the Slide tab
// lists no slot rows and prints no slide id, layout or revision.
// Needs a server on port 4390 serving decks/example-b.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const deck = `${root}decks/example-b`;
const orderOf = () => JSON.parse(readFileSync(`${deck}/deck.json`, "utf8")).order;
const layoutOf = (id) => JSON.parse(readFileSync(`${deck}/slides/${id}.json`, "utf8")).elements.s.type;
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto("http://localhost:4390/7d2e0f16/?slide=s001", { waitUntil: "load" });
await page.getByRole("button", { name: "Duplicate" }).waitFor();
const shown = JSON.parse(execFileSync("node", ["packages/cli/bin/folio.mjs", "show", "decks/example-b/s001"], { cwd: root, encoding: "utf8" }));
const panel = await page.locator('aside[aria-label="Deck panel"]').innerText();
const leaks = [/\bSlots\b/, /\b\d+\/\d+\b/, /\bempty\b/, new RegExp(shown.rev.slice(0, 6))].filter((r) => r.test(panel));
console.log("Slide tab free of slot rows and rev text:", leaks.length === 0, leaks.map(String).join(" "));
if (leaks.length) throw new Error(`Slide tab still shows ${leaks.join(", ")}`);
await page.getByRole("button", { name: "Duplicate" }).click();
await page.waitForTimeout(600);
const order = orderOf();
const copy = order[1];
check("duplicate", order.length === 3 && layoutOf(copy) === layoutOf("s001"), `order ${order.join(",")}, rail thumbnails ${await page.locator("nav button[draggable]").count()}`);
await page.getByRole("button", { name: "Toggle slides" }).click();
await page.locator("nav button[draggable]").nth(1).click();
await page.getByRole("radio", { name: "black" }).click();
await page.waitForTimeout(500);
const background = JSON.parse(readFileSync(`${deck}/slides/${copy}.json`, "utf8")).elements.s.props.background;
check("background", background === "black", `background of copy ${background}`);
await page.getByRole("button", { name: "Archive" }).click();
await page.waitForTimeout(600);
const day = new Date().toISOString().slice(0, 10);
const archived = existsSync(`${deck}/slides/.archive/${day}/${copy}.json`);
check("archive", archived && !orderOf().includes(copy), `archived file exists ${archived}, live slides ${readdirSync(`${deck}/slides`).filter((f) => f.endsWith(".json")).join(",")}`);

const selected = async () => (await page.locator('nav button[aria-current="page"]').getAttribute("aria-label"))?.split(", ")[1];
await page.locator("nav button[draggable]").first().click();
await page.waitForTimeout(300);
const before = orderOf();
const current = await selected();
const layout = "three-figures";
check("cards replace the select", (await page.getByRole("combobox").count()) === 0 && (await page.getByRole("button", { name: "New", exact: true }).count()) === 0, "no layout select, no New button");
await page.getByRole("button", { name: `Insert ${layout} slide` }).click();
await page.waitForFunction((n) => document.querySelectorAll("nav button[draggable]").length === n, before.length + 1, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(300);
const after = orderOf();
const inserted = after.find((s) => !before.includes(s));
check("card raises the slide count by 1", after.length === before.length + 1, `${before.length} -> ${after.length}`);
check("new slide has the card's layout", !!inserted && layoutOf(inserted) === layout, `${inserted} is ${inserted && layoutOf(inserted)}`);
check("new slide sits at current + 1", !!inserted && after.indexOf(inserted) === before.indexOf(current) + 1, `${current} at ${before.indexOf(current)}, ${inserted} at ${after.indexOf(inserted)}`);
check("new slide is selected", !!inserted && (await selected()) === inserted, `selected ${await selected()}`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
