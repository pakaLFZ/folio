// Browser check: cut the forward for 5 s while a worker edits; the tab resumes from Last-Event-ID without reloading.
// Needs a server on port 4390 serving decks/example-b.
import { chromium } from "playwright";
import { createServer, connect } from "node:net";
import { execFileSync } from "node:child_process";
let sockets = new Set();
let proxy;
const startProxy = () => new Promise((r) => {
  proxy = createServer((c) => {
    const s = connect(4390, "127.0.0.1");
    c.pipe(s).pipe(c);
    sockets.add(c); sockets.add(s);
    const drop = () => { c.destroy(); s.destroy(); };
    c.on("error", drop); s.on("error", drop);
  });
  proxy.listen(4391, "127.0.0.1", r);
});
const stopProxy = () => new Promise((r) => { for (const s of sockets) s.destroy(); sockets = new Set(); proxy.close(r); });
await startProxy();
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto("http://localhost:4391/7d2e0f16/", { waitUntil: "load" });
await page.evaluate(() => (window.__marker = "same page"));
await page.waitForTimeout(800);
await stopProxy();
console.log("forward cut");
const stamp = `While cut ${Date.now()}`;
execFileSync("node", ["packages/cli/bin/folio.mjs", "patch", "decks/example-b/s001", "-", "--worker", "w3"], { input: JSON.stringify([{ op: "add", path: "/elements/s/props/caption", value: stamp }]), cwd: new URL("..", import.meta.url).pathname });
await page.waitForTimeout(5000);
await startProxy();
console.log("forward restored");
const ok = await page.waitForFunction((s) => document.body.innerText.includes(s), stamp, { timeout: 15000 }).then(() => true, () => false);
console.log("edit made during the cut arrived:", ok, "| page not reloaded:", await page.evaluate(() => window.__marker === "same page"));
await browser.close();
await stopProxy();
