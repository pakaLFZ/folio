// Export button checks (spec/slides/pdf.md) against its own copy of decks/example-b:
// the button sits left of the inbox, a click shows "Exporting PDF…" at the top of the scene (below the top row, centred
// between the panes) and then "Saved <name>.pdf", the file lands beside
// the deck folder, a second click writes <name>-1.pdf and leaves the first untouched.
import { chromium } from "playwright";
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { serve } from "./lib/server.mjs";
const server = await serve({ decks: ["example-b"] });
const { base } = server;
const deck = { dir: server.deckDir("example-b"), token: server.token("example-b") };
const folder = dirname(deck.dir);
const stem = basename(deck.dir);
const before = new Set(readdirSync(folder));
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/${deck.token}/`, { waitUntil: "load" });
const button = page.getByRole("button", { name: "Export PDF" });
const inbox = page.locator('a[aria-label^="Inbox"]');
await button.waitFor();
const [b, i] = [await button.boundingBox(), await inbox.boundingBox()];
check("the export button stands just left of the inbox, the same size", b.x + b.width <= i.x && i.x - (b.x + b.width) < 8 && Math.abs(b.y - i.y) < 1 && Math.abs(b.width - i.width) < 1, `gap ${(i.x - b.x - b.width).toFixed(1)} px`);

const status = page.locator('[role="status"]');
const recordStatuses = () => page.evaluate(() => {
  window.statusesSeen = [];
  const note = () => window.statusesSeen.push(document.querySelector('[role="status"]')?.textContent ?? "");
  new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true });
});
const exportOnce = async () => {
  await recordStatuses();
  await button.click();
  const disabled = await button.isDisabled();
  await page.locator(".notice-card").waitFor({ timeout: 3000 }).catch(() => {});
  const card = await page.locator(".notice-card").boundingBox();
  const mode = await page.locator('[data-chrome="mode"]').boundingBox();
  const panel = await page.getByRole("complementary", { name: "Deck panel" }).boundingBox();
  placed.push(!!card && card.y >= mode.y + mode.height && card.y < 120 && Math.abs(card.x + card.width / 2 - panel.x / 2) < 2);
  await page.waitForFunction(() => /Saved|failed/.test(document.querySelector('[role="status"]')?.textContent ?? ""), null, { timeout: 180_000 });
  const busy = (await page.evaluate(() => window.statusesSeen)).find((t) => t.includes("Exporting PDF")) ?? "";
  return { busy, disabled, done: await status.textContent() };
};

const placed = [];
const first = await exportOnce();
check("a click shows the exporting toast and disables the button", first.busy.includes("Exporting PDF") && first.disabled, `"${first.busy}", disabled ${first.disabled}`);
check("the toast stands at the top, below the top row, centred between the panes", placed[0], JSON.stringify(placed));
const firstFile = `${stem}.pdf`;
const firstMade = !before.has(firstFile);
const expectedFirst = firstMade ? firstFile : null;
check("the toast names the file written", expectedFirst ? first.done.includes(`Saved ${expectedFirst}`) : /Saved .*-\d+\.pdf/.test(first.done), `"${first.done}"`);
const written = first.done.match(/Saved (\S+\.pdf)/)?.[1];
check("the file is beside the deck folder", !!written && existsSync(join(folder, written)) && statSync(join(folder, written)).size > 1000, written ?? "none");
const firstSize = written ? statSync(join(folder, written)).size : 0;

const second = await exportOnce();
const secondFile = second.done.match(/Saved (\S+\.pdf)/)?.[1];
check("a second export takes the next free number", !!secondFile && secondFile !== written && /-\d+\.pdf$/.test(secondFile) && existsSync(join(folder, secondFile)), `"${second.done}"`);
check("the first file is untouched", !!written && statSync(join(folder, written)).size === firstSize, written ?? "none");
await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
