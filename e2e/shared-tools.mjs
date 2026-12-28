// The tools as canvae, folio and narro share them (spec/comments/shared-tools.md): the order and groups of folio's tools, the bar
// that stays beside the pointer through a region's drag and rests there, one bar for all marks, colour and thickness,
// typing without a drag with a drawing tool, Space that puts a tool down, and a mark sent without words.
import { chromium } from "playwright";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { settle, still } from "./lib/page.mjs";
import { serve, until } from "./lib/server.mjs";

const server = await serve({ decks: ["example-b"] });
const deck = server.deckDir("example-b");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const failures = [];
const check = (ok, name) => (console.log(`${ok ? "PASS" : "FAIL"} ${name}`), ok || failures.push(name));
const radio = (name) => page.getByRole("radio", { name });
const bar = page.locator('[role="dialog"][aria-label="New comment"]');
const words = bar.locator("textarea");
const options = page.locator("adnotae-options");
const near = (a, b, by = 1.5) => Math.abs(a - b) <= by;
const saved = () => {
  const folder = join(deck, "comments");
  if (!existsSync(folder)) return [];
  const all = [];
  for (const file of readdirSync(folder)) if (file.endsWith(".json")) all.push(JSON.parse(readFileSync(join(folder, file), "utf8")));
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

try {
  await page.goto(`${server.base}/${server.token("example-b")}/?slide=s001`, { waitUntil: "load" });
  await still(page);
  const slide = await page.locator('main [data-current="true"] .folio-slide').boundingBox();
  const at = (x, y) => [slide.x + slide.width * x, slide.y + slide.height * y];
  const drag = async (from, to, steps = 10) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps });
    await page.mouse.up();
  };

  const names = await page.locator('[data-chrome="sketch-toolbar"] [role="radio"]').evaluateAll((all) => all.map((each) => each.getAttribute("aria-label").split(/[ :]/)[0]));
  check(names.join(" ") === "Edit Region Pen Rectangle Arrow Eraser Shape Text", `the cursor, the marks of a comment together, then what makes content: ${names.join(" ")}`);

  await radio(/^Region/).click();
  await page.mouse.move(...at(0.2, 0.3));
  await page.mouse.down();
  let apart = 0;
  for (const [x, y] of [[0.25, 0.35], [0.4, 0.5], [0.3, 0.4], [0.5, 0.6]]) {
    const [px, py] = at(x, y);
    await page.mouse.move(px, py);
    const box = await bar.boundingBox();
    apart = Math.max(apart, Math.abs(box.x - px - 16), Math.abs(box.y - py - 14));
  }
  check(apart < 1, `the bar keeps its place beside the pointer during the drag (off by ${apart.toFixed(2)} px)`);
  await page.mouse.up();
  await settle(page);
  const [ex, ey] = at(0.5, 0.6);
  const rest = await bar.boundingBox();
  check(near(rest.x, ex + 16) && near(rest.y, ey + 14), `and rests there: ${JSON.stringify(rest)} for ${ex}, ${ey}`);
  check((await words.evaluate((el) => el === document.activeElement)) && (await options.isHidden()), "the caret is in it, and Region has no second row");
  await page.keyboard.press("Space");
  check((await radio(/^Edit text/).getAttribute("aria-checked")) === "true" && (await bar.count()) === 0 && saved().length === 0, "Space in the empty bar puts the tool down and saves nothing");

  await radio(/^Pen/).click();
  check(await options.isVisible(), "the pen has its options");
  await page.mouse.move(...at(0.3, 0.3));
  await page.keyboard.type("Shorter here");
  check((await words.inputValue()) === "Shorter here", "the first letter opens the bar at the pointer and goes into it");
  check((await radio(/^Pen/).getAttribute("aria-checked")) === "true", "letters choose no other tool meanwhile");
  await page.keyboard.press("Enter");
  const typed = await until(() => saved()[0]);
  check(typed.thread[0].text === "Shorter here" && Array.isArray(typed.point), `the pointer's place is kept: ${JSON.stringify(typed.point)}`);

  await page.locator('adnotae-options [data-option="colour"]').nth(2).click();
  await drag(at(0.1, 0.2), at(0.3, 0.22));
  const first = await bar.boundingBox();
  const [px, py] = at(0.3, 0.22);
  check(near(first.x, px + 16) && near(first.y, py + 14), `the bar rests beside the pointer that drew the mark: ${JSON.stringify(first)} for ${px}, ${py}`);
  await drag(at(0.1, 0.8), at(0.3, 0.82));
  await radio(/^Rectangle/).click();
  await drag(at(0.6, 0.75), at(0.8, 0.9));
  const then = await bar.boundingBox();
  check((await bar.count()) === 1 && near(first.x, then.x) && near(first.y, then.y), "one bar for all marks, where it was");
  await page.locator('adnotae-options [data-option="width"]').nth(2).click();
  await page.locator("adnotae-options .an-send").click();
  const drawn = await until(() => saved()[1]);
  check(drawn.marks.length === 3 && drawn.thread[0].text === "", "three marks go as one comment without words");
  check(drawn.marks.every((mark) => mark.colour === "#30a46c") && drawn.marks[2].width === 7 && drawn.marks[0].width === 4, `with their colour and thickness: ${JSON.stringify(drawn.marks.map((mark) => [mark.colour, mark.width]))}`);
  check((await radio(/^Rectangle/).getAttribute("aria-checked")) === "true" && (await bar.count()) === 0, "the tool stays, the bar is gone");
  await page.keyboard.press("Space");
  check((await radio(/^Edit text/).getAttribute("aria-checked")) === "true", "Space with no bar puts the tool down");

  if ((await page.getByLabel("Toggle panel").getAttribute("aria-expanded")) === "false") await page.getByLabel("Toggle panel").click();
  await page.getByRole("tab", { name: "Comments" }).click();
  const cards = page.locator("aside li[data-comment]");
  await cards.first().waitFor();
  const lines = await cards.evaluateAll((all) => all.filter((card) => [card, ...card.querySelectorAll("p, button")].some((each) => parseFloat(getComputedStyle(each).borderTopWidth) > 0)).length);
  check((await cards.count()) === 2 && lines === 0, "both conversations are listed, with no line round them");
  check((await page.getByLabel("Marked, without words").count()) === 1, "the one without words shows its mark's icon");
  const marked = cards.filter({ has: page.getByLabel("Marked, without words") });
  const picture = marked.locator("img").first();
  await picture.waitFor({ timeout: 20_000 });
  await until(() => picture.evaluate((img) => img.complete && img.naturalWidth > 0));
  const edges = await picture.evaluate((img) => {
    const right = (el) => el.getBoundingClientRect().right;
    const holder = img.parentElement;
    return { picture: right(img), holder: right(holder), list: right(img.closest("ul").parentElement), corners: getComputedStyle(holder).borderRadius, clipped: getComputedStyle(holder).overflow };
  });
  check(near(edges.picture, edges.holder, 0.6) && near(edges.picture, edges.list, 0.6) && edges.clipped === "hidden" && edges.corners !== "0px", `the picture ends at the bubbles' right edge with four round corners: ${JSON.stringify(edges)}`);
} finally {
  await browser.close();
  await server.stop();
}

process.exit(failures.length ? 1 : 0);
