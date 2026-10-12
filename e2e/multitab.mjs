// Browser check: 10 tabs over two decks share one event stream, and a CLI edit reaches every tab of its deck.
// Needs a server on port 4390 serving decks/example and decks/example-b: node packages/cli/bin/folio.mjs serve . --port 4390
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
const base = "http://localhost:4390";
const decks = ["3b63b273", "7d2e0f16"];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
const pages = [];
for (let i = 0; i < 10; i += 1) {
  const page = await context.newPage();
  await page.goto(`${base}/${decks[i % 2]}/`, { waitUntil: "load" });
  pages.push(page);
}
await pages[0].waitForTimeout(1500);
const streams = await (await fetch(`${base}/api/streams`)).json();
console.log("streams on server:", JSON.stringify(streams));
const stamp = `Edited by CLI ${Date.now()}`;
execFileSync("node", ["packages/cli/bin/folio.mjs", "patch", "decks/example-b/s001", "-", "--worker", "w2"], { input: JSON.stringify([{ op: "add", path: "/elements/s/props/caption", value: stamp }]), cwd: new URL("..", import.meta.url).pathname });
const t0 = Date.now();
const seen = await Promise.all(pages.filter((_, i) => i % 2 === 1).map((p) => p.waitForFunction((s) => document.body.innerText.includes(s), stamp, { timeout: 5000 }).then(() => Date.now() - t0, () => -1)));
console.log("deck-b tabs saw the CLI edit after ms:", seen.join(" "));
await browser.close();
