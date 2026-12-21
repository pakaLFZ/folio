// Opening a deck fast (spec/live/deck-open.md): on a slow network (25 ms, 8 MB/s) the page preloads its pack
// fonts, fetches only the slides near the view, starts the deferred loads only after the first slide is drawn,
// and a reopen gets 304 for the pack fonts. Prints the open-to-drawn time of both opens.
import { chromium } from "playwright";
import { serve } from "./lib/server.mjs";

const server = await serve();
const { base } = server;
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const token = server.token("example");
for (let i = 0; i < 30; i += 1) await fetch(`${base}/${token}/slides/s002/duplicate`, { method: "POST", headers: { "x-folio-worker": "e2e" }, body: "{}" });
const total = (await (await fetch(`${base}/${token}/manifest`)).json()).slides.length;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 25, downloadThroughput: 8e6, uploadThroughput: 4e6 });

/** Open the deck and record every request's start time and status, and when the scene's slide is drawn. */
async function open() {
  const log = [];
  const t0 = Date.now();
  const onRequest = (r) => log.push({ url: r.url().slice(base.length), at: Date.now() - t0, request: r, status: 0 });
  const onResponse = (res) => {
    const entry = log.find((l) => l.request === res.request());
    if (entry) entry.status = res.status();
  };
  page.on("request", onRequest);
  page.on("response", onResponse);
  await page.goto(`${base}/${token}/`, { waitUntil: "commit" });
  await page.waitForFunction(() => [...document.querySelectorAll("main [data-slide]")].some((e) => e.getBoundingClientRect().width > 600), null, { timeout: 30000, polling: 10 });
  const drawn = Date.now() - t0;
  await page.waitForTimeout(4000);
  page.off("request", onRequest);
  page.off("response", onResponse);
  return { log, drawn };
}

const first = await open();
console.log(`open to drawn: ${first.drawn} ms (cold)`);
const preloads = await page.evaluate(() => [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => new URL(l.href).pathname));
const pack = preloads[0]?.split("/")[2];
const fonts = first.log.filter((l) => l.url.startsWith(`/packs/${pack}/fonts/`));
const firstFont = Math.min(...fonts.map((f) => f.at));
check("the page preloads every font of the deck's pack, each fetched once, before the script runs", preloads.length > 0 && fonts.length === preloads.length && new Set(fonts.map((f) => f.url)).size === preloads.length && first.log.every((l) => !l.url.includes("/api/") || l.at > firstFont), `${preloads.length} preloads, ${fonts.length} requests of ${pack}`);
const slides = new Set(first.log.filter((l) => /\/slides\/s\d+$/.test(l.url)).map((l) => l.url));
check("only the slides near the view are fetched", slides.size < total - 10, `${slides.size} of ${total}`);
const deferred = [`/${token}/warnings`, `/${token}/comments?archived=1`, `/${token}/questions`, "/api/inbox?view=open", `/api/inbox?scope=${token}`, "/api/queue", "/api/packs"];
const early = deferred.filter((url) => first.log.some((l) => l.url === url && l.at < first.drawn));
const late = deferred.filter((url) => first.log.some((l) => l.url === url));
check("the deferred loads start after the first slide is drawn", !early.length && late.length === deferred.length, `early ${early.join(", ") || "none"}; seen ${late.length} of ${deferred.length}`);

const second = await open();
console.log(`open to drawn: ${second.drawn} ms (reopen)`);
const refetched = second.log.filter((l) => l.url.startsWith(`/packs/${pack}/fonts/`));
check("a reopen gets 304 for the deck's pack fonts", refetched.length > 0 && refetched.every((l) => l.status === 304), refetched.map((l) => l.status).join(","));

await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
