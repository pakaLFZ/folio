// Browser check: the pane toggles never move or resize as the rail and panel open and close; the
// rail's corner holds only its toggle (no Every deck by default); the mode pill stands one gutter
// past the rail's toggle (rail shut) or past the rail (rail open), its top edge on the panes' top
// (--panel-inset) and its height the panes' header row, so its centre is the toggles' centre. At 1440x900 and 390x844. A fresh browser opens with the rail shut; an opened rail
// stays open across a reload, its toggle in place.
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
  const gap = await css(page, "--gutter");
  const button = await css(page, "--corner-btn");
  const inset = await css(page, "--panel-inset");
  const headerRow = 2 * ((await css(page, "--glass-edge-w")) + (await css(page, "--panel-header-pad"))) + button;
  expect((await page.getByRole("link", { name: "Every deck" }).count()) === 0, `${width}: Every deck shown by default`);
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
    expect(Math.abs(s.rail.w - button) < 0.01, `${width}: rail toggle pill ${s.rail.w} px wide, not one ${button} px button`);
    expect(same(s.panel, open.panel), `${width}: panel toggle moved`);
    expect(s.mode.y === open.mode.y, `${width}: mode pill top moved`);
    expect(s.mode.y === inset, `${width}: mode pill top ${s.mode.y} != panes' top ${inset}`);
    expect(Math.abs(s.mode.h - headerRow) < 0.01, `${width}: mode pill ${s.mode.h} px tall, not the ${headerRow} px header row`);
    expect(Math.abs(s.mode.y + s.mode.h / 2 - (s.rail.y + s.rail.h / 2)) < 0.01, `${width}: mode pill centre off the toggle row's centre`);
  }
  expect(Math.abs(railShut.mode.x - railShut.rail.right - gap) < 0.01, `${width}: rail shut, mode pill not one gutter past the toggle`);
  expect(Math.abs(open.mode.x - open.railPane.right - gap) < 0.01, `${width}: rail open, mode pill not one gutter past the rail`);
  console.log(`${width}x${height}`, JSON.stringify({ gap, states }));
  await page.close();
}

async function remembered(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const url = "http://localhost:4390/7d2e0f16/?slide=s001";
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector('[data-chrome="mode"]');
  const toggle = page.getByRole("button", { name: "Toggle slides" });
  const fresh = await toggle.getAttribute("aria-expanded");
  const railHidden = !(await page.locator('nav[aria-label="Slides"]').isVisible());
  expect(fresh === "false" && railHidden, `${width}: fresh load, rail expanded ${fresh}, hidden ${railHidden}`);
  const before = await rect(page, '[data-chrome="rail-toggles"]');
  await toggle.click();
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector('[data-chrome="mode"]');
  const kept = await toggle.getAttribute("aria-expanded");
  const railShown = await page.locator('nav[aria-label="Slides"]').isVisible();
  expect(kept === "true" && railShown, `${width}: after reload, rail expanded ${kept}, shown ${railShown}`);
  expect(same(before, await rect(page, '[data-chrome="rail-toggles"]')), `${width}: rail toggle moved across the reload`);
  console.log(`${width}x${height}`, JSON.stringify({ fresh, kept }));
  await page.close();
}

await remembered(1440, 900);
await remembered(390, 844);
await check(1440, 900);
await check(390, 844);
await browser.close();
console.log(failures.length ? `FAIL ${failures.join("; ")}` : "PASS chrome toggles fixed, Every deck hidden, mode pill one gutter out, rail shut by default and remembered");
process.exit(failures.length ? 1 : 0);
