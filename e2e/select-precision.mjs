// Browser check for selection precision (spec/slides/drawing.md, "Select and edit"): a shape placed at a
// known box on the built-in plain canvas is selected by a click at a known pt, including a sub-tenth pt off
// the 0.1 grid and after zooming in, and the selection frame lies on the shape's own box within 1 px — so
// the pointer round-trip (client px -> slide pt -> screen px) never drifts the frame from the shape.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { settle, still } from "./lib/page.mjs";
import { bin, start, workspace } from "./lib/server.mjs";

const root = workspace({ decks: [] });
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
folio("init-deck", "decks/p", "--title", "Precision");
folio("new", "decks/p", "--template", "canvas");
folio("shape", "add", "decks/p/s001", "rect", "--box", "100,100,200,100", "--fill", "blue");
const props = () => JSON.parse(readFileSync(join(root, "decks/p/slides/s001.json"), "utf8")).elements.s.props;
const slots = () => props().overrides?.slots ?? {};

const server = await start(root);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${server.token("p")}/?slide=s001&mode=edit`, { waitUntil: "load" });
await still(page);

const canvas = await page.evaluate(() => {
  const el = document.querySelector("main .folio-slide");
  return { w: parseFloat(el.style.width), h: parseFloat(el.style.height) };
});
/** The screen point of a canvas point, read from the slide's own box at the time of asking. */
async function screen([x, y]) {
  const box = await page.locator("main .folio-slide").boundingBox();
  return [box.x + (x * box.width) / canvas.w, box.y + (y * box.height) / canvas.h];
}
const rectOf = (sel) => page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON() ?? null, sel);
const within = (a, b) => ["x", "y", "width", "height"].every((k) => Math.abs(a[k] - b[k]) <= 1);
const handles = () => page.locator('[data-shape-selected="shape:a"] [data-shape-handle]').count();
const selectedName = () => page.evaluate(() => document.querySelector("[data-shape-selected]")?.getAttribute("data-shape-selected") ?? "none");

check("the shape is written at the known box", slots()["shape:a"]?.role === "shape" && JSON.stringify(slots()["shape:a"].box) === "[100,100,200,100]", JSON.stringify(slots()["shape:a"]));

let centre = await screen([200, 150]);
await page.mouse.click(centre[0], centre[1]);
await settle(page);
check("a click at the shape's centre selects shape:a with eight handles", (await selectedName()) === "shape:a" && (await handles()) === 8, `${await selectedName()}, ${await handles()} handles`);

const frame = await rectOf('[data-shape-selected="shape:a"] [data-shape-frame]');
const slot = await rectOf('main [data-slot="shape:a"]');
check("the selection frame sits on the shape's own box, within 1 px", !!frame && !!slot && within(frame, slot), `${JSON.stringify(frame)} vs ${JSON.stringify(slot)}`);

const sub = await screen([200.06, 150.04]);
await page.mouse.click(sub[0], sub[1]);
await settle(page);
check("a click at a sub-tenth pt inside the shape still selects it", (await selectedName()) === "shape:a", await selectedName());

await page.keyboard.press("=");
await settle(page);
centre = await screen([200, 150]);
await page.mouse.click(centre[0], centre[1]);
await settle(page);
check("zoomed in, a click at the same pt still selects the shape", (await selectedName()) === "shape:a", await selectedName());
const frameZoomed = await rectOf('[data-shape-selected="shape:a"] [data-shape-frame]');
const slotZoomed = await rectOf('main [data-slot="shape:a"]');
check("zoomed in, the frame still sits on the shape's box within 1 px", !!frameZoomed && !!slotZoomed && within(frameZoomed, slotZoomed), `${JSON.stringify(frameZoomed)} vs ${JSON.stringify(slotZoomed)}`);

// Back to fit, then pan with a right-button drag. The shape layer reads the
// canvas's own screen transform (which carries the pan), so a click after a
// pan must still land on the shape and the frame on its box.
await page.keyboard.press("0");
await settle(page);
const slideBefore = await rectOf("main .folio-slide");
await page.mouse.move(slideBefore.x + slideBefore.width / 2, slideBefore.y + slideBefore.height / 2);
await page.mouse.down({ button: "right" });
await page.mouse.move(slideBefore.x + slideBefore.width / 2 - 70, slideBefore.y + slideBefore.height / 2 - 40, { steps: 6 });
await page.mouse.up({ button: "right" });
await settle(page);
centre = await screen([200, 150]);
await page.mouse.click(centre[0], centre[1]);
await settle(page);
check("after a right-drag pan, a click at the shape's centre still selects it", (await selectedName()) === "shape:a", await selectedName());
const framePanned = await rectOf('[data-shape-selected="shape:a"] [data-shape-frame]');
const slotPanned = await rectOf('main [data-slot="shape:a"]');
check("after a pan, the frame still sits on the shape's box within 1 px", !!framePanned && !!slotPanned && within(framePanned, slotPanned), `${JSON.stringify(framePanned)} vs ${JSON.stringify(slotPanned)}`);

// A click just inside the box's edge selects (the hit area is the box itself);
// a click on the empty slide deselects first so the edge click is the one that selects.
const empty = await screen([400, 400]);
await page.mouse.click(empty[0], empty[1]);
await settle(page);
const edge = await screen([100.5, 150]);
await page.mouse.click(edge[0], edge[1]);
await settle(page);
check("a click just inside the shape's edge selects it", (await selectedName()) === "shape:a", await selectedName());

// A fractional device pixel ratio (Windows 125%/150% scaling) must not shift
// the pointer round-trip: client px -> slide pt has to use the same CSS px the
// pointer reports. The old getScreenCTM() path could carry the DPR into the
// matrix and land the click off by that factor; the rect path reads
// getBoundingClientRect(), which is always CSS px.
const dprPage = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25 });
dprPage.on("pageerror", (e) => console.log("pageerror", e.message));
await dprPage.goto(`${server.base}/${server.token("p")}/?slide=s001&mode=edit`, { waitUntil: "load" });
await still(dprPage);
const dprCanvas = await dprPage.evaluate(() => {
  const el = document.querySelector("main .folio-slide");
  return { w: parseFloat(el.style.width), h: parseFloat(el.style.height) };
});
const dprSlide = await dprPage.locator("main .folio-slide").boundingBox();
const dprCentre = [dprSlide.x + (200 * dprSlide.width) / dprCanvas.w, dprSlide.y + (150 * dprSlide.height) / dprCanvas.h];
await dprPage.mouse.click(dprCentre[0], dprCentre[1]);
await settle(dprPage);
const dprSelected = await dprPage.evaluate(() => document.querySelector("[data-shape-selected]")?.getAttribute("data-shape-selected") ?? "none");
check("at 125% device scaling, a click at the shape's centre still selects it", dprSelected === "shape:a", dprSelected);
const dprFrame = await dprPage.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON() ?? null, '[data-shape-selected="shape:a"] [data-shape-frame]');
const dprSlot = await dprPage.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON() ?? null, 'main [data-slot="shape:a"]');
check("at 125% device scaling, the frame sits on the shape's box within 1 px", !!dprFrame && !!dprSlot && within(dprFrame, dprSlot), `${JSON.stringify(dprFrame)} vs ${JSON.stringify(dprSlot)}`);
await dprPage.close();

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
