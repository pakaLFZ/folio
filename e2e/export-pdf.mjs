// Export button checks (spec/slides/pdf.md, export-speed.md) against its own copy of decks/example-b:
// the button sits left of the inbox, a click shows "Exporting PDF…" at the top of the scene
// (below the top row, centred between the panes), then "Downloading <name>.pdf (<size>)" and the
// browser downloads valid PDF bytes from the short-lived link (never a blob URL); a 3000 x 2250
// figure is embedded at three times its printed size, not its own; nothing is written into the
// workspace's decks folder, and a second click downloads the same name again.
import { chromium } from "playwright";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { start, workspace } from "./lib/server.mjs";
import { downloadBytes } from "./lib/page.mjs";

/** A plain RGB PNG of the given size, a smooth gradient, with no image library. */
function gradientPng(w, h) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([x * 255 / w, y * 255 / h, 128], y * (w * 3 + 1) + 1 + x * 3);
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
}

const root = workspace({ decks: ["example-b"] });
const s001 = join(root, "decks/example-b/slides/s001.json");
const slide = JSON.parse(readFileSync(s001, "utf8"));
slide.elements.s.props["fig:a"] = "fig/big.png";
writeFileSync(s001, JSON.stringify(slide, null, 2));
mkdirSync(join(root, "decks/example-b/fig"), { recursive: true });
writeFileSync(join(root, "decks/example-b/fig/big.png"), gradientPng(3000, 2250));
const server = await start(root);
const { base } = server;
const deck = { dir: server.deckDir("example-b"), token: server.token("example-b") };
const folder = dirname(deck.dir);
const stem = basename(deck.dir);
const before = new Set(readdirSync(folder));
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await page.goto(`${base}/${deck.token}/`, { waitUntil: "load" });
const button = page.getByRole("button", { name: "Download", exact: true });
const inbox = page.locator('a[aria-label^="Inbox"]');
await button.waitFor();
const [b, i] = [await button.boundingBox(), await inbox.boundingBox()];
check("the download button stands just left of the inbox, the same size", b.x + b.width <= i.x && i.x - (b.x + b.width) < 8 && Math.abs(b.y - i.y) < 1 && Math.abs(b.width - i.width) < 1, `gap ${(i.x - b.x - b.width).toFixed(1)} px`);

const status = page.locator('[role="status"]');
const recordStatuses = () => page.evaluate(() => {
  window.statusesSeen = [];
  const note = () => window.statusesSeen.push(document.querySelector('[role="status"]')?.textContent ?? "");
  new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true });
});
const exportOnce = async () => {
  await recordStatuses();
  const downloaded = page.waitForEvent("download", { timeout: 180_000 });
  await button.click();
  await page.getByRole("menuitem", { name: "PDF", exact: true }).click();
  const disabled = await button.isDisabled();
  await page.locator(".notice-card").waitFor({ timeout: 3000 }).catch(() => {});
  const card = await page.locator(".notice-card").boundingBox();
  const mode = await page.locator('[data-chrome="mode"]').boundingBox();
  const panel = await page.getByRole("complementary", { name: "Deck panel" }).boundingBox();
  placed.push(!!card && card.y >= mode.y + mode.height && card.y < 120 && Math.abs(card.x + card.width / 2 - panel.x / 2) < 2);
  await page.waitForFunction(() => /Downloading|failed/.test(document.querySelector('[role="status"]')?.textContent ?? ""), null, { timeout: 180_000 });
  const busy = (await page.evaluate(() => window.statusesSeen)).find((t) => t.includes("Exporting PDF")) ?? "";
  const download = await downloaded;
  const bytes = await downloadBytes(download);
  return { busy, disabled, done: await status.textContent(), download, bytes };
};

const placed = [];
const first = await exportOnce();
check("a click shows the exporting toast and disables the button", first.busy.includes("Exporting PDF") && first.disabled, `"${first.busy}", disabled ${first.disabled}`);
check("the toast stands at the top, below the top row, centred between the panes", placed[0], JSON.stringify(placed));
const firstFile = `${stem}.pdf`;
check("the toast names the file and its size", new RegExp(`Downloading ${firstFile} \\([0-9.]+ (kB|MB)\\)`).test(first.done), `"${first.done}"`);
check("the browser fetched the file from its download link, not a blob", first.download.url().startsWith(`${base}/${deck.token}/downloads/`), first.download.url());
const widths = [...first.bytes.toString("latin1").matchAll(/<<[^>]*\/Subtype\s*\/Image[^>]*>>/g)].map((m) => Number(/\/Width\s+(\d+)/.exec(m[0])?.[1] ?? 0));
const widest = Math.max(0, ...widths);
// fig:a is 439.6 pt (586 CSS px) wide and holds a 4:3 picture: three times that is 1759 px.
check("the 3000 px figure is embedded at three times its printed width", widest >= 1700 && widest <= 1800, `widest image ${widest} px of ${widths.length}`);
check("the download's suggested filename matches the toast", first.download.suggestedFilename() === firstFile, first.download.suggestedFilename());
check("the download is a valid, non-trivial PDF", first.bytes.subarray(0, 5).toString("latin1") === "%PDF-" && first.bytes.length > 1000, `${first.bytes.length} bytes, header "${first.bytes.subarray(0, 5)}"`);

const second = await exportOnce();
check("a second export downloads the same name again (no workspace numbering)", second.download.suggestedFilename() === firstFile, second.download.suggestedFilename());
check("nothing is written into the workspace's decks folder", JSON.stringify([...readdirSync(folder)].sort()) === JSON.stringify([...before].sort()), JSON.stringify(readdirSync(folder)));

await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
