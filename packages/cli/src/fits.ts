/**
 * `folio fits <deck>/<id>`: render the slide headless once per layout of its
 * pack and list, for each, whether the slide's content fits with no FOLIO-OVF
 * finding, and if not, the overflowing slot and how far over. Read-only: the
 * command never changes the slide. The fit decision is core `layoutFit`; this
 * file only renders, measures and prints.
 */
import { parseArgs } from "node:util";
import { fitProps, layoutFit } from "@folio/core";
import { findWorkspace } from "@folio/server";
import { openDeck, splitSlideRef } from "./deckcmds.js";
import { openPrint, startHeadless } from "./headless.js";
import { attachServices } from "./services.js";

const USAGE = "usage: folio fits <deck>/<id> [--json] [--timeout S]\n  render the slide once per layout and list which layouts its content fits (no FOLIO-OVF) and how far over elsewhere";

/** One layout's result, as printed. */
interface FitRow {
  layout: string;
  fits: boolean;
  findings: { slot: string; code: string; over: string; message: string }[];
}

/** `note 2 lines (FOLIO-OVF-001)`. */
function findingText(f: FitRow["findings"][number]): string {
  return `${f.slot} ${f.over} (${f.code})`;
}

/**
 * Run the fit.
 *
 * @param args - `<deck>/<id> [--json] [--timeout S]`.
 * @returns 0.
 */
export async function fitsCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { json: { type: "boolean" }, timeout: { type: "string" } } });
  if (!positionals[0]) throw new Error(USAGE);
  const { deck, slide } = splitSlideRef(positionals[0]!);
  const { workspace, store } = openDeck(deck);
  const pack = workspace.packOf(store);
  if (!pack) throw new Error(`pack ${store.deck.template} is not installed; folio pack import <dir> installs it`);
  const record = store.readSlide(slide);
  if (!record) throw new Error(`no slide ${slide} in ${deck}; its slides: ${store.slideIds().join(", ") || "none"}`);
  if (!record.spec) throw new Error(`slide ${slide} cannot be read: ${record.error ?? "not a slide spec"}`);
  const where = { deck: store.token, slide };
  const at = new Date().toISOString();
  const headless = await startHeadless(findWorkspace(store.dir), (app) => attachServices(app, false).routes);
  try {
    const local = headless.app.workspace.findDeck(store.dir)!;
    const props = fitProps(record.spec?.elements[record.spec.root]?.props ?? {});
    const rows: FitRow[] = [];
    for (const [name, layout] of Object.entries(pack.pack.layouts)) {
      const { page, measured } = await openPrint(headless, local.token, [slide], Number(values.timeout ?? 60) * 1000, name);
      await page.close();
      rows.push({ layout: name, ...layoutFit(where, pack.pack, layout, measured[slide]?.slots ?? [], at, props) });
    }
    if (values.json) {
      const fitting = rows.filter((r) => r.fits).map((r) => r.layout);
      process.stdout.write(`${JSON.stringify({ deck: store.token, slide, pack: `${pack.pack.name}@${pack.pack.version}`, fits: fitting, layouts: rows.map((r) => (r.fits ? { layout: r.layout, fits: true } : { layout: r.layout, fits: false, findings: r.findings })) })}\n`);
      return 0;
    }
    const width = Math.max(...rows.map((r) => r.layout.length), 6);
    process.stdout.write(`${slide} in ${pack.pack.name}@${pack.pack.version}: ${rows.filter((r) => r.fits).length} of ${rows.length} layouts fit\n`);
    for (const r of rows) {
      process.stdout.write(`  ${r.layout.padEnd(width)}  ${r.fits ? "fits" : r.findings.map(findingText).join("; ")}\n`);
    }
    return 0;
  } finally {
    await headless.close();
  }
}
