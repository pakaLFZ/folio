/**
 * `folio shot <deck>`: one PNG per slide, so an agent can see the pages it
 * made. The print page (the renderer `pdf` and `check` use) is opened once at
 * the device scale that gives the asked width, and each slide is an element
 * screenshot of it. `--sheet` adds a contact sheet, `--marks` outlines every
 * slot and what overflows. Prints the paths, then the `check` report; exits 0
 * unless the report flags ask otherwise.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { isActive, type FolioWarning } from "@folio/core";
import { openPrintPage, reprintIfRedrawn, type DeckStore, type Measured } from "@folio/server";
import { withFigures, type FigureSession } from "./figures.js";
import { printReport, reportOptions, REPORT_OPTIONS } from "./report.js";
import { commentPreamble } from "./services.js";
import { marksOf, marksScript, sheetHtml, type SheetTile } from "./sheet.js";

export const SHOT_WIDTH = 960;
const SHOT_WAIT_S = 30;
const PX_PER_PT = 4 / 3;

interface Shots {
  measured: Measured;
  warnings: FolioWarning[];
  pngs: Map<string, Buffer>;
}

/**
 * Shoot the slides from one print page.
 *
 * @param ids - the slides, in deck order.
 * @param width - each picture's width in px.
 */
async function shootSlides({ headless, store }: FigureSession, ids: string[], width: number, marks: boolean, timeoutMs: number): Promise<Shots> {
  const { w, h } = headless.app.workspace.packOf(store)!.pack.canvas;
  const viewport = { width: Math.ceil(w * PX_PER_PT), height: Math.ceil(h * PX_PER_PT) };
  const all = ids.length === store.slideIds().length;
  const { page, measured } = await openPrintPage(headless.browser, headless.base, store.token, all ? undefined : ids, timeoutMs, { viewport, deviceScaleFactor: width / viewport.width });
  try {
    const warnings = ids.flatMap((id) => headless.app.warnings.slideWarnings(store, id, measured[id] ?? null));
    if (marks) await page.evaluate(marksScript(marksOf(warnings)));
    const pngs = new Map<string, Buffer>();
    for (const id of ids) pngs.set(id, await page.locator(`section.folio-print-page[data-slide="${id}"]`).screenshot());
    return { measured, warnings, pngs };
  } finally {
    await page.close();
  }
}

/**
 * The slides asked for, in deck order; refuses an id the deck does not have.
 *
 * @param asked - the `--slides` value.
 */
function requestedSlides(store: DeckStore, asked: string | undefined): string[] {
  const ids = store.slideIds();
  if (!asked) return ids;
  const wanted = asked.split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = wanted.filter((id) => !ids.includes(id));
  if (unknown.length) throw new Error(`no slide ${unknown.join(", ")} in ${store.dir}; slides: ${ids.join(", ")}`);
  return ids.filter((id) => wanted.includes(id));
}

/**
 * The folder the pictures go in. The default `<deck>/.shots/` ignores itself
 * in git, loses its old sheet on every run (it is redrawn when asked for) and
 * all its old PNGs when every slide is shot again.
 *
 * @param out - the `--out` value.
 * @param everySlide - whether every slide of the deck is being shot.
 */
function shotsFolder(store: DeckStore, out: string | undefined, everySlide: boolean): string {
  if (out) return (mkdirSync(resolve(out), { recursive: true }), resolve(out));
  const dir = join(store.dir, ".shots");
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, ".gitignore"))) writeFileSync(join(dir, ".gitignore"), "*\n");
  for (const f of readdirSync(dir).filter((f) => f === "sheet.png" || (everySlide && f.endsWith(".png")))) rmSync(join(dir, f));
  return dir;
}

/**
 * Draw the contact sheet in the same browser and write it.
 *
 * @returns the path written.
 */
async function writeSheet(session: FigureSession, tiles: SheetTile[], dir: string): Promise<string> {
  const page = await session.headless.browser.newPage({ deviceScaleFactor: 1 });
  try {
    await page.setContent(sheetHtml(tiles), { waitUntil: "load" });
    const path = join(dir, "sheet.png");
    await page.locator(".sheet").screenshot({ path });
    return path;
  } finally {
    await page.close();
  }
}

/**
 * The layout a slide uses, for the sheet's labels.
 *
 * @returns the layout name, or "unreadable".
 */
function layoutOf(store: DeckStore, id: string): string {
  const spec = store.readSlide(id)?.spec;
  return (spec && spec.elements[spec.root]?.type) || "unreadable";
}

/**
 * Run the command.
 *
 * @param args - `<deck> [--slides s001,s003] [--out DIR] [--width PX] [--sheet] [--marks] [--wait S]` and the report flags.
 * @returns the report's exit code.
 */
export async function shotCommand(args: string[]): Promise<number> {
  const started = performance.now();
  const options = { ...REPORT_OPTIONS, slides: { type: "string" }, out: { type: "string" }, width: { type: "string" }, sheet: { type: "boolean" }, marks: { type: "boolean" }, wait: { type: "string" } } as const;
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options });
  const width = Number(values.width ?? SHOT_WIDTH);
  if (!(width >= 16 && width <= 8000)) throw new Error(`--width must be a number of pixels between 16 and 8000, not ${values.width}`);
  const waitMs = Number(values.wait ?? SHOT_WAIT_S) * 1000;
  return withFigures(positionals[0] ?? ".", waitMs, async (session) => {
    const { store, headless } = session;
    const ids = requestedSlides(store, values.slides);
    const shoot = () => shootSlides(session, ids, width, !!values.marks, Math.max(waitMs, 60_000));
    const { warnings, pngs } = await reprintIfRedrawn(store, await shoot(), session.remeasure, shoot);
    const dir = shotsFolder(store, values.out, ids.length === store.slideIds().length);
    const tiles: SheetTile[] = ids.map((id) => ({ slide: id, layout: layoutOf(store, id), warnings: warnings.filter((w) => w.location.slide === id && isActive(w)).length, png: pngs.get(id)! }));
    const paths = tiles.map((t) => join(dir, `${t.slide}.png`));
    tiles.forEach((t, i) => writeFileSync(paths[i]!, t.png));
    const sheet = values.sheet ? await writeSheet(session, tiles, dir) : null;
    const report = reportOptions(values);
    const shown = (p: string) => relative(process.cwd(), p) || ".";
    const stale = session.pending.length ? `figures still drawing when shot (last good figures used): ${session.pending.join(", ")}\n` : "";
    const json = { shots: tiles.map((t, i) => ({ slide: t.slide, layout: t.layout, path: paths[i], warnings: t.warnings })), sheet, stale: session.pending };
    const listing = [...paths, ...(sheet ? [sheet] : [])].map((p) => `${shown(p)}\n`).join("");
    if (report.format === "human") process.stdout.write(listing);
    else if (report.format !== "json") process.stderr.write(listing);
    const code = printReport(warnings, new Map([[store.token, store]]), headless.app.config.root, report, `${commentPreamble(headless.app, store)}${stale}`, json);
    if (report.format === "human") process.stdout.write(`shot ${ids.length} slides at ${width} px in ${((performance.now() - started) / 1000).toFixed(1)} s\n`);
    return code;
  });
}
