// Browser check: the pane toggles never move or resize as the rail and panel open and close; the
// mode pill stands one gap past the rail's toggles (rail shut) or past the rail (rail open) on one
// top line. At 1440x900 and 390x844.
// Needs a server on port 4390 serving decks/example-b. Optional argument: a folder for screenshots.
import { chromium } from "playwright";
const shots = process.argv[2];
const browser = await chromium.launch();
const failures = [];
const expect = (ok, what) => ok || failures.push(what);
const rect = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
const css = (page, name) => page.evaluate((n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)), name);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function measure(page) {
  return { rail: await rect(page, '[data-chrome="rail-toggles"]'), panel: await rect(page, '[data-chrome="panel-toggle"]'), mode: await rect(page, '[data-chrome="mode"]') };
}

async function setOpen(page, name, open) {
  const button = page.getByRole("button", { name });
  if ((await button.getAttribute("aria-expanded")) !== String(open)) await button.click();
  await page.waitForTimeout(150);
}

async function check(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto("http://localhost:4390/7d2e0f16/?slide=s001", { waitUntil: "load" });
  await page.waitForSelector('[data-chrome="mode"]');
  const gap = await css(page, "--corner-gap");
  const states = {};
  for (const [name, rail, panel] of [["both open", true, true], ["rail closed", false, true], ["panel closed", true, false]]) {
    await setOpen(page, "Toggle slides", rail);
    await setOpen(page, "Toggle panel", panel);
    states[name] = await measure(page);
    if (rail) states[name].railPane = await rect(page, 'nav[aria-label="Slides"]');
    if (shots && width === 1440) await page.screenshot({ path: `${shots}/chrome-${name.replace(" ", "-")}.png` });
  }
  const open = states["both open"], railShut = states["rail closed"];
  for (const s of Object.values(states)) {
    expect(same(s.rail, open.rail), `${width}: rail toggles moved`);
    expect(same(s.panel, open.panel), `${width}: panel toggle moved`);
    expect(s.mode.y === open.mode.y, `${width}: mode pill top moved`);
    expect(s.mode.y === s.rail.y, `${width}: mode pill top ${s.mode.y} != toggle row top ${s.rail.y}`);
  }
  expect(Math.abs(railShut.mode.x - railShut.rail.right - gap) < 0.01, `${width}: rail shut, mode pill not one gap past the toggles`);
  expect(Math.abs(open.mode.x - open.railPane.right - gap) < 0.01, `${width}: rail open, mode pill not one gap past the rail`);
  console.log(`${width}x${height}`, JSON.stringify({ gap, states }));
  await page.close();
}

await check(1440, 900);
await check(390, 844);
await browser.close();
console.log(failures.length ? `FAIL ${failures.join("; ")}` : "PASS chrome toggles fixed, mode pill placed");
process.exit(failures.length ? 1 : 0);
