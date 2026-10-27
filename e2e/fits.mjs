// Check: folio fits <deck>/<id> (spec/slides/overflow.md) on its own copy of decks/example, headless, no server.
// The slide is rendered once per layout of its pack and each layout is listed as fitting (no FOLIO-OVF
// finding) or not, with the overflowing slot and how far over. The command never changes the slide, and the
// FOLIO-OVF-001 message now names `folio fits <deck>/<id>`. `folio check --json` carries the same wording.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bin, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example"] });
const deckDir = join(root, "decks/example");
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const folio = (...args) => execFileSync("node", [bin, ...args], { cwd: root, encoding: "utf8" });

const pack = JSON.parse(readFileSync(join(root, "templates/nus-icl/pack.json"), "utf8"));
const layoutNames = Object.keys(pack.layouts);

const s002Before = readFileSync(join(deckDir, "slides/s002.json"), "utf8");

const s001 = JSON.parse(folio("fits", "decks/example/s001", "--json"));
check("--json lists every layout of the pack", s001.slide === "s001" && s001.layouts.length === layoutNames.length && layoutNames.every((n) => s001.layouts.some((l) => l.layout === n)), `${s001.layouts.length} layouts`);
check("the current layout fits and is listed", s001.fits.includes("title") && s001.layouts.find((l) => l.layout === "title")?.fits === true, s001.fits.join(", "));
check("a fitting layout has no findings", s001.layouts.filter((l) => l.fits).every((l) => l.findings === undefined), JSON.stringify(s001.layouts.find((l) => !l.fits) ?? {}));

const s002 = JSON.parse(folio("fits", "decks/example/s002", "--json"));
const noteFigure = s002.layouts.find((l) => l.layout === "note-figure");
const noteOver = noteFigure?.findings?.find((f) => f.slot === "note" && f.code === "FOLIO-OVF-001");
const captionOver = noteFigure?.findings?.find((f) => f.slot === "caption" && f.code === "FOLIO-OVF-002");
check("an overflowing layout names the slot, the code and how far over", noteFigure?.fits === false && noteOver?.over.endsWith("lines") && captionOver?.over.endsWith("pt"), JSON.stringify(noteFigure?.findings ?? null));
check("the fit finding's message names folio fits", /Run folio fits \S+\/s002 to see which layouts fit it\.$/.test(noteOver?.message ?? ""), noteOver?.message);

const human = folio("fits", "decks/example/s002");
check("human output names the slide, the count and the overflow", /s002 in nus-icl@2: \d+ of \d+ layouts fit/.test(human) && /note-figure/.test(human) && /note \d+ lines \(FOLIO-OVF-001\)/.test(human), human.split("\n").slice(0, 3).join(" "));

check("the command is read-only", readFileSync(join(deckDir, "slides/s002.json"), "utf8") === s002Before, "s002.json unchanged");

const checked = JSON.parse(folio("check", "decks/example", "--json"));
const ovf001 = checked.warnings.find((w) => w.code === "FOLIO-OVF-001" && w.location.slot === "note");
check("folio check's FOLIO-OVF-001 message names folio fits", /Run folio fits \S+\/s002 to see which layouts fit it\.$/.test(ovf001?.message ?? ""), ovf001?.message);

const missing = spawnSync("node", [bin, "fits", "decks/example/s999"], { cwd: root, encoding: "utf8" });
check("a slide that does not exist is refused by name", missing.status === 2 && /no slide s999/.test(missing.stderr), missing.stderr.trim().split("\n")[0]);

console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
