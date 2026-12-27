// Browser check for copying between folio and other programs (spec/live/clipboard.md) and for references by DOI
// (spec/slides/references.md), on its own workspace: words, a table and a picture that another program copied become a
// text box, a table and a figure that keeps where it came from; what folio copies reads as plain HTML and a PNG, and
// gives that origin back; folio's own paste stays whole; a DOI becomes a linked reference on the slide and inside a
// text, also when the text is left before the answer; Escape in a text with a formula changes nothing. The DOI lookup
// is answered here, so the check needs no network.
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
folio("init-deck", "decks/d", "--template", "nus-icl@2", "--title", "D");
folio("new", "decks/d", "--template", "blank");
const FORMULA = "The barrier is $E_\\mathrm{a}$ = 0.31 eV";
writeFileSync(join(root, "p.json"), JSON.stringify({ title: FORMULA }));
folio("new", "decks/d", "--template", "plot-note", "--props", join(root, "p.json"));
const deck = join(root, "decks/d");
const props = (slide) => JSON.parse(readFileSync(join(deck, `slides/${slide}.json`), "utf8")).elements.s.props;

const server = await start(root);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.base });
const page = await context.newPage();
page.on("pageerror", (e) => check("no page errors", false, e.message));
const mod = process.platform === "darwin" ? "Meta" : "Control";
const press = (key) => page.keyboard.press(`${mod}+${key}`);

const paper = (n) => ({ doi: `10.1000/${n}`, text: `Author ${n} (2020)`, markup: `[Author ${n} (2020)](https://doi.org/10.1000/${n})` });
let lookupMs = 0;
await page.route("**/api/reference?*", async (route) => {
  const n = new URL(route.request().url()).searchParams.get("paper").split("/").pop();
  await new Promise((r) => setTimeout(r, lookupMs));
  await route.fulfill({ json: paper(n) });
});

const note = (more) => JSON.stringify({ clip: 1, from: "elsewhere", w: 400, h: 200, ...more }).replaceAll('"', "&quot;");
const put = (html, text = "plain") => page.evaluate(([html, text]) => navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]), [html, text]);
const held = () => page.evaluate(async () => {
  const [item] = await navigator.clipboard.read();
  return { types: item.types, html: item.types.includes("text/html") ? await (await item.getType("text/html")).text() : "", text: item.types.includes("text/plain") ? await (await item.getType("text/plain")).text() : "" };
});
const open = async (slide) => {
  await page.goto(`${server.base}/${server.token("d")}/?mode=edit&slide=${slide}`, { waitUntil: "load" });
  await still(page, `main [data-slide="${slide}"]`);
};
const onSlide = async (slide, x, y) => {
  const box = await page.locator(`main [data-slide="${slide}"]`).boundingBox();
  await page.mouse.click(box.x + (x / 960) * box.width, box.y + (y / 540) * box.height);
};

await open("s001");
await onSlide("s001", 940, 20);
await put(`<div data-clip="${note({ kind: "text" })}"><h2>Point</h2><p>H<sub>2</sub>O costs $5, <span data-math="">$x^2$</span>, <a href="https://example.org/a">here</a></p><ul><li>one<ul><li>two</li></ul></li></ul></div>`);
await press("v");
const words = await until(() => props("s001")["text:a"]);
check("copied words become a text box with their styles, formula, link and list", words === "**Point**\nH_{2}O costs \\$5, $x^2$, [here](https://example.org/a)\n- one\n  - two", JSON.stringify(words));

await onSlide("s001", 940, 20);
await put("<table><tr><th>Site</th><th>E</th></tr><tr><td>A</td><td><b>0.3</b></td></tr></table>");
await press("v");
const table = await until(() => props("s001")["table:a"]);
check("a table from any program becomes a table", JSON.stringify(table) === JSON.stringify({ columns: ["Site", "E"], rows: [["A", "**0.3**"]] }), JSON.stringify(table));

