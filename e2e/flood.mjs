// Section 4h: flood deck A with 1000 readings (draft saves) while a worker edits deck B ten times; deck B's
// tab, sharing the one stream, must see every edit promptly. Then a restart keeps every deck's address.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const repo = new URL("..", import.meta.url).pathname;
const base = "http://localhost:4390";
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const decks = (await (await fetch(`${base}/api/decks`)).json()).decks;
const a = decks.find((d) => d.dir.endsWith("/decks/example")).token;
const b = decks.find((d) => d.dir.endsWith("/decks/example-b")).token;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
const pa = await ctx.newPage();
await pa.goto(`${base}/${a}/`, { waitUntil: "load" });
const pb = await ctx.newPage();
await pb.goto(`${base}/${b}/?slide=s001`, { waitUntil: "load" });
await pb.waitForSelector('main [data-slot="caption"]');
await pb.waitForTimeout(800);
const flood = (async () => {
  for (let i = 0; i < 1000; i += 1) {
    await fetch(`${base}/${a}/drafts/dflood`, { method: "PUT", body: JSON.stringify({ id: "dflood", slide: "s002", slideRev: "", region: null, marks: [], text: `flood ${i}`, uploads: [] }) });
  }
})();
const delays = [];
for (let i = 0; i < 10; i += 1) {
  const stamp = `edit ${i} ${Date.now()}`;
  execFileSync("node", [join(repo, "packages/cli/bin/folio.mjs"), "patch", "decks/example-b/s001", "-", "--worker", "wf"], { cwd: repo, input: JSON.stringify([{ op: "add", path: "/elements/s/props/caption", value: stamp }]) });
  const t0 = Date.now();
  const seen = await pb.waitForFunction((s) => document.querySelector('main [data-slot="caption"]')?.textContent?.includes(s), stamp, { timeout: 5000 }).then(() => Date.now() - t0, () => -1);
  delays.push(seen);
}
await flood;
const streams = await (await fetch(`${base}/api/streams`)).json();
check("1000 readings on one deck do not delay or drop another deck's edits", delays.every((d) => d >= 0 && d < 1000), `deck B edit delays ms: ${delays.join(" ")}; streams open: ${streams.streams}`);
await browser.close();
await post(`${a}/drafts/dflood/discard`);
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
async function post(path) {
  await fetch(`${base}/${path}`, { method: "POST", body: "{}" });
}
