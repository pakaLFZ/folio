// Browser check for editing tables in the editor (spec/slides/tables.md, "Editing cells" and "Column widths"), on
// a fixture pack "table-pack" (nus-icl's fonts and default table style, one layout with a table) and a deck
// "tedit" written here: typing into a body cell and a header cell saves one replace op of that cell each, Tab
// moves to the next cell, Escape reverts a cell, a table read from a .table.json file has no editable cell,
// dragging a column border moves it live while the table's width stays put, the release writes widths once
// (one fraction per column, summing to 1), and Ctrl+Z takes them away again. Serves its own workspace.
import { chromium } from "playwright";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sleep, start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: [] });
const packDir = join(root, "templates/table-pack");
cpSync(join(root, "templates/nus-icl"), packDir, { recursive: true });
rmSync(join(packDir, "hooks"), { recursive: true, force: true });
const nus = JSON.parse(readFileSync(join(packDir, "pack.json"), "utf8"));
delete nus.pageNumbers;
const layouts = {
  "table-only": {
    background: "plain",
    description: "A title and a table.",
    slots: {
      title: { role: "title", box: [25, 20, 900, 30], lines: 1 },
      "table:a": { role: "table", box: [25, 100, 600, 300], tableStyle: "default" },
    },
  },
};
writeFileSync(join(packDir, "pack.json"), JSON.stringify({ ...nus, name: "table-pack", usage: null, layouts }, null, 2));

const deckDir = join(root, "decks/tedit");
mkdirSync(join(deckDir, "slides"), { recursive: true });
const columns = ["Site", "Guest", "Energy"];
const rows = [["A1", "CO_{2}", "-0.31"], ["B2", "N_{2}", "-0.12"]];
const slide = (props) => ({ root: "s", elements: { s: { type: "table-only", props, children: [] } } });
writeFileSync(join(deckDir, "deck.json"), JSON.stringify({ id: "7ab1ed177ab1ed17", title: "Table edit", template: `table-pack@${nus.version}`, order: ["s001", "s002"] }, null, 2));
writeFileSync(join(deckDir, "slides/s001.json"), JSON.stringify(slide({ title: "Inline", "table:a": { columns, rows } }), null, 2));
writeFileSync(join(deckDir, "sites.table.json"), JSON.stringify({ columns, rows }));
writeFileSync(join(deckDir, "slides/s002.json"), JSON.stringify(slide({ title: "From a file", "table:a": { src: "sites.table.json" } }), null, 2));

const server = await start(root);
const token = server.token("tedit");
const table = () => JSON.parse(readFileSync(join(deckDir, "slides/s001.json"), "utf8")).elements.s.props["table:a"];
const logged = () => {
  const dir = join(deckDir, ".folio/log");
  return existsSync(dir) ? readdirSync(dir).map((f) => readFileSync(join(dir, f), "utf8")).join("\n") : "";
};
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
const cell = (row, col) => page.locator(`main [data-slot="table:a"] [data-cell="${row},${col}"]`);

await page.goto(`${server.base}/${token}/?slide=s001`, { waitUntil: "load" });
await cell(0, 1).waitFor();
await cell(0, 1).click();
await page.keyboard.press("ControlOrMeta+a");
await page.keyboard.type("CH_{4}");
await page.keyboard.press("Tab");
const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-cell"));
const selected = await page.evaluate(() => String(getSelection()));
const savedBody = await until(() => table().rows[0][1] === "CH_{4}" && table());
check("a typed body cell is saved on Tab, the other cells untouched", !!savedBody && JSON.stringify(savedBody.rows[1]) === JSON.stringify(rows[1]) && savedBody.rows[0][2] === "-0.31", JSON.stringify(table().rows));
check("Tab moves to the next cell with its text selected", focused === "0,2" && selected === "-0.31", `focus ${focused}, selection ${JSON.stringify(selected)}`);
check("the save is one replace op of the cell", logged().includes('"op":"replace","path":"/elements/s/props/table:a/rows/0/1"'), logged().split("\n").filter((l) => l.includes("table:a")).slice(-1)[0]?.slice(0, 200) ?? "no log line");
await page.keyboard.type("typed then reverted");
await page.keyboard.press("Escape");
await sleep(400);
check("Escape reverts the cell and writes nothing", table().rows[0][2] === "-0.31" && (await cell(0, 2).innerText()) === "-0.31", `file ${JSON.stringify(table().rows[0][2])}, shown ${JSON.stringify(await cell(0, 2).innerText())}`);

await cell(-1, 0).click();
await page.keyboard.press("ControlOrMeta+a");
await page.keyboard.type("Adsorption site");
await page.keyboard.press("ControlOrMeta+s");
const header = await until(() => table().columns[0] === "Adsorption site");
check("a header cell is typed into and saved with Ctrl+S", !!header && table().columns[1] === "Guest", JSON.stringify(table().columns));

const geometry = () => page.evaluate(() => {
  const t = document.querySelector('main [data-slot="table:a"] table');
  return { table: t.getBoundingClientRect().width, first: t.querySelector("tr").children[0].getBoundingClientRect().width };
});
await cell(1, 0).click();
await page.keyboard.press("Escape");
const handle = page.locator('[data-column-borders="table:a"] [data-shape-handle="column-0"]');
const handleShown = await handle.waitFor({ timeout: 5000 }).then(() => true, () => false);
const cursor = handleShown ? await handle.evaluate((el) => getComputedStyle(el).cursor) : null;
check("a selected table's inner column border is an ew-resize handle", handleShown && cursor === "ew-resize", `shown ${handleShown}, cursor ${cursor}`);
const before = await geometry();
const box = await handle.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2 + i * 10, box.y + box.height / 2);
await sleep(100);
const during = await geometry();
const unwritten = table().widths === undefined;
check("the border follows the pointer during the drag, nothing written yet", during.first > before.first + 60 && unwritten, `first column ${before.first.toFixed(1)} -> ${during.first.toFixed(1)} px, written ${!unwritten}`);
await page.mouse.up();
const widths = await until(() => table().widths);
const sum = widths ? widths.reduce((a, b) => a + b, 0) : 0;
const after = await geometry();
check("the release writes widths once: one fraction per column, summing to 1", !!widths && widths.length === 3 && Math.abs(sum - 1) < 0.001, JSON.stringify(widths));
check("the table keeps its width; the first column keeps the dragged width", Math.abs(after.table - before.table) < 1 && Math.abs(after.first - during.first) < 2, `table ${before.table.toFixed(1)} -> ${after.table.toFixed(1)} px, first ${after.first.toFixed(1)} px`);
const fixedLayout = await page.evaluate(() => getComputedStyle(document.querySelector('main [data-slot="table:a"] table')).tableLayout);
check("a table with widths is laid out fixed", fixedLayout === "fixed", fixedLayout);

await page.locator("main").click({ position: { x: 5, y: 5 } });
await page.keyboard.press("ControlOrMeta+z");
const undone = await until(() => table().widths === undefined);
check("Ctrl+Z takes the widths away again", !!undone, JSON.stringify(table().widths));

await page.goto(`${server.base}/${token}/?slide=s002`, { waitUntil: "load" });
await page.locator('main [data-slot="table:a"] table').waitFor();
const editableInFile = await page.locator('main [data-slot="table:a"] [contenteditable="true"]').count();
check("a table read from a .table.json file has no editable cell", editableInFile === 0, `${editableInFile} editable cells`);

await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
