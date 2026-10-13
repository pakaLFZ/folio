// The Download menu serves one PowerPoint slide per deck slide without workspace writes.
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { dirname } from "node:path";
import { serve } from "./lib/server.mjs";

const requireServer = createRequire(new URL("../packages/server/package.json", import.meta.url));
const { unzipSync, strFromU8 } = requireServer("fflate");
const server = await serve({ decks: ["example-b"] });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const folder = dirname(server.deckDir("example-b"));
const before = JSON.stringify(readdirSync(folder).sort());
const checks = [];
const check = (name, ok, detail = "") => { checks.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail}`); };
try {
  await page.goto(`${server.base}/${server.token("example-b")}/`, { waitUntil: "load" });
  const trigger = page.getByRole("button", { name: "Download", exact: true });
  await trigger.click();
  check("the menu offers both formats", await page.getByRole("menuitem", { name: "PDF", exact: true }).count() === 1 && await page.getByRole("menuitem", { name: "PowerPoint (.pptx)" }).count() === 1);
  await page.keyboard.press("Escape");
  check("Escape closes the menu", await page.getByRole("menuitem", { name: "PDF", exact: true }).count() === 0);
  await trigger.click();
  await page.locator("main").click({ position: { x: 15, y: 15 } });
  check("clicking away closes the menu", await page.getByRole("menuitem", { name: "PDF", exact: true }).count() === 0);
  await trigger.click();
  const downloadPromise = page.waitForEvent("download", { timeout: 180_000 });
  await page.getByRole("menuitem", { name: "PowerPoint (.pptx)" }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const files = unzipSync(readFileSync(path));
  const slideFiles = Object.keys(files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p));
  const manifest = await (await page.request.get(`${server.base}/${server.token("example-b")}/manifest`)).json();
  check("PowerPoint attachment has the deck name", download.suggestedFilename() === "example-b.pptx", download.suggestedFilename());
  check("one slide part per deck slide", slideFiles.length === manifest.slides.length, `${slideFiles.length} / ${manifest.slides.length}`);
  check("the package links slides, layouts and content types", !!files["ppt/presentation.xml"] && !!files["ppt/slideMasters/slideMaster1.xml"] && slideFiles.every((p) => !!files[p.replace("slides/", "slides/_rels/") + ".rels"]) && strFromU8(files["[Content_Types].xml"]).includes("presentationml.slide+xml"));
  check("nothing was written to the workspace decks folder", JSON.stringify(readdirSync(folder).sort()) === before);
} finally {
  await browser.close();
  await server.stop();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} passed`);
process.exit(checks.every(Boolean) ? 0 : 1);
