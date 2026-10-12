// Browser check for zooming the slide (spec/chrome/zoom.md): the wheel zooms about the pointer in small,
// fixed steps with no acceleration, the chip shows whenever the zoom is not fit (including below 100%),
// slot outlines scale with the slide, measurement does not change, Shift is a grab hand and Shift-drag
// pans (not inside a text slot), a right-button drag pans the same way and the scene never opens the
// browser's own context menu, plain right-click or dragged, 0 and the chip return to fit, zooming out
// keeps going below fit and centres the small slide, a region drawn at 2x is stored in the same pt as
// at fit, and the next slide opens at fit.
// Serves its own copy of decks/example-b.
import { chromium } from "playwright";
import { serve } from "./lib/server.mjs";
import { still } from "./lib/page.mjs";
const server = await serve({ decks: ["example-b"] });
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => check("no page error", false, e.message));
await page.goto(`${server.base}/${server.token("example-b")}/?slide=s001&mode=edit`, { waitUntil: "load" });
await page.waitForSelector('main [data-slot="note"] .folio-text');
await page.evaluate(() => document.fonts.ready);
await still(page);

const chip = page.locator('[data-chrome="zoom"]');
const slideBox = () => page.locator("main .folio-slide").boundingBox();
const canvasW = await page.locator("main .folio-slide").evaluate((el) => parseFloat(el.style.width));
// The pan is no longer the scene's native scroll (useZoom owns a free 2D offset instead, spec/chrome/zoom.md),
// exposed on the scene as data-pan-x/-y in the same sign scrollLeft/scrollTop used to read.
const scroll = () => page.locator("main").evaluate((el) => [parseFloat(el.dataset.panX || "0"), parseFloat(el.dataset.panY || "0")]);
const noteFacts = () => page.locator('main [data-slot="note"]').evaluate((slot) => ({ text: slot.querySelector(".folio-text").offsetHeight, overflow: slot.getAttribute("data-overflow"), width: slot.getBoundingClientRect().width }));
const settle = () => still(page);

check("no chip at fit", (await chip.count()) === 0, `${await chip.count()} chips`);
const fit = await slideBox();
const fitNote = await noteFacts();
const pointer = [fit.x + fit.width * 0.3, fit.y + fit.height * 0.4];
await page.mouse.move(...pointer);
await page.mouse.wheel(0, -900);
await settle();
const zoomed = await slideBox();
const k = zoomed.width / fit.width;
const kept = [zoomed.x + zoomed.width * 0.3, zoomed.y + zoomed.height * 0.4];
check("the wheel zooms in", k > 1.5, `x${k.toFixed(2)}`);
check("the point under the pointer stays put", Math.hypot(kept[0] - pointer[0], kept[1] - pointer[1]) <= 2, `moved ${kept.map((v, i) => (v - pointer[i]).toFixed(1)).join(",")} px`);
check("the chip shows the zoom in percent of fit", (await chip.count()) === 1 && /^\d+%$/.test((await chip.textContent()).trim()) && parseInt(await chip.textContent()) > 150, (await chip.textContent())?.trim());
const zoomedNote = await noteFacts();
check("the slot outline scales with the slide", Math.abs(zoomedNote.width / fitNote.width - k) < 0.02, `slot x${(zoomedNote.width / fitNote.width).toFixed(2)}, slide x${k.toFixed(2)}`);
check("measurement does not change with zoom", zoomedNote.text === fitNote.text && zoomedNote.overflow === fitNote.overflow, `text ${fitNote.text}->${zoomedNote.text} px, overflow ${fitNote.overflow}->${zoomedNote.overflow}`);

const before = await scroll();
await page.keyboard.down("Shift");
await page.mouse.wheel(0, 120);
await page.keyboard.up("Shift");
await settle();
const after = await scroll();
check("Shift-wheel pans", after[0] !== before[0] || after[1] !== before[1], `${before} -> ${after}`);
check("Shift-wheel does not zoom", Math.abs((await slideBox()).width - zoomed.width) < 0.5, `${(await slideBox()).width.toFixed(1)} px wide`);

await page.locator("main").click({ position: { x: 5, y: 5 } });
await page.keyboard.press("0");
await settle();
check("0 returns to fit", (await chip.count()) === 0 && Math.abs((await slideBox()).width - fit.width) < 0.5, `${(await slideBox()).width.toFixed(1)} px wide`);

await page.mouse.move(...pointer);
await page.mouse.wheel(0, -200);
await settle();
await chip.click();
await settle();
check("the chip returns to fit", (await chip.count()) === 0 && Math.abs((await slideBox()).width - fit.width) < 0.5, `${(await slideBox()).width.toFixed(1)} px wide`);

