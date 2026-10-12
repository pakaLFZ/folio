// Browser check: typing into the note past its line limit draws the danger outline and counter,
// and the font size never changes. Needs a server on port 4390 serving decks/example-b.
import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:4390/7d2e0f16/?slide=s001", { waitUntil: "load" });
await page.waitForSelector('main [data-slot="note"] .folio-text');
const note = page.locator('main [data-slot="note"] .folio-text');
const before = await note.evaluate((el) => getComputedStyle(el).fontSize);
await note.click();
await page.keyboard.press("End");
for (let i = 0; i < 26; i += 1) await page.keyboard.press("Enter"), await page.keyboard.type(`Line ${i}`);
await page.waitForTimeout(300);
const after = await note.evaluate((el) => getComputedStyle(el).fontSize);
const outline = await page.locator('main [data-slot="note"]').evaluate((el) => getComputedStyle(el).outlineColor);
const badge = await page.locator('main [data-slot="note"] span.num').innerText().catch(() => "none");
console.log(`font ${before} -> ${after}; outline ${outline}; badge "${badge}"`);
await page.screenshot({ path: process.argv[2] ?? "overflow.png" });
await page.keyboard.press("Escape");
await browser.close();
