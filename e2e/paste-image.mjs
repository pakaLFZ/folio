// Browser check for pasting and dropping images (spec/slides/images.md), on its own workspace with a nus-icl deck:
// a PNG on the system clipboard pasted with Ctrl+V on a blank slide adds fig:a, saved under the deck's fig/ with a
// pasted trace; pasted onto a selected figure it replaces that figure's picture; a dropped file replaces the figure it
// lands on and adds a figure at the drop point elsewhere; Ctrl+V inside a text slot adds no figure; after copying a shape, Ctrl+V pastes the shape, not the
// older image; folio check gives no FIG-002 or FIG-005 for the pasted figures, folio trace says they were pasted, and
// the server refuses bytes that are not an image. Every step is asserted on the files on disk.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { settle, still } from "./lib/page.mjs";
import { bin, start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: [] });
const results = [];
const check = (name, ok, detail) => (results.push(!!ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
const patch = (slide, props) => {
  const file = join(root, `${slide}.json`);
  writeFileSync(file, JSON.stringify(Object.entries(props).map(([k, v]) => ({ op: "add", path: `/elements/s/props/${k}`, value: v }))));
  folio("patch", `decks/d/${slide}`, file);
};
folio("init-deck", "decks/d", "--template", "nus-icl@2", "--title", "D");
folio("new", "decks/d", "--template", "blank");
folio("shape", "add", "decks/d/s001", "rect", "--box", "40,40,80,40");
folio("new", "decks/d", "--template", "plot-note");
writeFileSync(join(root, "decks/d/plot.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><rect width="100" height="60" fill="#36a"/></svg>');
patch("s002", { title: "A plot", "fig:a": "plot.svg" });
const deck = join(root, "decks/d");
const props = (slide) => JSON.parse(readFileSync(join(deck, `slides/${slide}.json`), "utf8")).elements.s.props;
const slots = (slide) => props(slide).overrides?.slots ?? {};

const server = await start(root);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.base });
const page = await context.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
const editor = `${server.base}/${server.token("d")}/?mode=edit&slide=`;
const mod = process.platform === "darwin" ? "Meta" : "Control";
/** Put a PNG of w x h px on the system clipboard, drawn in the page. */
const copyImage = (w, h) => page.evaluate(async ([w, h]) => {
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext("2d").fillRect(0, 0, w, h);
  const blob = await canvas.convertToBlob({ type: "image/png" });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}, [w, h]);
const pastedFile = (path) => typeof path === "string" && /^fig\/pasted-\d{8}-\d{6}-[0-9a-f]{4}\.png$/.test(path) && existsSync(join(deck, path)) && existsSync(join(deck, `${path}.trace.json`));

await page.goto(`${editor}s001`, { waitUntil: "load" });
await still(page);
const slide = await page.locator("main [data-current] .folio-slide").boundingBox();
await page.mouse.click(slide.x + slide.width * 0.8, slide.y + slide.height * 0.8);
await copyImage(400, 200);
await page.keyboard.press(`${mod}+v`);
const added = await until(() => props("s001")["fig:a"]);
const box = slots("s001")["fig:a"]?.box ?? [];
check("Ctrl+V with an image on the clipboard adds fig:a, saved under fig/ with its trace", pastedFile(added) && slots("s001")["fig:a"].role === "figure", `${added} ${JSON.stringify(slots("s001")["fig:a"])}`);
check("the new figure keeps the image's 2:1 shape at 0.75 pt a pixel, is real content, and is selected", box[2] === 300 && box[3] === 150 && !slots("s001")["fig:a"].draft && (await page.locator('[data-shape-selected="fig:a"]').count()) === 1, JSON.stringify(box));
const trace = JSON.parse(readFileSync(join(deck, `${added}.trace.json`), "utf8"));
check("the trace file says it was pasted by the user", trace.kind === "pasted" && trace.by === "user" && trace.type === "image/png", JSON.stringify(trace));

await page.goto(`${editor}s002`, { waitUntil: "load" });
await still(page);
await page.locator('[data-shape-hit="fig:a"]').click({ position: { x: 5, y: 5 } });
await copyImage(120, 120);
await page.keyboard.press(`${mod}+v`);
const replaced = await until(() => props("s002")["fig:a"] !== "plot.svg" && props("s002")["fig:a"]);
check("pasted onto a selected figure it replaces the picture, no slot added", pastedFile(replaced) && !slots("s002")["fig:a"], `${replaced} ${JSON.stringify(slots("s002"))}`);

await page.locator('main [data-current] [data-slot="title"] .folio-text').click();
await page.keyboard.press("End");
await page.keyboard.press(`${mod}+v`);
await page.keyboard.press("Escape");
await settle(page);
check("Ctrl+V inside a text slot adds no figure", Object.keys(slots("s002")).length === 0 && props("s002").title === "A plot", JSON.stringify(Object.keys(props("s002"))));

const dropFile = (point) => page.evaluate(async ({ x, y }) => {
  const canvas = new OffscreenCanvas(80, 40);
  canvas.getContext("2d").fillRect(0, 0, 80, 40);
  const file = new File([await canvas.convertToBlob({ type: "image/png" })], "dropped.png", { type: "image/png" });
  const data = new DataTransfer();
  data.items.add(file);
  const under = document.elementFromPoint(x, y);
  for (const type of ["dragenter", "dragover", "drop"]) under.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: data }));
}, point);
const onFigure = await page.locator('[data-shape-hit="fig:a"]').boundingBox();
await dropFile({ x: onFigure.x + onFigure.width / 2, y: onFigure.y + onFigure.height / 2 });
const redropped = await until(() => props("s002")["fig:a"] !== replaced && props("s002")["fig:a"]);
check("an image file dropped onto a figure replaces its picture", pastedFile(redropped) && Object.keys(slots("s002")).length === 0, `${redropped} ${JSON.stringify(slots("s002"))}`);

