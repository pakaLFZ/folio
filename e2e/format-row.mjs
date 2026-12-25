// Browser check for the character formatting row and the texts it changes: it is there with only a caret in a text and
// then changes all of it, with characters selected only those; the first press into a list or a text with a formula
// selects as any later one; a formula survives Escape, formatting beside it and a list made of it; a line just begun is
// counted. Serves its own copy of decks/example-b.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example-b"] });
const file = join(root, "decks/example-b/slides/s003.json");
const read = () => JSON.parse(readFileSync(file, "utf8"));
const saved = (slot) => { const s = read(); return s.elements[s.root].props[slot]; };
const write = (props) => { const s = read(); Object.assign(s.elements[s.root].props, props); writeFileSync(file, `${JSON.stringify(s, null, 2)}\n`); };
write({ title: "The near sites carry it", note: "- energy $E_a$ of each hop\n- second $$x^2$$ point" });
const server = await start(root);
const results = [];
const check = (name, ok, detail = "") => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(detail)}`));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => check("no page error", false, e.message));
await page.goto(`${server.base}/${server.token("example-b")}/?slide=s003`);
const text = (slot) => page.locator(`main [data-current="true"] [data-slot="${slot}"] .folio-text`);
const row = page.locator("[data-format-options]");
await text("title").waitFor();
await page.waitForTimeout(600);

/** The place of some characters of a text on the screen. */
const placeOf = (slot, words) => text(slot).evaluate((el, w) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const i = n.data.indexOf(w);
    if (i < 0) continue;
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + w.length);
    const b = r.getBoundingClientRect();
    return { left: b.left, right: b.right, y: b.top + b.height / 2 };
  }
}, words);
const drag = async (slot, words) => {
  const at = await placeOf(slot, words);
  await page.mouse.move(at.left + 1, at.y);
  await page.mouse.down();
  await page.mouse.move(at.right, at.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
};
const press = (name) => row.getByRole("button", { name, exact: true }).click();
const save = async () => (await page.keyboard.press("Control+s"), await page.waitForTimeout(500));
const set = async (note) => (write({ note }), await page.waitForTimeout(500));
const becomes = async (name, slot, want) => check(name, await until(() => saved(slot) === want, 4000), saved(slot));

await drag("note", "each");
check("the first drag in a list with formulas selects its words, and the row opens", (await page.evaluate(() => getSelection().toString())) === "each" && (await row.count()) === 1, await page.evaluate(() => getSelection().toString()));
await press("Italic");
await save();
await becomes("only the words selected change, after a formula too", "note", "- energy $E_a$ of [[italic|each]] hop\n- second $$x^2$$ point");

await set("costs \\$5, energy $E_a$ of each hop");
const each = await placeOf("note", "each");
await page.mouse.dblclick((each.left + each.right) / 2, each.y);
await page.waitForTimeout(150);
check("a double click on a word after a formula selects that word", (await page.evaluate(() => getSelection().toString().trim())) === "each", await page.evaluate(() => getSelection().toString()));
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
const hop = await placeOf("note", "hop");
await page.mouse.click(hop.left, hop.y);
await page.waitForTimeout(150);
await page.keyboard.type("long ");
await save();
await becomes("a click there puts the caret where it was made", "note", "costs \\$5, energy $E_a$ of each long hop");

const near = await placeOf("title", "near");
await page.mouse.click(near.right, near.y);
await page.waitForTimeout(200);
check("the row is there with only a caret in the text", (await row.count()) === 1);
await press("Underline");
await page.keyboard.type("by");
await save();
await becomes("and changes the whole text, the caret staying where it was", "title", "[[underline|The nearby sites carry it]]");
check("the row goes when the text is left", (await row.count()) === 0);

await page.mouse.click(near.right, near.y);
await page.waitForTimeout(150);
const sheet = await page.locator('main [data-current="true"]').boundingBox();
await page.mouse.click(sheet.x + sheet.width / 2, Math.min(sheet.y + sheet.height + 6, 890));
await page.waitForTimeout(200);
check("a click on blank space under the page leaves the text and enters no other", (await row.count()) === 0 && (await page.evaluate(() => !document.activeElement.isContentEditable)), await page.evaluate(() => document.activeElement.closest("[data-slot]")?.dataset.slot ?? "none"));

for (const note of ["energy $E_a$ of each hop", "- costs \\$5 and $E_a$\n- then $$x^2$$"]) {
  await set(note);
  await text("note").click({ position: { x: 5, y: 8 } });
  await page.waitForTimeout(150);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check("Escape changes nothing in a text with a formula", saved("note") === note, saved("note"));
}
await set("energy $E_a$ here");
await text("note").click({ position: { x: 5, y: 8 } });
await page.waitForTimeout(150);
await press("Bullets");
await save();
await becomes("a list made of a text keeps its formula", "note", "- energy $E_a$ here");
await set("alpha");
await text("note").click();
await page.keyboard.press("Control+End");
await page.keyboard.press("Enter");
await page.keyboard.type("bravo charlie");
for (let i = 0; i < 7; i++) await page.keyboard.press("Shift+ArrowLeft");
await page.keyboard.press("Control+i");
await save();
await becomes("a word on a line just begun, and only it", "note", "alpha\nbravo [[italic|charlie]]");
await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
