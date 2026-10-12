// Plot hooks are traced, reusable and redrawn at every size, on its own copy of decks/example (slide s002 is
// note-figure; fig:a is drawn by nus-icl's line-plot): an override of fig:a's box redraws the figure at the new
// pixel size (the cached PNG and the image the page shows, never a scaled copy) while the old one stays marked
// "drawing"; `folio trace` prints the record and a regenerate line; running that line draws the same bytes
// (sha256 equal to the trace's); `folio hook run` with the same inputs and box is a cache hit with the deck's key;
// selecting fig:a shows "Made by line-plot v1" in the Slide tab with the inputs behind a disclosure.
// Usage: node e2e/plot-trace.mjs
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bin, start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example"], name: "plot-trace" });
const python = process.env.FOLIO_PYTHON ?? "/home/li.fuzhi/venv312-gpu/bin/python";
writeFileSync(join(root, "folio.local.toml"), `[runtimes]\npython = "${python}"\n`);
const server = await start(root);
const token = server.token("example");
const results = [];
const check = (name, ok, detail) => (results.push(!!ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const state = async () => (await (await fetch(`${server.base}/${token}/hooks`)).json()).slides.s002?.["fig:a"];
const pngSize = (bytes) => ({ w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const cli = (args, cwd = root) => execFileSync("node", [bin, ...args], { cwd, encoding: "utf8" });

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.goto(`${server.base}/${token}/?slide=s002`, { waitUntil: "load" });
  const first = await until(async () => { const s = await state(); return s?.phase === "ok" && s.goodKey && s; }, 60000);
  check("the deck's figure is drawn", first, `${first?.goodKey} ${JSON.stringify(first?.box)}`);

  const BOX = [494.8, 132.8, 300, 200];
  cli(["override", `${server.deckDir("example")}/s002`, `slots.fig:a.box=${JSON.stringify(BOX)}`]);
  const drawing = await until(async () => (await page.locator('main [data-slot="fig:a"] [data-hook-badge="drawing"]').count()) > 0 && (await page.locator('main [data-slot="fig:a"] img').count()) > 0, 10000, 20);
  check("the old figure stays, marked drawing, while the new one is made", drawing, drawing ? "drawing badge over the last good figure" : "no drawing mark seen");
  const next = await until(async () => { const s = await state(); return s?.phase === "ok" && s.goodKey !== first?.goodKey && s; }, 60000);
  const bytes = next ? Buffer.from(await (await fetch(`${server.base}/${token}/hookfig/${next.goodKey}.png`)).arrayBuffer()) : Buffer.alloc(24);
  const px = pngSize(bytes);
  const want = { w: Math.round((BOX[2] * 200) / 72), h: Math.round((BOX[3] * 200) / 72) };
  check("the figure is redrawn at the new pixel size", next && px.w === want.w && px.h === want.h, `${px.w} x ${px.h} px, want ${want.w} x ${want.h}`);
  const shown = await until(() => page.evaluate((key) => {
    const img = document.querySelector('main [data-slot="fig:a"] img');
    const slot = img?.closest("[data-slot]");
    return img?.src.includes(key) && img.complete && { natural: [img.naturalWidth, img.naturalHeight], drawnFor: img.dataset.drawnFor, img: [img.offsetWidth, img.offsetHeight], slot: [slot.offsetWidth, slot.offsetHeight] };
  }, next?.goodKey), 10000);
  check("the page shows the new figure at its own size, not scaled", shown && shown.natural[0] === want.w && shown.drawnFor === "300x200" && shown.img[0] === shown.slot[0] && shown.img[1] === shown.slot[1], JSON.stringify(shown));

  const traced = cli(["trace", `${server.deckDir("example")}/s002`, "fig:a"]);
  const line = /^regenerate: (folio hook run .*)$/m.exec(traced)?.[1];
  const record = JSON.parse(traced.slice(traced.indexOf("{"), traced.lastIndexOf("}") + 1));
  check("folio trace prints the record and a regenerate line", line && record.key === next?.goodKey && record.hook.name === "line-plot" && record.box.w === 300 && record.output.sha256 === sha(bytes), `${record.hook.stamp} ${line}`);

  const elsewhere = mkdtempSync(join(root, "regen-"));
  const args = line.split(" ").slice(1).map((w) => w.replace(/^'|'$/g, ""));
  const regen = cli(args, elsewhere);
  const again = readFileSync(join(elsewhere, `${record.key}.png`));
  check("the regenerate line draws the same bytes", /matches the trace/.test(regen) && sha(again) === record.output.sha256, regen.trim().split("\n").pop());

  writeFileSync(join(elsewhere, "inputs.json"), JSON.stringify(record.inputs));
  const reused = JSON.parse(cli(["hook", "run", "nus-icl/line-plot", "--inputs", "inputs.json", "--size", "300,200", "--out", "reuse.png", "--json"], elsewhere));
  check("hook run with the deck's inputs and box reuses the deck's figure", reused.cached && reused.key === record.key && reused.sha256 === record.output.sha256, JSON.stringify(reused));

  await page.locator('main [data-slot="fig:a"]').click();
  const madeBy = page.locator('aside[aria-label="Deck panel"] [data-made-by]');
  const text = await madeBy.textContent({ timeout: 10000 }).catch(() => null);
  check("the Slide tab says what made the figure", text === "Made by line-plot v1", String(text));
  await madeBy.click();
  const inputs = await page.locator("[data-trace-inputs]").textContent({ timeout: 5000 }).catch(() => "");
  check("the inputs open under it", inputs.includes('"Energy profile"'), inputs.slice(0, 60));
} finally {
  await browser.close();
  await server.stop();
}
process.exit(results.every(Boolean) ? 0 : 1);