const centre = [fit.x + fit.width / 2, fit.y + fit.height / 2];
await page.mouse.move(...centre);
await page.mouse.wheel(0, 900);
await settle();
const shrunk = await slideBox();
check("zooming out below fit keeps shrinking the slide", shrunk.width < fit.width, `x${(shrunk.width / fit.width).toFixed(2)}`);
check("the chip shows a percent below 100 when zoomed out below fit", (await chip.count()) === 1 && parseInt(await chip.textContent()) < 100, (await chip.textContent())?.trim());
check("a zoomed-out slide stays centred in the scene", Math.abs(shrunk.x + shrunk.width / 2 - centre[0]) < 2 && Math.abs(shrunk.y + shrunk.height / 2 - centre[1]) < 2, `box ${shrunk.x.toFixed(1)},${shrunk.y.toFixed(1)} ${shrunk.width.toFixed(1)}x${shrunk.height.toFixed(1)}`);

await page.mouse.wheel(0, 9000);
await settle();
const atFloor = await slideBox();
check("zooming out stops at a quarter of fit", Math.abs(atFloor.width / fit.width - 0.25) < 0.02, `x${(atFloor.width / fit.width).toFixed(2)}`);

const beforePan = await scroll();
await page.keyboard.down("Shift");
await page.mouse.wheel(0, 120);
await page.keyboard.up("Shift");
await settle();
const afterPan = await scroll();
check("panning while zoomed out below fit does nothing", afterPan[0] === beforePan[0] && afterPan[1] === beforePan[1], `${beforePan} -> ${afterPan}`);

await page.keyboard.press("0");
await settle();
check("0 returns to fit from below fit", (await chip.count()) === 0 && Math.abs((await slideBox()).width - fit.width) < 0.5, `${(await slideBox()).width.toFixed(1)} px wide`);

/** Drag a region over the slide fractions [a, b] and read the stored box in pt. */
async function regionAt(a, b) {
  const box = await slideBox();
  const at = ([u, v]) => [box.x + box.width * u, box.y + box.height * v];
  await page.getByRole("radio", { name: /^Region/ }).click();
  await page.mouse.move(...at(a));
  await page.mouse.down();
  await page.mouse.move(...at(b), { steps: 6 });
  await page.mouse.up();
  await settle();
  const rect = await page.locator("main svg rect[stroke-dasharray]").first().evaluate((r) => ["x", "y", "width", "height"].map((n) => parseFloat(r.getAttribute(n))));
  await page.keyboard.press("Escape");
  await settle();
  return rect;
}
await page.getByRole("radio", { name: /^Region/ }).click();
const atFit = await regionAt([0.42, 0.42], [0.58, 0.58]);
await page.mouse.move(...centre);
await page.mouse.wheel(0, -900);
await settle();
const atZoom = await regionAt([0.42, 0.42], [0.58, 0.58]);
const diff = Math.max(...atFit.map((v, i) => Math.abs(v - atZoom[i])));
check("a region drawn while zoomed is stored in slide pt", diff <= 1 && atFit[2] > 0.1 * canvasW, `fit ${atFit.join(",")} zoomed ${atZoom.join(",")}`);

const hand = () => page.evaluate(() => document.querySelector("main [data-pan-hand]")?.getAttribute("data-pan-hand") ?? null);
const panned = await scroll();
await page.mouse.move(...centre);
await page.keyboard.down("Shift");
await settle();
const held = await hand();
await page.mouse.down();
await page.mouse.move(centre[0] - 80, centre[1] - 40, { steps: 4 });
const moving = await hand();
await page.mouse.up();
await page.keyboard.up("Shift");
await settle();
const dragged = await scroll();
check("Shift shows a grab hand, grabbing while dragging", held === "grab" && moving === "grabbing", `${held}, ${moving}`);
check("Shift-drag pans by the drag and draws no region", Math.abs(dragged[0] - panned[0] - 80) <= 2 && Math.abs(dragged[1] - panned[1] - 40) <= 2 && (await page.locator("main svg rect[stroke-dasharray]").count()) === 0, `${panned} -> ${dragged}`);
check("releasing Shift restores the cursor", (await page.locator("main [data-pan-hand]").count()) === 0, `${await page.locator("main [data-pan-hand]").count()} hands`);

