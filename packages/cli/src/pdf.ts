/**
 * `folio pdf <deck>`: wait for the deck's hook figures (up to a timeout), then
 * print the print page, the same renderer and fonts as the live view, at the
 * pack's canvas size. Warnings and open comments are printed as in `check`;
 * figures still being drawn are listed as stale. Exits 0 unless asked otherwise.
 */
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { findWorkspace, type DeckStore } from "@folio/server";
import { openDeck } from "./deckcmds.js";
import { openPrint, startHeadless } from "./headless.js";
import { findServer } from "./queuecmds.js";
import { printReport, reportOptions, REPORT_OPTIONS } from "./report.js";
import { attachServices, commentPreamble } from "./services.js";

const PX_PER_PT = 4 / 3;

/**
 * Wait for the deck's queued hook jobs.
 *
 * @returns the slots still pending when the wait ended.
 */
async function waitForFigures(base: string | null, token: string, timeoutMs: number, local: () => Promise<string[]>): Promise<string[]> {
  if (!base) return local();
  const res = await fetch(`${base}/api/queue/wait`, { method: "POST", body: JSON.stringify({ deck: token, timeoutMs }) });
  return ((await res.json()) as { pending: string[] }).pending;
}

/**
 * Make the PDF.
 *
 * @param args - `<deck> [--out FILE] [--wait SECONDS] [--slides s001,s002]` and the report flags.
 * @returns the report's exit code.
 */
export async function pdfCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { ...REPORT_OPTIONS, out: { type: "string" }, wait: { type: "string" }, slides: { type: "string" } } });
  const target = openDeck(positionals[0] ?? ".").store;
  const root = findWorkspace(target.dir);
  const waitMs = Number(values.wait ?? 120) * 1000;
  const held: { services?: ReturnType<typeof attachServices> } = {};
  const headless = await startHeadless(root, (app) => {
    held.services = attachServices(app, false);
    return held.services.routes;
  });
  try {
    const store: DeckStore = headless.app.workspace.findDeck(target.dir)!;
    const server = await findServer(headless.app);
    const pending = await waitForFigures(server, store.token, waitMs, async () => {
      held.services!.hooks.start();
      return held.services!.hooks.idle(store.token, waitMs);
    });
    const pack = headless.app.workspace.packOf(store);
    if (!pack) throw new Error(`pack ${store.deck.template} is not installed`);
    const { page, measured } = await openPrint(headless, store.token, values.slides?.split(","), waitMs);
    const out = resolve(values.out ?? join(store.dir, `${store.deck.title.replace(/[^A-Za-z0-9._-]+/g, "_")}.pdf`));
    mkdirSync(dirname(out), { recursive: true });
    await page.pdf({ path: out, width: `${pack.pack.canvas.w * PX_PER_PT}px`, height: `${pack.pack.canvas.h * PX_PER_PT}px`, printBackground: true, preferCSSPageSize: true });
    await page.close();
    const warnings = store.slideIds().flatMap((id) => headless.app.warnings.slideWarnings(store, id, measured[id] ?? null));
    const stale = pending.length ? `figures still drawing when the PDF was made (last good figures used): ${pending.join(", ")}\n` : "";
    const options = reportOptions(values);
    const code = printReport(warnings, new Map([[store.token, store]]), headless.app.config.root, options, `${commentPreamble(headless.app, store)}${stale}`);
    if (options.format === "human") process.stdout.write(`wrote ${out} (${Object.keys(measured).length} slides, ${pack.pack.canvas.w} x ${pack.pack.canvas.h} pt)\n`);
    return code;
  } finally {
    held.services?.hooks.close();
    await headless.close();
  }
}