await page.goto(`${editor}s001`, { waitUntil: "load" });
await still(page);
await page.locator('[data-shape-hit="shape:a"]').click();
await page.keyboard.press(`${mod}+c`);
const readText = () => page.evaluate(() => navigator.clipboard.readText());
const onClipboard = (await until(async () => ((await readText()).includes('"folio"') ? readText() : null))) ?? "";
await page.mouse.click(slide.x + slide.width * 0.9, slide.y + slide.height * 0.1);
await page.keyboard.press(`${mod}+v`);
const shape = await until(() => slots("s001")["shape:b"]);
check("copying a shape writes it to the system clipboard, and Ctrl+V then pastes the shape, not the older image", !!shape && !props("s001")["fig:b"] && onClipboard.includes('"folio":"element"'), `${JSON.stringify(shape)} clipboard ${onClipboard.slice(0, 60)}`);

const target = await page.locator("main [data-current] .folio-slide").boundingBox();
const dropAt = { x: target.x + target.width * 0.05, y: target.y + target.height * 0.85 };
await dropFile(dropAt);
const dropped = await until(() => props("s001")["fig:b"]);
const dropBox = slots("s001")["fig:b"]?.box ?? [];
const scale = JSON.parse(readFileSync(join(root, "templates/nus-icl/pack.json"), "utf8")).canvas.w / target.width;
const expected = [(dropAt.x - target.x) * scale, (dropAt.y - target.y) * scale];
check("an image file dropped on an empty part of the slide adds fig:b with its top-left at the drop point", pastedFile(dropped) && Math.abs(dropBox[0] - expected[0]) <= 2 && Math.abs(dropBox[1] - expected[1]) <= 2 && dropBox[2] === 60 && dropBox[3] === 30, `${dropped} ${JSON.stringify(dropBox)} expected near ${expected.map(Math.round)}`);

const warnings = JSON.parse(folio("check", "decks/d", "--json")).warnings.filter((w) => w.state !== "absent" && /FOLIO-FIG-00[25]/.test(w.code));
check("folio check gives no FIG-002 or FIG-005 for pasted figures", warnings.length === 0, JSON.stringify(warnings.map((w) => [w.code, w.location.slide, w.location.slot])));
const traced = folio("trace", "decks/d/s001", "fig:a");
check("folio trace says the figure was pasted by the user, with its sha256", /pasted by user in the editor/.test(traced) && /sha256: [0-9a-f]{64}: the image pasted/.test(traced), traced.trim().split("\n").join(" | "));

const refused = await fetch(`${server.base}/${server.token("d")}/figures`, { method: "POST", headers: { "content-type": "image/png", "x-file-name": "fake.png" }, body: "%PDF-1.7 not an image" });
check("the server refuses bytes that are not an image, whatever their name and type", refused.status === 415, String(refused.status));

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