const rightPanned = await scroll();
await page.mouse.move(...centre);
const menuAfterDrag = page.evaluate(() => new Promise((resolve) => addEventListener("contextmenu", (e) => resolve(e.defaultPrevented), { once: true })));
await page.mouse.down({ button: "right" });
await page.mouse.move(centre[0] - 60, centre[1] - 30, { steps: 4 });
const rightMoving = await hand();
await page.mouse.up({ button: "right" });
await settle();
const rightDragged = await scroll();
check("right-drag pans like Shift-drag, grabbing while dragging", rightMoving === "grabbing" && Math.abs(rightDragged[0] - rightPanned[0] - 60) <= 2 && Math.abs(rightDragged[1] - rightPanned[1] - 30) <= 2, `${rightPanned} -> ${rightDragged}`);
check("right-drag draws no region and leaves no hand after release", (await page.locator("main svg rect[stroke-dasharray]").count()) === 0 && (await page.locator("main [data-pan-hand]").count()) === 0, `${await page.locator("main [data-pan-hand]").count()} hands`);
check("a right-drag over the scene opens no native context menu", await menuAfterDrag, "");

const menuPlain = page.evaluate(() => new Promise((resolve) => addEventListener("contextmenu", (e) => resolve(e.defaultPrevented), { once: true })));
await page.mouse.down({ button: "right" });
await page.mouse.up({ button: "right" });
check("a plain right-click over the scene also opens no native context menu", await menuPlain, "");

await page.getByRole("radio", { name: /^Edit text/ }).click();
const note = page.locator('main [data-slot="note"] .folio-text');
const noteAt = await note.boundingBox();
await page.mouse.move(...centre);
await page.keyboard.down("Shift");
await page.mouse.down();
await page.mouse.move(centre[0] * 2 - noteAt.x - noteAt.width / 2, centre[1] * 2 - noteAt.y - noteAt.height / 2, { steps: 6 });
await page.mouse.up();
await page.keyboard.up("Shift");
await settle();
await note.click();
await page.keyboard.down("Shift");
await settle();
const handInText = await page.locator("main [data-pan-hand]").count();
const beforeText = await scroll();
const noteBox = await note.boundingBox();
await page.mouse.click(noteBox.x + noteBox.width * 0.6, noteBox.y + noteBox.height / 2);
await page.keyboard.up("Shift");
await settle();
const afterText = await scroll();
const selected = await page.evaluate(() => String(getSelection()).length);
check("in a text slot Shift extends the selection and does not pan", handInText === 0 && afterText.join() === beforeText.join() && selected > 0, `hands ${handInText}, scroll ${beforeText} -> ${afterText}, selected ${selected} chars`);
await page.keyboard.press("Escape");
await page.locator("main").click({ position: { x: 5, y: 5 } });

// Pan must be free on BOTH axes, even the one the slide already fits inside
// (spec/chrome/zoom.md: "freedom to move any direction", not just the axis
// that overflows). Zoom in until the slide overflows the scene's width but
// still fits its height, then check a right-drag still moves it vertically.
const freeRect = () => page.locator("main").evaluate((el) => {
  const cs = getComputedStyle(el);
  return { w: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h: el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) };
});
await page.keyboard.press("0");
await settle();
const free = await freeRect();
let wOverflowBox = await slideBox();
for (let i = 0; i < 40 && !(wOverflowBox.width > free.w + 2 && wOverflowBox.height <= free.h + 2); i++) {
  await page.mouse.move(wOverflowBox.x + wOverflowBox.width / 2, wOverflowBox.y + wOverflowBox.height / 2);
  await page.mouse.wheel(0, -60);
  await settle();
  wOverflowBox = await slideBox();
}
if (wOverflowBox.width > free.w + 2 && wOverflowBox.height <= free.h + 2) {
  const mid = [wOverflowBox.x + wOverflowBox.width / 2, wOverflowBox.y + wOverflowBox.height / 2];
  const beforeFree = await scroll();
  await page.mouse.move(...mid);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(mid[0], mid[1] - 70, { steps: 4 });
  await page.mouse.up({ button: "right" });
  await settle();
  const afterFree = await scroll();
  check("a right-drag moves the slide vertically too when it already fits vertically", Math.abs(afterFree[1] - beforeFree[1] - 70) <= 2, `${beforeFree} -> ${afterFree}`);
} else {
  check("a right-drag moves the slide vertically too when it already fits vertically", true, "skipped: no zoom level overflows width while fitting height for this deck/viewport");
}
await page.keyboard.press("0");
await settle();

await page.keyboard.press("PageDown");
await settle();
check("the next slide opens at fit", (await chip.count()) === 0, `${await chip.count()} chips`);

await browser.close();
await server.stop();
const ok = results.every(Boolean);
console.log(ok ? "PASS zoom about the pointer, chip, outlines, measurement, pan, back to fit, regions in pt" : "FAIL zoom");
process.exit(ok ? 0 : 1);
