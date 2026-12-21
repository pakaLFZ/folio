// The landing list keeps up when its stream is silent (spec/chrome/landing.md,
// "Background read", "Cache", "Refresh"): the page's EventSource is replaced by
// one that never delivers, as a half-dead SSH forward did on 2026-12-21. A deck
// made by the CLI then shows after a click on the folder header's Refresh, and
// another after the window regains focus; a reload shows the cached list while
// the read is held back, then the fresh one.
import { chromium } from "playwright";
import { start, until, workspace } from "./lib/server.mjs";

const server = await start(workspace({ decks: ["example"] }));
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await context.addInitScript(() => {
  window.SharedWorker = undefined;
  window.BroadcastChannel = undefined;
  window.EventSource = class {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
    }
    addEventListener() {}
    close() {
      this.readyState = 2;
    }
  };
});
const page = await context.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
const titles = () => page.locator("ul li").allInnerTexts();
const shows = (title) => until(async () => (await titles()).some((t) => t.includes(title)), 8000);

await page.goto(`${server.base}/`, { waitUntil: "load" });
await page.locator("ul li a").first().waitFor();
const refresh = page.getByRole("button", { name: "Refresh the deck list" });
check("the folder header carries Refresh", (await refresh.count()) === 1, String(await refresh.count()));

server.cli(["init-deck", "decks/stalled-a", "--title", "Stalled A"]);
await new Promise((r) => setTimeout(r, 1500));
const beforeClick = (await titles()).some((t) => t.includes("Stalled A"));
await page.route("**/api/decks?archived=1", async (route) => (await new Promise((r) => setTimeout(r, 800)), route.continue()));
await refresh.click();
const spun = await until(async () => (await refresh.getAttribute("aria-busy")) === "true", 700, 20);
const afterClick = await shows("Stalled A");
const settled = await until(async () => (await refresh.getAttribute("aria-busy")) === "false", 3000);
check("with the stream silent, a CLI deck shows after one Refresh click, not before", !beforeClick && !!afterClick, JSON.stringify(await titles()));
check("the icon turns while the click's read runs, then stops", !!spun && !!settled, `busy seen ${!!spun}, settled ${!!settled}`);
await page.unroute("**/api/decks?archived=1");

server.cli(["init-deck", "decks/stalled-b", "--title", "Stalled B"]);
// The server mounts the new folder when its watcher sees it; the focus comes after that, as for a user who was
// away. Otherwise the read can answer (counts cached, in a few ms) before the deck is mounted.
await until(async () => (await (await fetch(`${server.base}/api/decks?archived=1`)).text()).includes("Stalled B"), 8000);
await page.evaluate(() => window.dispatchEvent(new Event("focus")));
check("a deck made while away shows when the window regains focus", !!(await shows("Stalled B")), JSON.stringify(await titles()));

await page.route("**/api/decks?archived=1", async (route) => (await new Promise((r) => setTimeout(r, 3000)), route.continue()));
await page.reload({ waitUntil: "load" });
const cached = await until(async () => (await titles()).some((t) => t.includes("Stalled B")), 1500, 20);
const reading = await page.getByText("Reading the workspace").count();
check("a reload shows the cached list at once while the read is held back", !!cached && reading === 0, JSON.stringify(await titles()));
await page.unroute("**/api/decks?archived=1");

await browser.close();
await server.stop();
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
