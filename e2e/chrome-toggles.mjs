// Browser check: the pane toggles never move or resize as the rail and panel open and close; the
// rail's corner holds only its toggle (no Every deck by default); the mode pill stands one gutter
// past the rail's toggle (rail shut) or past the rail (rail open), the visible segmented switch's
// top edge on the panes' top (--panel-inset), with no shell (no wrapper with a background or
// border) around it. At 1440x900 and 390x844. A fresh browser opens with the rail shut; an opened rail
// stays open across a reload, its toggle in place. At 1440, each open pane's header row ends at its
// toggle's bottom edge (one --corner-btn less one hairline), so its content starts right under it.
// With both panes closed, the rail toggle pill, the mode switch and the panel toggle pill share the
// same top edge (--panel-inset) and the same height (--corner-btn), so they read as one row.
// Serves its own copy of decks/example-b. Optional argument: a folder for screenshots.
import { chromium } from "playwright";
import { serve } from "./lib/server.mjs";
import { settle } from "./lib/page.mjs";
const shots = process.argv[2];
const server = await serve({ decks: ["example-b"] });
const editor = `${server.base}/${server.token("example-b")}/?slide=s001`;
const browser = await chromium.launch();
const failures = [];
const expect = (ok, what) => ok || failures.push(what);
const rect = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
const css = (page, name) => page.evaluate((n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)), name);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const modeSwitch = '[data-chrome="mode"] [role="radiogroup"]';
const shells = (page) => page.locator(modeSwitch).first().evaluate((el) => {
  const found = [];
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
    const r = up.getBoundingClientRect();
    if (r.width >= innerWidth && r.height >= innerHeight) break;
    const s = getComputedStyle(up);
    const painted = s.backgroundColor !== "rgba(0, 0, 0, 0)" || s.backgroundImage !== "none";
    const bordered = ["Top", "Right", "Bottom", "Left"].some((side) => parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== "none");
    if (painted || bordered) found.push(`${up.tagName.toLowerCase()}.${up.className}`);
  }
  return found;
});

async function measure(page) {
  return { rail: await rect(page, '[data-chrome="rail-toggles"]'), panel: await rect(page, '[data-chrome="panel-toggle"]'), mode: await rect(page, modeSwitch) };
}

async function setOpen(page, name, open) {
  const button = page.getByRole("button", { name });
  if ((await button.getAttribute("aria-expanded")) !== String(open)) await button.click();
  await page.waitForFunction(([n, o]) => document.querySelector(`button[aria-label="${n}"]`)?.getAttribute("aria-expanded") === o, [name, String(open)]);
  await settle(page);
}

async function check(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector('[data-chrome="mode"]');
  const gap = await css(page, "--gutter");
  const button = await css(page, "--corner-btn");
  const inset = await css(page, "--panel-inset");
  expect((await page.getByRole("link", { name: "Every deck" }).count()) === 0, `${width}: Every deck shown by default`);
  const states = {};
  for (const [name, rail, panel] of [["both open", true, true], ["rail closed", false, true], ["panel closed", true, false], ["both closed", false, false]]) {
    await setOpen(page, "Toggle slides", rail);
    await setOpen(page, "Toggle panel", panel);
    states[name] = await measure(page);
    states[name].shells = await shells(page);
    if (rail) states[name].railPane = await rect(page, 'nav[aria-label="Slides"]');
    if (rail) states[name].railHeader = await rect(page, 'nav[aria-label="Slides"] .pane-header');
    if (panel) states[name].panelHeader = await rect(page, 'aside[aria-label="Deck panel"] .pane-header');
    if (shots && width === 1440) await page.screenshot({ path: `${shots}/chrome-${name.replace(" ", "-")}.png` });
  }
  const open = states["both open"], railShut = states["rail closed"];
  for (const s of Object.values(states)) {
    expect(same(s.rail, open.rail), `${width}: rail toggles moved`);
    expect(Math.abs(s.rail.w - button) < 0.01, `${width}: rail toggle pill ${s.rail.w} px wide, not one ${button} px button`);
    expect(same(s.panel, open.panel), `${width}: panel toggle moved`);
    expect(s.mode.y === open.mode.y, `${width}: mode pill top moved`);
    expect(s.mode.y === inset, `${width}: mode switch top ${s.mode.y} != panes' top ${inset}`);
    expect(s.shells.length === 0, `${width}: mode switch inside a shell: ${s.shells.join(", ")}`);
    if (width >= 900 && s.railHeader) expect(Math.abs(s.railHeader.bottom - s.rail.bottom) < 0.01, `${width}: rail header ends ${s.railHeader.bottom}, toggle ${s.rail.bottom}`);
    if (width >= 900 && s.panelHeader) expect(Math.abs(s.panelHeader.bottom - s.panel.bottom) < 0.01, `${width}: panel header ends ${s.panelHeader.bottom}, toggle ${s.panel.bottom}`);
  }
  expect(Math.abs(railShut.mode.x - railShut.rail.right - gap) < 0.01, `${width}: rail shut, mode pill not one gutter past the toggle`);
  expect(Math.abs(open.mode.x - open.railPane.right - gap) < 0.01, `${width}: rail open, mode pill not one gutter past the rail`);
  const closed = states["both closed"];
  expect(Math.abs(closed.rail.y - inset) < 0.01, `${width}: closed rail toggle top ${closed.rail.y}, not ${inset}`);
  expect(Math.abs(closed.panel.y - inset) < 0.01, `${width}: closed panel toggle top ${closed.panel.y}, not ${inset}`);
  expect(Math.abs(closed.mode.y - inset) < 0.01, `${width}: closed mode switch top ${closed.mode.y}, not ${inset}`);
  expect(Math.abs(closed.rail.h - button) < 0.01, `${width}: closed rail toggle height ${closed.rail.h}, not ${button}`);
  expect(Math.abs(closed.panel.h - button) < 0.01, `${width}: closed panel toggle height ${closed.panel.h}, not ${button}`);
  expect(Math.abs(closed.mode.h - button) < 0.01, `${width}: closed mode switch height ${closed.mode.h}, not ${button}`);
  console.log(`${width}x${height}`, JSON.stringify({ gap, states }));
  await page.close();
}

async function remembered(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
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
await server.stop();
console.log(failures.length ? `FAIL ${failures.join("; ")}` : "PASS chrome toggles fixed, Every deck hidden, mode switch one gutter out at the panes' top with no shell, rail shut by default and remembered");
process.exit(failures.length ? 1 : 0);
