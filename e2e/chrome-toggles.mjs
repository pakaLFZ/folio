// Browser check of the floating buttons (spec/chrome/floating-chrome.md): the top-left pill (rail toggle, Home, mode, Copy) and the top-right one (Download, inbox, theme, panel toggle) stand at their corners and never move as the rail and panel open and close; every button of the row shares one line, one height and one icon size; a pill has its own glass over the scene and none on an open pane; the panes' content starts below the pills; the text tools' row stands one gutter right of the left pill or of the open rail.
// Also: a fresh browser opens with the rail shut and remembers it opened; the zoom chip shares the mode button's centre line and shows only while zoomed; Home opens the deck list; Copy writes the deck and page; the pane toggles have no tooltip and no shadow. At 1440x900 and 390x844, on its own copy of decks/example-b. Optional argument: a folder for screenshots.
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
const RAIL_PILL = '[data-chrome="rail-toggles"]';
const PANEL_PILL = '[data-chrome="panel-actions"]';
const MODE = '[data-chrome="mode-select"]';
const iconSize = (page, sel) => page.locator(sel).first().locator("svg").first().evaluate((el) => el.getBoundingClientRect().width);
/** The buttons of a pill, left to right as written: each one's name, box and icon. */
const buttonsOf = (page, pill) => page.locator(`${pill} :is(button, a)`).evaluateAll((all) => all.map((el) => {
  const box = el.getBoundingClientRect();
  const icon = el.querySelector("svg").getBoundingClientRect();
  return { name: el.getAttribute("aria-label"), x: box.x, y: box.y, h: box.height, icon: icon.width, iconCentre: (icon.top + icon.bottom) / 2 };
}));
const glassOf = (page, pill) => page.locator(pill).evaluate((el) => getComputedStyle(el).backgroundColor !== "rgba(0, 0, 0, 0)");

async function setOpen(page, name, open) {
  const button = page.getByRole("button", { name });
  if ((await button.getAttribute("aria-expanded")) !== String(open)) await button.click();
  await page.waitForFunction(([n, o]) => document.querySelector(`button[aria-label="${n}"]`)?.getAttribute("aria-expanded") === o, [name, String(open)]);
  await settle(page);
}

async function check(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  const gap = await css(page, "--gutter");
  let first = null;
  for (const [name, rail, panel] of [["both open", true, true], ["rail closed", false, true], ["panel closed", true, false], ["both closed", false, false]]) {
    const at = `${width}, ${name}`;
    await setOpen(page, "Toggle slides", rail);
    await setOpen(page, "Toggle panel", panel);
    const state = { rail: await rect(page, RAIL_PILL), panel: await rect(page, PANEL_PILL) };
    first ??= state;
    expect(same(state.rail, first.rail), `${at}: the top-left pill moved`);
    if (width >= 900) expect(same(state.panel, first.panel), `${at}: the top-right pill moved`);
    const left = await buttonsOf(page, RAIL_PILL), right = await buttonsOf(page, PANEL_PILL);
    expect(left.map((b) => b.name).join() === "Toggle slides,All decks,Mode: Edit,Copy deck and page", `${at}: the top-left pill holds ${left.map((b) => b.name).join()}`);
    expect(right.at(-1).name === "Toggle panel" && right.length === 4, `${at}: the top-right pill holds ${right.map((b) => b.name).join()}`);
    for (const row of width >= 900 ? [[...left, ...right]] : [left, right]) {
      expect(row.every((b, i) => i === 0 || b.x > row[i - 1].x), `${at}: buttons out of order`);
      expect(row.every((b) => Math.abs(b.y - row[0].y) < 0.5 && Math.abs(b.h - row[0].h) < 0.5), `${at}: buttons not on one line: ${JSON.stringify(row)}`);
      expect(row.every((b) => Math.abs(b.iconCentre - row[0].iconCentre) < 0.5 && Math.abs(b.icon - 16) < 0.5), `${at}: icons not 16 px on one centre line: ${JSON.stringify(row)}`);
    }
    if (width < 900) continue;
    expect(Math.abs(state.rail.x - state.rail.y) < 0.5 && Math.abs(state.panel.x + state.panel.w - (width - state.rail.x)) < 0.5 && Math.abs(state.panel.y - state.rail.y) < 0.5, `${at}: a pill is not as far from the top as from its side: ${JSON.stringify(state)}`);
    expect((await glassOf(page, RAIL_PILL)) === !rail && (await glassOf(page, PANEL_PILL)) === !panel, `${at}: a pill has its own glass on an open pane, or none over the scene`);
    if (rail) {
      const pane = await rect(page, 'nav[aria-label="Slides"]');
      expect((await rect(page, 'nav[aria-label="Slides"] [data-rail-slide]')).y >= state.rail.bottom, `${at}: a thumbnail under the pill`);
      state.edge = pane.right;
    }
    if (panel) expect((await rect(page, 'aside[aria-label="Deck panel"] [role="tablist"]')).y >= state.panel.bottom, `${at}: the panel's tabs under the pill`);
    const tools = (await rect(page, '[data-chrome="mode"]')).x;
    expect(Math.abs(tools - (state.edge ?? state.rail.right) - gap) < 0.5, `${at}: the text tools' row ${tools} is not one gutter right of ${state.edge ?? state.rail.right}`);
    if (shots) await page.screenshot({ path: `${shots}/chrome-${name.replace(" ", "-")}.png` });
  }
  await page.close();
}

