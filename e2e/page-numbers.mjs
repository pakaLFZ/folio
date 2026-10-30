// Page numbers (spec/slides/page-numbers.md): a deck shows its pack's page numbers on every shown slide
// (off by default), `folio deck page-numbers <deck> on` turns them on, `--position` moves them, a skipped
// layout (the cover/title) shows none, and the number is the slide's position in deck order, so it follows a
// slide move. On its own copy of decks/example (nus-icl@2: s001 title, s002 note-figure):
// off -> no number; on -> s002 shows "2" (the skipped title still counts), s001 none; --position bottom-left
// moves the number; moving s002 before s001 renumbers it "1". Verified in the page, not just deck.json.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bin, start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example"] });
const server = await start(root);
const token = server.token("example");
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
const deckJson = () => JSON.parse(readFileSync(join(server.deckDir("example"), "deck.json"), "utf8"));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));

/** The number drawn on a slide, or null: its text and its right/left inline position. */
const numberAt = async (slide) => page.evaluate((id) => {
  const el = document.querySelector(`main [data-slide="${id}"] [data-folio-page-number]`);
  return el ? { text: el.textContent, right: el.style.right || null, left: el.style.left || null } : null;
}, slide);
const open = async (slide) => {
  await page.goto(`${server.base}/${token}/?slide=${slide}`, { waitUntil: "load" });
  await until(() => page.evaluate((id) => !!document.querySelector(`main [data-slide="${id}"]`), slide));
};

await open("s002");
check("off by default: no number on a content slide", (await numberAt("s002")) === null, JSON.stringify(await numberAt("s002")));

folio("deck", "page-numbers", "decks/example", "on");
check("folio deck page-numbers on writes deck.json", deckJson().pageNumbers === true, JSON.stringify(deckJson().pageNumbers));

await open("s002");
const on = await numberAt("s002");
check("on: s002 shows its deck-order number 2", on?.text === "2", `text=${on?.text}`);
check("on: bottom-right inset is on the right", on?.right === "24pt", `right=${on?.right}`);

await open("s001");
check("on: the skipped title slide shows no number", (await numberAt("s001")) === null, JSON.stringify(await numberAt("s001")));

folio("deck", "page-numbers", "decks/example", "on", "--position", "bottom-left");
check("--position bottom-left writes the override", JSON.stringify(deckJson().pageNumbers) === JSON.stringify({ position: "bottom-left" }), JSON.stringify(deckJson().pageNumbers));
await open("s002");
const moved = await numberAt("s002");
check("--position bottom-left moves the number left", moved?.left === "24pt" && !moved?.right, `left=${moved?.left} right=${moved?.right}`);

folio("deck", "page-numbers", "decks/example", "on");
folio("slide", "move", "decks/example", "s002", "--before", "s001");
await open("s002");
const renumbered = await numberAt("s002");
check("the number follows a slide move: s002 is now 1", renumbered?.text === "1", `text=${renumbered?.text}`);

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
