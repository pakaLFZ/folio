// Browser check for the redesigned Shape/Text tool popover (spec/slides/drawing.md,
// "Shapes in the editor" and "Text boxes in the editor"): the options open in a
// drawer docked at the foot of the window, below the slide (never over it); its
// close button, Escape and a click outside all close it. On its own workspace with
// one canvas slide on the built-in plain pack, the Text tool's drawer is exercised;
// the same ToolPopover frame carries the Shape tool's.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { still } from "./lib/page.mjs";
import { bin, start, workspace } from "./lib/server.mjs";

const root = workspace({ decks: [] });
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
folio("init-deck", "decks/pitch", "--title", "Pitch");
folio("new", "decks/pitch", "--template", "canvas");

const server = await start(root);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${server.token("pitch")}/?slide=s001&mode=edit`, { waitUntil: "load" });
await still(page);

const popover = page.locator('[role="dialog"][aria-label="Text box options"]');
const textTool = page.getByRole("radio", { name: "Text box", exact: true });

/** Whether the drawer sits entirely below the slide, never over it. */
async function belowSlide() {
  const [pop, sheet] = [await popover.boundingBox(), await page.locator("main .folio-slide").boundingBox()];
  return pop && sheet && pop.y + 1 >= sheet.y + sheet.height;
}

await textTool.click();
check("the Text tool opens its drawer, headed Next text box", (await popover.count()) === 1 && (await popover.innerText()).startsWith("Next text box"), await popover.innerText().catch(() => "none"));
check("the drawer sits below the slide, never over it", await belowSlide(), "drawer vs slide boxes");
await page.getByRole("button", { name: "Close Text box options" }).click();
check("the close button closes the drawer", (await popover.count()) === 0, `${await popover.count()} drawers`);

await textTool.click();
await page.keyboard.press("Escape");
check("Escape closes the drawer", (await popover.count()) === 0, `${await popover.count()} drawers`);

await textTool.click();
await page.mouse.click(8, 8);
check("a click outside the drawer and its button closes it", (await popover.count()) === 0, `${await popover.count()} drawers`);

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