async function remembered(width, height) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  const toggle = page.getByRole("button", { name: "Toggle slides" });
  const fresh = await toggle.getAttribute("aria-expanded");
  const railHidden = !(await page.locator('nav[aria-label="Slides"]').isVisible());
  expect(fresh === "false" && railHidden, `${width}: fresh load, rail expanded ${fresh}, hidden ${railHidden}`);
  const before = await rect(page, '[data-chrome="rail-toggles"]');
  await toggle.click();
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(MODE);
  const kept = await toggle.getAttribute("aria-expanded");
  const railShown = await page.locator('nav[aria-label="Slides"]').isVisible();
  expect(kept === "true" && railShown, `${width}: after reload, rail expanded ${kept}, shown ${railShown}`);
  expect(same(before, await rect(page, '[data-chrome="rail-toggles"]')), `${width}: rail toggle moved across the reload`);
  console.log(`${width}x${height}`, JSON.stringify({ fresh, kept }));
  await page.close();
}

/** The zoom chip: hidden at fit, shown and on the switch's centre line after a wheel zoom, gone after the delay. */
async function zoomCheck() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  const chip = page.locator('[data-chrome="zoom"]');
  expect((await chip.count()) === 0, "zoom chip present at fit");
  await page.mouse.move(900, 500);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -400);
  await page.keyboard.up("Control");
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-chrome="zoom"]') ?? document.body).opacity === "1" && !!document.querySelector('[data-chrome="zoom"]'), null, { timeout: 3000 }).catch(() => {});
  expect((await chip.count()) === 1 && (await chip.evaluate((el) => getComputedStyle(el).opacity)) === "1", "zoom chip not shown after a wheel zoom");
  const chipCentre = await iconCenter_text(page);
  const modeY = await page.locator(MODE).first().evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
  expect(Math.abs(chipCentre - modeY) < 0.5, `zoom chip centre ${chipCentre} != mode button centre ${modeY}`);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-chrome="zoom"]')).opacity === "0", null, { timeout: 3000 }).catch(() => {});
  expect((await chip.count()) === 1 && (await chip.evaluate((el) => getComputedStyle(el).opacity)) === "0", "zoom chip did not fade after the delay");
  await page.close();
}

