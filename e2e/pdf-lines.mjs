// Check: folio pdf breaks the note into the same lines as the live view. Needs a server on 4390
// serving decks/example and pdftotext on PATH.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const repo = new URL("..", import.meta.url).pathname;
const out = join(repo, "scratch/pdf-lines.pdf");
execFileSync("node", [join(repo, "packages/cli/bin/folio.mjs"), "pdf", "decks/example", "--out", out], { cwd: repo });
const token = (await (await fetch("http://localhost:4390/api/decks")).json()).decks.find((d) => d.dir.endsWith("/decks/example")).token;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
await page.goto(`http://localhost:4390/${token}/?slide=s002&mode=view`, { waitUntil: "load" });
await page.waitForSelector('main [data-slot="note"] .folio-text');
const live = await page.locator('main [data-slot="note"] .folio-text').evaluate((el) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const lines = [""];
  let prevLeft = -Infinity;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    for (let i = 0; i < n.data.length; i += 1) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const rect = r.getClientRects()[0];
      if (n.data[i] === "\n") {
        lines.push("");
        prevLeft = -Infinity;
        continue;
      }
      if (!rect) continue;
      if (rect.left < prevLeft - 2) lines.push("");
      lines[lines.length - 1] += n.data[i];
      prevLeft = rect.left;
    }
  }
  return lines.map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
});
await browser.close();
const pdf = execFileSync("pdftotext", ["-f", "2", "-l", "2", "-x", "25", "-y", "109", "-W", "441", "-H", "395", "-layout", out, "-"], { encoding: "utf8" }).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
const n = Math.min(pdf.length, live.length);
const same = pdf.slice(0, n).every((l, i) => l === live[i]);
console.log(`${same && n >= 15 ? "PASS" : "FAIL"}  the PDF breaks the note where the live view does  ${n} lines compared${same ? "" : `; first difference: "${pdf.find((l, i) => l !== live[i])}"`}`);
