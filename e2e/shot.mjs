// Check: folio shot (spec/slides/shots.md) on its own copy of decks/example, headless, no server.
// One PNG per slide at 960 px under <deck>/.shots/ with its .gitignore; --slides, --width and --out honoured;
// --sheet at most three thumbnails wide; --marks paints red where the overflowing slot is; --json carries the
// shots and the same summary as folio check --json; exit 0 with warnings; the wall time is printed.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { bin, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example"] });
const shots = join(root, "decks/example/.shots");
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });
const size = (file) => {
  const png = readFileSync(file);
  return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) };
};

const started = Date.now();
const plain = folio("shot", "decks/example");
const seconds = (Date.now() - started) / 1000;
const s002 = readFileSync(join(shots, "s002.png"));
const sizes = ["s001", "s002"].map((id) => size(join(shots, `${id}.png`)));
check("one PNG per slide at 960 x 540 under <deck>/.shots/", sizes.every((s) => s.w === 960 && s.h === 540), JSON.stringify(sizes));
check("the folder ignores itself in git", readFileSync(join(shots, ".gitignore"), "utf8").trim() === "*", readdirSync(shots).join(" "));
check("the paths, the warnings and the wall time are printed", /decks\/example\/\.shots\/s002\.png/.test(plain) && /FOLIO-OVF-001/.test(plain) && /shot 2 slides at 960 px in [\d.]+ s/.test(plain), plain.split("\n").at(-2));
console.log(`      folio shot, 2 slides, whole command: ${seconds.toFixed(1)} s`);

const out = join(root, "only");
folio("shot", "decks/example", "--slides", "s002", "--width", "640", "--out", out);
const only = readdirSync(out);
check("--slides, --width and --out are honoured", only.join() === "s002.png" && JSON.stringify(size(join(out, "s002.png"))) === '{"w":640,"h":360}', `${only.join()} ${JSON.stringify(size(join(out, "s002.png")))}`);

folio("shot", "decks/example", "--sheet", "--marks");
const sheet = existsSync(join(shots, "sheet.png")) ? size(join(shots, "sheet.png")) : null;
check("--sheet draws every slide side by side, at most three thumbnails wide", !!sheet && sheet.w >= 2 * 480 && sheet.w < 3 * 480 + 100 && sheet.h > 270 && sheet.h < 540, JSON.stringify(sheet));

const browser = await chromium.launch();
const page = await browser.newPage();
const redIn = (png, box) => page.evaluate(async ({ src, box }) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(box.x, box.y, box.w, box.h).data;
  let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 190 && data[i + 1] < 70 && data[i + 2] < 70) red += 1;
  return red;
}, { src: `data:image/png;base64,${png.toString("base64")}`, box });
const noteBox = { x: 0, y: 90, w: 480, h: 420 };
const before = await redIn(s002, noteBox);
const after = await redIn(readFileSync(join(shots, "s002.png")), noteBox);
check("--marks outlines the overflowing note in red", after > before + 400, `${before} -> ${after} red pixels`);
await browser.close();

const json = JSON.parse(folio("shot", "decks/example", "--json"));
const checked = JSON.parse(folio("check", "decks/example", "--json"));
check("--json names every shot with its layout and warning count", json.shots.length === 2 && json.shots.every((s) => existsSync(s.path) && s.layout) && json.shots.find((s) => s.slide === "s002").warnings > 0, JSON.stringify(json.shots.map((s) => [s.slide, s.layout, s.warnings])));
check("--json carries the same summary as folio check --json", JSON.stringify(json.summary) === JSON.stringify(checked.summary), JSON.stringify(json.summary));
check("the default run removes the old sheet", !existsSync(join(shots, "sheet.png")), readdirSync(shots).join(" "));

console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
