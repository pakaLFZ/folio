// Presenter mode checks (spec/live/present.md): the /<deck8>/present route
// renders one slide full-screen, arrow keys advance and retreat, the notes
// toggle reads the slide's note-role slot, and the timer runs.
import { chromium } from "playwright";
import { serve } from "./lib/server.mjs";
import { settle, shows } from "./lib/page.mjs";

const server = await serve({ decks: ["example-b"] });
const present = `${server.base}/${server.token("example-b")}/present`;
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(present, { waitUntil: "load" });
await page.waitForSelector("main .folio-slide", { timeout: 15000 });
await settle(page);

check("the first slide renders full-screen", await shows(page, "SECOND DECK"), "title SECOND DECK on screen");

await page.keyboard.press("ArrowRight");
await settle(page);
check("ArrowRight advances to the next slide", await shows(page, "FROM PYTHON"), "title FROM PYTHON on screen");

await page.keyboard.press("ArrowLeft");
await settle(page);
check("ArrowLeft retreats to the first slide", await shows(page, "SECOND DECK"), "title SECOND DECK on screen");

const notes = page.locator('[data-testid="present-notes"]');
await page.keyboard.press("n");
await page.waitForFunction(() => document.querySelector('[data-testid="present-notes"]')?.getAttribute("aria-hidden") === "false", null, { timeout: 5000 });
check("the n key opens the notes with the slide's note text", (await notes.innerText()).includes("A second deck, for the multi-deck stream check."), "note text present");

await page.keyboard.press("n");
await settle(page);
check("the n key closes the notes", (await notes.getAttribute("aria-hidden")) === "true", "notes hidden");

await page.getByRole("button", { name: "Start timer" }).click();
await page.waitForTimeout(1300);
const running = await page.locator('[data-testid="present-timer"]').innerText();
check("the timer runs", running !== "0:00", `timer reads ${running}`);

await page.getByRole("button", { name: "Reset timer" }).click();
const reset = await page.locator('[data-testid="present-timer"]').innerText();
check("the timer resets to 0:00", reset === "0:00", `timer reads ${reset}`);

await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
