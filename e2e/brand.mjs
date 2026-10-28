// Brand (spec/slides/brand-kit.md): a deck's `brand` overrides its pack's named colours and shipped font
// families by the pack's own keys, and a partial logo. On its own copy of decks/example (nus-icl@2):
// `folio brand` writes and prints the override; the HTTP `/brand` route lists and edits it revision-checked and
// refuses an unknown key by path with nothing written; `/pack` returns the merged theme (the source the editor,
// print, shots and the PDF all render from, so a colour/font the merged theme remaps renders in the page); and a
// brand change never moves a slot's box. The logo decoration path is proven in core (`logoDecoration`) and the
// web `Decorations` reader, both exercised by typecheck/build and `packages/core/test/brand.test.ts`.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { settle } from "./lib/page.mjs";
import { bin, start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example"] });
const server = await start(root);
const token = server.token("example");
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
const api = async (path, body) => {
  const res = await fetch(`${server.base}/${token}/${path}`, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  return { status: res.status, body: await res.json() };
};
const deckJson = () => JSON.parse(readFileSync(join(server.deckDir("example"), "deck.json"), "utf8"));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${token}/?slide=s001`, { waitUntil: "load" });
const titleTop = () => page.evaluate(() => {
  const el = document.querySelector('main [data-slot="title"]');
  return el ? Math.round((el.offsetTop / (4 / 3)) * 10) / 10 : null;
});
const beforeTop = await until(titleTop);

const written = folio("brand", "decks/example", 'colors.magenta="#003366"', 'fonts.Roboto="Liberation Sans"');
check("folio brand writes the override", /2 brand overrides/.test(written), written.trim());
check("deck.json carries the brand", deckJson().brand?.colors?.magenta === "#003366", JSON.stringify(deckJson().brand));

const listed = folio("brand", "decks/example");
check("folio brand prints each resolved path", listed.includes('colors.magenta = "#003366"') && listed.includes('fonts.Roboto = "Liberation Sans"'), listed.trim());

const got = await api("brand");
check("GET /brand lists the entries with no problems", got.status === 200 && got.body.entries.some((e) => e.path === "colors.magenta" && e.value === "#003366") && got.body.problems.length === 0, `${got.status} ${JSON.stringify(got.body.entries)}`);

const themed = await api("pack");
check("the renderer's pack carries the merged colour and font remap", themed.body.pack?.colors?.magenta === "#003366" && themed.body.pack?.brandFonts?.Roboto === "Liberation Sans", `${themed.status} magenta=${themed.body.pack?.colors?.magenta}`);

const bad = await api("brand", { set: { "colors.navy": "#003366" } });
check("an unknown colour key is refused by path with nothing written", bad.status === 422 && /brand\.colors\.navy: /.test(bad.body.detail) && deckJson().brand?.colors?.navy === undefined, `${bad.status} ${bad.body.detail}`);

const logo = await api("brand", { set: { "logo.wordmark": "MY LAB" } });
check("a partial logo is accepted and reaches the renderer", logo.status === 200, `${logo.status}`);
const logoPack = await api("pack");
check("the renderer's pack carries the merged logo", logoPack.body.pack?.brandLogo?.wordmark === "MY LAB", `${logoPack.status} wordmark=${logoPack.body.pack?.brandLogo?.wordmark}`);

await settle(page);
await page.reload({ waitUntil: "load" });
const afterTop = await until(titleTop);
check("a brand change never moves a slot's box", afterTop === beforeTop, `title top ${beforeTop} -> ${afterTop} pt`);

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
