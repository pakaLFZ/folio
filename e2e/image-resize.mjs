// Browser check for deforming pictures as in PowerPoint (spec/slides/images.md, "Deforming a picture"), on its own
// workspace: a 2:1 red PNG in a layout figure slot of another shape is drawn whole; its first corner drag turns the box
// into the image's 2:1 shape and stores fit "fill"; a side handle deforms it; a corner keeps the box's ratio; Shift on a
// corner deforms freely; the image is drawn stretched to the box; the element menu's Reset aspect ratio sets the height
// from the image and Ctrl+Z undoes it; the PPTX carries the original picture stretched to the box, and the PDF page shows
// the picture reaching the box's sides. Every step is asserted on the slide file on disk.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { settle, still } from "./lib/page.mjs";
import { bin, start, until, workspace } from "./lib/server.mjs";

const { unzipSync, strFromU8 } = createRequire(new URL("../packages/server/package.json", import.meta.url))("fflate");
const root = workspace({ decks: [] });
const results = [];
const check = (name, ok, detail) => (results.push(!!ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
folio("init-deck", "decks/d", "--template", "nus-icl@2", "--title", "D");
folio("new", "decks/d", "--template", "note-wide-figure");
const deck = join(root, "decks/d");
const canvasW = JSON.parse(readFileSync(join(root, "templates/nus-icl/pack.json"), "utf8")).canvas.w;
const slot = () => {
  const props = JSON.parse(readFileSync(join(deck, "slides/s001.json"), "utf8")).elements.s.props;
  return props.overrides?.slots?.["fig:a"] ?? {};
};
const ratio = (box) => box[2] / box[3];
const near = (a, b, tol = 0.03) => Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1);

const server = await start(root);
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${server.token("d")}/?mode=edit&slide=s001`, { waitUntil: "load" });
await still(page);
const png = Buffer.from(await page.evaluate(async () => {
  const canvas = new OffscreenCanvas(200, 100);
  const g = canvas.getContext("2d");
  g.fillStyle = "#ff0000";
  g.fillRect(0, 0, 200, 100);
  return [...new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer())];
}));
const saved = await (await fetch(`${server.base}/${server.token("d")}/figures`, { method: "POST", headers: { "content-type": "image/png", "x-file-name": "red.png" }, body: png })).json();
const patchFile = join(root, "p.json");
writeFileSync(patchFile, JSON.stringify([{ op: "add", path: "/elements/s/props/fig:a", value: saved.path }]));
folio("patch", "decks/d/s001", patchFile);
await page.reload({ waitUntil: "load" });
await still(page);
await page.waitForFunction(() => document.querySelector('main [data-slot="fig:a"] img')?.naturalWidth > 0);

const slide = await page.locator("main .folio-slide").boundingBox();
const ptPerPx = canvasW / slide.width;
const drawn = () => page.evaluate(() => ["left", "top", "width", "height"].map((k) => parseFloat(document.querySelector('main [data-slot="fig:a"]').style.getPropertyValue(k))));
const startBox = await drawn();
const handle = async (name, dx, dy, shift = false) => {
  await page.locator('[data-shape-hit="fig:a"]').click({ position: { x: 8, y: 8 } });
  const h = await page.locator(`[data-shape-selected="fig:a"] [data-shape-handle="${name}"]`).boundingBox();
  const [x, y] = [h.x + h.width / 2, h.y + h.height / 2];
  const before = JSON.stringify(slot());
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (shift) await page.keyboard.down("Shift");
  for (let i = 1; i <= 5; i++) await page.mouse.move(x + (dx * i) / 5, y + (dy * i) / 5);
  await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
  await until(() => JSON.stringify(slot()) !== before && slot().box);
  await settle(page);
  return slot().box;
};

check("the starting slot is not the image's 2:1 shape, and no fit is stored", !near(ratio(startBox), 2) && slot().fit === undefined, JSON.stringify(startBox));
const first = await handle("se", -200, -200);
check("the first corner drag turns the box into the image's 2:1 shape and stores fit fill", near(ratio(first), 2, 0.02) && slot().fit === "fill", JSON.stringify(first));
const side = await handle("e", 80, 0);
check("a side handle deforms it: only the width changes", near(side[2], first[2] + 80 * ptPerPx, 0.03) && side[3] === first[3] && side[0] === first[0], `${JSON.stringify(first)} -> ${JSON.stringify(side)}`);
const corner = await handle("se", 60, 10);
check("a corner handle keeps the box's ratio", near(ratio(corner), ratio(side), 0.02) && corner[2] > side[2], `${ratio(side).toFixed(3)} -> ${ratio(corner).toFixed(3)}`);
const free = await handle("se", 40, -40, true);
check("Shift on a corner deforms freely", free[2] > corner[2] && free[3] < corner[3], `${JSON.stringify(corner)} -> ${JSON.stringify(free)}`);
const img = await page.evaluate(() => {
  const el = document.querySelector('main [data-slot="fig:a"]');
  const i = el.querySelector("img");
  const [a, b] = [el.getBoundingClientRect(), i.getBoundingClientRect()];
  return { fit: getComputedStyle(i).objectFit, dw: Math.abs(a.width - b.width), dh: Math.abs(a.height - b.height) };
});
check("the image is drawn stretched to exactly its box", img.fit === "fill" && img.dw < 1 && img.dh < 1, JSON.stringify(img));

const hit = await page.locator('[data-shape-hit="fig:a"]').boundingBox();
await page.mouse.click(hit.x + hit.width / 2, hit.y + hit.height / 2, { button: "right" });
const menu = page.locator('[role="menu"][aria-label="Element actions"]');
await menu.getByRole("menuitem", { name: /Reset aspect ratio/ }).click();
const reset = await until(() => near(ratio(slot().box), 2, 0.01) && slot().box);
check("Reset aspect ratio keeps left, top and width and sets the height from the image", !!reset && reset[0] === free[0] && reset[1] === free[1] && reset[2] === free[2] && slot().fit === "fill", JSON.stringify(reset));
await page.keyboard.press("Escape");
await page.mouse.click(slide.x + 5, slide.y + slide.height - 5);
await page.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
const undone = await until(() => JSON.stringify(slot().box) === JSON.stringify(free));
check("Ctrl+Z undoes the reset", !!undone, JSON.stringify(slot().box));

const wide = await handle("e", 30, 0);
const pptxPath = join(root, "d.pptx");
folio("pptx", "decks/d", "--out", pptxPath);
const zip = unzipSync(readFileSync(pptxPath));
const slideXml = strFromU8(zip["ppt/slides/slide1.xml"]);
const pic = slideXml.match(/<p:pic>.*?name="fig:a".*?<\/p:pic>/s)?.[0] ?? "";
const ext = pic.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
const rid = pic.match(/r:embed="(rId\d+)"/)?.[1];
const rels = strFromU8(zip["ppt/slides/_rels/slide1.xml.rels"]);
const media = rels.match(new RegExp(`Id="${rid}"[^>]*Target="\\.\\./media/([^"]+)"`))?.[1] ?? rels.match(new RegExp(`Target="\\.\\./media/([^"]+)"[^>]*Id="${rid}"`))?.[1];
const same = media && Buffer.from(zip[`ppt/media/${media}`]).equals(png);
check("the PPTX carries the original picture stretched to the box", !!ext && same && pic.includes("<a:stretch><a:fillRect/></a:stretch>") && near(Number(ext[1]) / Number(ext[2]), ratio(wide), 0.01), `ext ${ext?.slice(1)} media ${media} same ${same}`);

const pdfPath = join(root, "d.pdf");
folio("pdf", "decks/d", "--out", pdfPath);
if (process.platform === "darwin") execFileSync("sips", ["-s", "format", "png", pdfPath, "--out", join(root, "page-1.png")]);
else execFileSync("pdftoppm", ["-r", "72", "-png", "-f", "1", "-l", "1", pdfPath, join(root, "page")]);
const pagePng = readFileSync(join(root, "page-1.png")).toString("base64");
const pixels = await page.evaluate(async ({ data, box }) => {
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
  g.drawImage(bitmap, 0, 0);
  const at = (x, y) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)];
  return [at(box[0] + 4, box[1] + box[3] / 2), at(box[0] + box[2] - 4, box[1] + box[3] / 2)];
}, { data: pagePng, box: wide });
check("the PDF page shows the picture reaching both sides of its box", pixels.every(([r, g, b]) => r > 200 && g < 60 && b < 60), JSON.stringify(pixels));

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