await onSlide("s001", 940, 20);
const png = await page.evaluate(() => Object.assign(document.createElement("canvas"), { width: 40, height: 20 }).toDataURL());
const origin = { title: "Hop", place: "1a2b3c4d/main/hop", source: { script: "hop.py", sha256: "ab", inputs: [{ file: "hop.csv", sha256: "cd" }] }, chart: { kind: "line" } };
await put(`<div data-clip="${note({ kind: "picture", ...origin })}"><img src="${png}"></div>`);
await press("v");
const figure = await until(() => props("s001")["fig:a"]);
const trace = figure && existsSync(join(deck, `${figure}.trace.json`)) ? JSON.parse(readFileSync(join(deck, `${figure}.trace.json`), "utf8")) : {};
check("a copied picture becomes a figure at its size that keeps where it came from", trace.origin?.chart?.kind === "line" && trace.origin.from === "elsewhere" && props("s001").overrides.slots["fig:a"].box[2] === 300, JSON.stringify(trace.origin));
const told = folio("trace", "decks/d/s001", "fig:a");
check("folio trace names that program, the place there, its script and its data", /copied from: elsewhere "Hop", 1a2b3c4d\/main\/hop$/m.test(told) && /hop\.py sha256 ab/.test(told) && /hop\.csv sha256 cd/.test(told), told.split("\n").slice(0, 5).join(" | "));

await settle(page);
await press("c");
const picture = await until(async () => ((await held()).types.includes("image/png") ? held() : null));
check("a copied figure is a PNG and an image any program reads, with its origin given back", picture?.html.includes("<img") && /hop\.csv/.test(picture.html) && /&quot;kind&quot;:&quot;line&quot;|"kind":"line"/.test(picture.html), picture?.types.join(", "));
await press("v");
const twin = await until(() => props("s001")["fig:b"] ?? (Object.keys(props("s001")).filter((k) => k.startsWith("fig:")).length > 1 ? "?" : null), 1500);
check("folio's own paste of that figure replaces the selected one and saves no second file", !twin && props("s001")["fig:a"] === figure, `${twin} ${props("s001")["fig:a"]}`);

await onSlide("s001", 940, 20);
await press("c");
const slide = await until(async () => ((await held()).types.includes("image/png") ? held() : null), 15000);
check("a copied slide is a picture for other programs and its JSON as text", slide?.html.includes('width="1280"') && slide.text.includes('"folio": "slides"'), slide?.text.slice(0, 40));

await onSlide("s001", 940, 20);
await page.evaluate(() => navigator.clipboard.writeText("10.1000/one"));
await press("v");
const first = await until(() => props("s001")["text:b"]);
check("a DOI pasted on a slide starts a reference line", first === paper("one").markup, first);
await onSlide("s001", 940, 20);
await page.evaluate(() => navigator.clipboard.writeText("https://doi.org/10.1000/two"));
await press("v");
const joined = await until(() => props("s001")["text:b"] !== first && props("s001")["text:b"]);
check("the next one joins it", joined === `${paper("one").markup}; ${paper("two").markup}`, joined);

await open("s002");
const title = page.locator('main [data-slide="s002"] [data-slot="title"] .folio-text');
await title.click();
await page.keyboard.press("Escape");
await settle(page);
await page.waitForTimeout(300);
check("Escape in a text with a formula changes nothing", props("s002").title === FORMULA, props("s002").title);
await title.click();
await page.keyboard.press("End");
await page.keyboard.type(" ");
await page.evaluate(() => navigator.clipboard.writeText("10.1000/three"));
await press("v");
await title.locator('[data-link-target="https://doi.org/10.1000/three"]').waitFor({ timeout: 5000 });
await page.keyboard.type(".");
await onSlide("s002", 940, 300);
const typed = await until(() => props("s002").title !== FORMULA && props("s002").title);
check("a DOI pasted while typing becomes the reference where the caret was, and typing goes on after it", typed === `${FORMULA} ${paper("three").markup}.`, typed);
lookupMs = 900;
await title.click();
await page.keyboard.press("End");
await page.evaluate(() => navigator.clipboard.writeText("10.1000/four"));
await press("v");
await onSlide("s002", 940, 300);
const late = await until(() => props("s002").title.includes("Author four") && props("s002").title);
check("left before the answer, the saved text takes the reference", late === `${typed}${paper("four").markup}`, late || props("s002").title);

await browser.close();
await server.stop?.();
console.log(`${results.filter(Boolean).length}/${results.length}`);
process.exit(results.every(Boolean) ? 0 : 1);
