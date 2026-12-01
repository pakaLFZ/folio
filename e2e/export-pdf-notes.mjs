// Export button notes check (spec/slides/speaker-notes-export.md) against its own copy of decks/example-b:
// the Download menu's fourth choice "PDF with notes" downloads a portrait notes PDF, one page per slide,
// with the note text on the first slide's page, and writes nothing into the workspace's decks folder.
import { chromium } from "playwright";
import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { serve } from "./lib/server.mjs";
import { downloadBytes } from "./lib/page.mjs";

const hasPoppler = () => {
  const probe = spawnSync("pdftotext", ["-v"], { encoding: "utf8" });
  return !probe.error && probe.status === 0 && (probe.stderr || "").includes("Poppler");
};

const server = await serve({ decks: ["example-b"] });
const deck = { dir: server.deckDir("example-b"), token: server.token("example-b") };
const folder = dirname(deck.dir);
const stem = basename(deck.dir);
const before = new Set(readdirSync(folder));
const results = [];
const check = (name, ok, seen = "") => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
try {
  await page.goto(`${server.base}/${deck.token}/`, { waitUntil: "load" });
  const trigger = page.getByRole("button", { name: "Download", exact: true });
  await trigger.click();
  const items = await page.getByRole("menuitem").allTextContents();
  check("the menu offers PDF with notes as its last choice", items.at(-1) === "PDF with notes", items.join(", "));
  const downloaded = page.waitForEvent("download", { timeout: 180_000 });
  await page.getByRole("menuitem", { name: "PDF with notes", exact: true }).click();
  await page.waitForFunction(() => /Downloading|failed/.test(document.querySelector('[role="status"]')?.textContent ?? ""), null, { timeout: 180_000 });
  const status = await page.locator('[role="status"]').textContent();
  check("the toast names the notes file", status.includes(`Downloading ${stem}-notes.pdf`), `"${status}"`);
  const download = await downloaded;
  const bytes = await downloadBytes(download);
  check("the download is named for the notes PDF", download.suggestedFilename() === `${stem}-notes.pdf`, download.suggestedFilename());
  check("the download is a valid, non-trivial PDF", bytes.subarray(0, 5).toString("latin1") === "%PDF-" && bytes.length > 1000, `${bytes.length} bytes, header "${bytes.subarray(0, 5)}"`);
  const pages = [...bytes.toString("latin1").matchAll(/\/Type\s*\/Page\b/g)].length;
  check("one PDF page per slide", pages === 2, `${pages} pages`);
  if (hasPoppler()) {
    const out = join(server.root, "notes-check.pdf");
    writeFileSync(out, bytes);
    const text = execFileSync("pdftotext", [out, "-"], { encoding: "utf8" });
    check("the note text is on the page", text.includes("multi-deck"), text.slice(0, 120).replace(/\s+/g, " "));
  }
  check("nothing is written into the workspace's decks folder", JSON.stringify([...readdirSync(folder)].sort()) === JSON.stringify([...before].sort()), JSON.stringify(readdirSync(folder)));
} finally {
  await browser.close();
  await server.stop();
}
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