/** The zoom chip's own vertical centre (it has no icon, so the box itself is measured). */
async function iconCenter_text(page) {
  return page.locator('[data-chrome="zoom"]').first().evaluate((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
}

/** The sketch toolbar's buttons are one size, their icons as large as those of the panel's tabs. */
async function toolbarCheck() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${editor}&mode=edit`, { waitUntil: "load" });
  await page.waitForSelector('[data-chrome="sketch-toolbar"]');
  const squares = await page.locator('[data-chrome="sketch-toolbar"] [role="toolbar"] button').evaluateAll((buttons) => buttons.map((button) => {
    const box = button.getBoundingClientRect();
    return [box.width, box.height];
  }));
  expect(squares.length === 9 && squares.every(([w, h]) => Math.abs(w - 32) < 0.5 && Math.abs(h - 32) < 0.5), `sketch buttons are not all 32 px squares: ${JSON.stringify(squares)}`);
  const lowerSizes = await Promise.all([
    '[data-chrome="sketch-toolbar"] [role="toolbar"] button',
    'aside[aria-label="Deck panel"] [role="tablist"] button',
  ].map((sel) => iconSize(page, sel)));
  expect(lowerSizes.every((size) => Math.abs(size - 16) < 0.5), `lower toolbar icon widths ${lowerSizes.join(", ")} instead of 16`);
  await page.close();
}

/** The Home button opens the deck list, the mirror of every other deck's row linking back into it. */
async function homeCheck() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  await page.getByRole("link", { name: "All decks" }).click();
  await page.waitForSelector("ul a[href]");
  const onLanding = page.url().endsWith("/") && (await page.locator("h1", { hasText: "folio" }).count()) === 1;
  const deckLink = page.locator("ul a[href]").first();
  const deckHref = onLanding ? await deckLink.getAttribute("href") : null;
  expect(onLanding && !!deckHref, `Home button did not open a deck list with deck links: ${page.url()}`);
  await page.close();
}

/** Copy deck and page puts the deck's folder (relative to the workspace root) and the page in view on the clipboard and lights up for a moment. */
async function copyDeckIdCheck() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ["clipboard-read", "clipboard-write"] });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  const button = page.getByRole("button", { name: "Copy deck and page" });
  await button.click();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(/^decks\/example-b page 1 \(s\d+\)$/.test(clip), `clipboard held "${clip}", not decks/example-b page 1 (<slide id>)`);
  const toast = await page.getByRole("status").filter({ hasText: "Copied" }).textContent({ timeout: 2000 }).catch(() => "");
  expect(toast.includes("decks/example-b"), `notice read "${toast}"`);
  expect((await button.getAttribute("data-copied")) === "true", "the Copy button did not light up");
  await page.waitForFunction(() => !document.querySelector("[data-copied]"), null, { timeout: 3000 }).catch(() => {});
  expect((await button.getAttribute("data-copied")) === null, "the Copy button stayed lit");
  await page.close();
}

/** The rail and panel toggles show no tooltip on hover; the Home and Copy buttons beside them still do. */
async function noToggleTipCheck() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  await page.getByRole("button", { name: "Toggle slides" }).hover();
  await page.waitForTimeout(1000);
  expect((await page.getByRole("tooltip").count()) === 0, "rail toggle shows a tooltip on hover");
  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "Toggle slides" }).click();
  await page.getByRole("button", { name: "Toggle panel" }).hover();
  await page.waitForTimeout(1000);
  expect((await page.getByRole("tooltip").count()) === 0, "panel toggle shows a tooltip on hover");
  await page.mouse.move(0, 0);
  await page.getByRole("link", { name: "All decks" }).hover();
  await page.waitForFunction(() => document.querySelector('[role="tooltip"]'), null, { timeout: 2000 }).catch(() => {});
  expect((await page.getByRole("tooltip").count()) === 1, "Home button lost its tooltip");
  await page.close();
}

/** The rail and panel toggles carry no visible box-shadow, open or shut; the pill they stand in does over the scene. */
async function noToggleShadowCheck() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(editor, { waitUntil: "load" });
  await page.waitForSelector(MODE);
  const shadow = (sel) => page.locator(sel).first().evaluate((el) => getComputedStyle(el).boxShadow);
  const invisible = (css) => css === "none" || [...css.matchAll(/rgba?\([^)]*,\s*([0-9.]+)\)/g)].every((m) => parseFloat(m[1]) === 0);
  const railToggle = '[data-chrome="rail-toggles"] button[aria-label="Toggle slides"]';
  const panelToggle = '[data-chrome="panel-toggle"]';
  for (const [rail, panel] of [[false, false], [true, true]]) {
    await setOpen(page, "Toggle slides", rail);
    await setOpen(page, "Toggle panel", panel);
    const railShadow = await shadow(railToggle), panelShadow = await shadow(panelToggle);
    expect(invisible(railShadow), `rail toggle (open=${rail}) has a shadow: ${railShadow}`);
    expect(invisible(panelShadow), `panel toggle (open=${panel}) has a shadow: ${panelShadow}`);
    if (!rail) expect(!invisible(await shadow(RAIL_PILL)), "the top-left pill has no lift when the rail is shut");
  }
  await page.close();
}

await remembered(1440, 900);
await remembered(390, 844);
await check(1440, 900);
await check(390, 844);
await zoomCheck();
await toolbarCheck();
await homeCheck();
await copyDeckIdCheck();
await noToggleTipCheck();
await noToggleShadowCheck();
await browser.close();
await server.stop();
console.log(failures.length ? `FAIL ${failures.join("; ")}` : "PASS the floating pills stay at their corners on one line, clear of the panes; rail remembered, zoom chip, sketch buttons, Home, Copy, no toggle tooltip or shadow");
process.exit(failures.length ? 1 : 0);
