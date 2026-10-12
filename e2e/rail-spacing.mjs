// Browser check for the chrome's spacing: one screen gutter on the left, right and top; thumbnails
// centred in the rail at a constant rhythm; the selected highlight padded equally on every side.
// Serves its own copy of decks/example-b. Optional: node e2e/rail-spacing.mjs OUT_DIR for screenshots.
import { chromium } from "playwright";
import { serve } from "./lib/server.mjs";
import { settle } from "./lib/page.mjs";
const server = await serve({ decks: ["example-b"] });
const shots = process.argv[2];
const near = (a, b) => Math.abs(a - b) <= 1;
const failures = [];
const expect = (ok, what) => ok || failures.push(what);

/** The edges of every floating pane of glass, the rail's thumbnails and the selected one. */
function measure() {
  const box = (e) => e.getBoundingClientRect();
  const glass = [...document.querySelectorAll(".glass")].map(box).filter((r) => r.width && r.height);
  const rail = box(document.querySelector('nav[aria-label="Slides"]'));
  const thumbs = [...document.querySelectorAll('nav[aria-label="Slides"] [data-thumb]')].map(box);
  const selected = document.querySelector('nav[aria-label="Slides"] [aria-current="page"]');
  return {
    gutter: { left: Math.min(...glass.map((r) => r.left)), right: innerWidth - Math.max(...glass.map((r) => r.right)), top: Math.min(...glass.map((r) => r.top)) },
    insets: thumbs.map((t) => [t.left - rail.left, rail.right - t.right]),
    gaps: thumbs.slice(1).map((t, i) => t.top - thumbs[i].bottom),
    highlight: ((b, t) => [t.top - b.top, b.right - t.right, b.bottom - t.bottom, t.left - b.left])(box(selected), box(selected.querySelector("[data-thumb]"))),
  };
}

const browser = await chromium.launch();
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => failures.push(`pageerror ${e.message}`));
  await page.goto(`${server.base}/${server.token("example-b")}/`, { waitUntil: "load" });
  await page.locator('[data-chrome="mode"]').waitFor();
  await settle(page);
  const railToggle = page.getByRole("button", { name: "Toggle slides" });
  if ((await railToggle.getAttribute("aria-expanded")) !== "true") await railToggle.click();
  await page.locator('nav[aria-label="Slides"] [data-thumb]').first().waitFor();
  await settle(page);
  const m = await page.evaluate(measure);
  console.log(`${w}x${h}`, JSON.stringify(m));
  const { left, right, top } = m.gutter;
  expect(near(left, right) && near(left, top), `${w}: gutters left ${left}, right ${right}, top ${top}`);
  m.insets.forEach(([l, r], i) => expect(near(l, r), `${w}: thumbnail ${i + 1} inset left ${l}, right ${r}`));
  expect(m.gaps.every((g) => near(g, m.gaps[0])), `${w}: thumbnail gaps ${m.gaps.join(",")}`);
  expect(m.highlight.every((p) => near(p, m.highlight[0])), `${w}: highlight padding ${m.highlight.join(",")}`);
  expect(m.gaps.every((g) => near(g, m.highlight[0] * 2)), `${w}: gap ${m.gaps[0]} is not twice the highlight padding ${m.highlight[0]}`);
  if (shots) await page.screenshot({ path: `${shots}/rail-spacing-after-${w}.png` });
  await page.close();
}
await browser.close();
await server.stop();
console.log(failures.length ? `FAIL ${failures.join("; ")}` : "PASS gutters, thumbnail insets, rhythm and highlight padding at 1440x900 and 390x844");
process.exit(failures.length ? 1 : 0);
