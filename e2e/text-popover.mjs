// Browser check for the redesigned Shape/Text tool popover (spec/slides/drawing.md,
// "Shapes in the editor" and "Text boxes in the editor"): the options open in a
// compact floating panel beside the selection or the tool, never moving or
// resizing the slide; the panel never covers the selected element; its X, Escape
// and a click outside all close it; and its chevron collapses it to its header
// row. On its own workspace with one canvas slide on the built-in plain pack and
// one text box added with `folio text add`, the Text tool's panel is exercised;
// the same ToolPopover frame carries the Shape tool's.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { still } from "./lib/page.mjs";
import { bin, start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: [] });
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
folio("init-deck", "decks/pitch", "--title", "Pitch");
folio("new", "decks/pitch", "--template", "canvas");
folio("text", "add", "decks/pitch/s001", "--box", "100,100,300,60", "--text", "Agent note", "--fill", "light");

const server = await start(root);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${server.token("pitch")}/?slide=s001&mode=edit`, { waitUntil: "load" });
await still(page);

const popover = page.locator('[role="dialog"][aria-label="Text box options"]');
const textTool = page.getByRole("radio", { name: "Text box", exact: true });

/** Whether two boxes intersect at all. */
const hit = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const slideBox = () => page.locator("main .folio-slide").boundingBox();

// The slide must keep its size while the panel opens (no reflow).
const before = await slideBox();
await textTool.click();
await until(() => popover.getAttribute("data-side"));
const afterOpen = await slideBox();
check("the Text tool opens its floating panel, headed Next text box", (await popover.innerText()).startsWith("Next text box"), await popover.innerText().catch(() => "none"));
check("the panel does not resize the slide", before.width === afterOpen.width && before.height === afterOpen.height, JSON.stringify({ before, afterOpen }));

// It floats over the scene: a fixed box inside the viewport, beside the tool.
const panelBox = await popover.boundingBox();
check("the panel floats within the viewport", !!panelBox && panelBox.x >= 0 && panelBox.y >= 0 && panelBox.x + panelBox.width <= 1440 && panelBox.y + panelBox.height <= 900, JSON.stringify(panelBox));

await page.getByRole("button", { name: "Close Text box options" }).click();
check("the close button closes the panel", (await popover.count()) === 0, `${await popover.count()} panels`);

await textTool.click();
await page.keyboard.press("Escape");
check("Escape closes the panel", (await popover.count()) === 0, `${await popover.count()} panels`);

await textTool.click();
await page.mouse.click(8, 8);
check("a click outside the panel and its button closes it", (await popover.count()) === 0, `${await popover.count()} panels`);

// Select the added text box (the text tool is off after the outside click): the
// panel moves beside the box and never covers it. The box's own slot takes the
// click (a click inside focuses the text and selects the box); the edge band is
// a stroke-only hit area, so clicking its centre would land on the text instead.
await page.locator('main .folio-slide [data-slot="text:a"]').click();
const selected = await until(() => popover.getAttribute("data-text-options"));
check("selecting the text box shows its own panel", selected === "text:a", String(selected));
const [slotBox, besideBox] = [await page.locator('main .folio-slide [data-slot="text:a"]').boundingBox(), await popover.boundingBox()];
check("the panel does not cover the selected box", !!slotBox && !!besideBox && !hit(besideBox, slotBox), JSON.stringify({ slotBox, besideBox }));

// The chevron collapses the panel to its header row and back.
await page.getByRole("button", { name: "Collapse Text box options" }).click();
check("the chevron collapses the panel to its header", (await popover.count()) === 1 && (await popover.getByLabel("Font size in pt").count()) === 0, "collapsed body hidden");
await page.getByRole("button", { name: "Expand Text box options" }).click();
check("the chevron expands the panel again", (await popover.getByLabel("Font size in pt").count()) === 1, "expanded body shown");

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
