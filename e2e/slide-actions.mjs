// Browser check for slide actions in the panel: duplicate, switch background, archive (moved, not deleted).
// Needs a server on port 4390 serving decks/example-b.
import { chromium } from "playwright";
import { existsSync, readdirSync, readFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const deck = `${root}decks/example-b`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto("http://localhost:4390/7d2e0f16/?slide=s001", { waitUntil: "load" });
await page.getByRole("button", { name: "Duplicate" }).click();
await page.waitForTimeout(600);
const order = JSON.parse(readFileSync(`${deck}/deck.json`, "utf8")).order;
const copy = order[1];
console.log("order after duplicate:", order.join(","), "| rail thumbnails:", await page.locator("nav button[draggable]").count());
await page.getByRole("button", { name: "Toggle slides" }).click();
await page.locator("nav button[draggable]").nth(1).click();
await page.getByRole("radio", { name: "black" }).click();
await page.waitForTimeout(500);
console.log("background of copy:", JSON.parse(readFileSync(`${deck}/slides/${copy}.json`, "utf8")).elements.s.props.background);
await page.getByRole("button", { name: "Archive" }).click();
await page.waitForTimeout(600);
const day = new Date().toISOString().slice(0, 10);
console.log("archived file exists:", existsSync(`${deck}/slides/.archive/${day}/${copy}.json`), "| live slides:", readdirSync(`${deck}/slides`).filter((f) => f.endsWith(".json")).join(","));
await browser.close();
