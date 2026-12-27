// Browser check: zoomed past the scene's width, the page column's horizontal bar follows
// --column-bar-inset-bottom (spec/chrome/floating-chrome.md). Unset, it sits 4 px into the
// sketch toolbar's room, as before; at 0px (folio-desktop) it runs 4 px above the column's foot.
// Serves its own copy of decks/example-b, in View mode. Optional argument: a folder for screenshots.
import { chromium } from "playwright";
import { serve } from "./lib/server.mjs";
import { settle } from "./lib/page.mjs";
const shots = process.argv[2];
const server = await serve({ decks: ["example-b"] });
const browser = await chromium.launch();
const failures = [];
const expect = (ok, what) => ok || failures.push(what);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`${server.base}/${server.token("example-b")}/?slide=s001&mode=view`);
  await settle(page);
  for (let i = 0; i < 6; i++) await page.keyboard.press("+");
  await page.waitForSelector('[data-chrome="column-scrollbar-x"]');
  const gap = () => page.evaluate(async () => {
    window.dispatchEvent(new Event("resize"));
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
    const bar = document.querySelector('[data-chrome="column-scrollbar-x"]').getBoundingClientRect();
    const col = document.querySelector("[data-column-scene]").getBoundingClientRect();
    return { below: col.bottom - bar.bottom, height: bar.height };
  });
  const unset = await gap();
  expect(unset.below > 40, `unset inset: bar ${unset.below}px above the foot, expected above the toolbar room`);
  await page.evaluate(() => document.documentElement.style.setProperty("--column-bar-inset-bottom", "0px"));
  await page.waitForTimeout(100);
  const zero = await gap();
  expect(Math.abs(zero.below - 4) < 0.5, `0px inset: bar ${zero.below}px above the foot, expected 4px`);
  if (shots) await page.screenshot({ path: `${shots}/column-hbar.png` });
  console.log(JSON.stringify({ unset, zero }));
} finally {
  await browser.close();
  await server.stop();
}
console.log(failures.length ? `FAIL ${failures.join("; ")}` : "PASS horizontal column bar follows --column-bar-inset-bottom: above the toolbar room when unset, 4 px above the foot at 0px");
process.exit(failures.length ? 1 : 0);
