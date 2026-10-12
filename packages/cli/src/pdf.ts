/**
 * `folio pdf <deck>`: wait for the deck's hook figures (up to a timeout), then
 * print the print page, the same renderer and fonts as the live view, at the
 * pack's canvas size. Warnings and open comments are printed as in `check`;
 * figures still being drawn are listed as stale. Without `--out` the file is
 * the deck folder's name beside it, numbered rather than overwritten.
 * Exits 0 unless asked otherwise.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { findWorkspace, pdfTarget, printDeck, reprintIfRedrawn, writeFreshPdf, type DeckStore, type Measured } from "@folio/server";
import { openDeck } from "./deckcmds.js";
import { startHeadless } from "./headless.js";
import { findServer } from "./queuecmds.js";
import { printReport, reportOptions, REPORT_OPTIONS } from "./report.js";
import { attachServices, commentPreamble } from "./services.js";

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
    const print = () => printDeck(headless.app, store, headless.browser, headless.base, values.slides?.split(","), waitMs);
    const remeasure = async (measured: Measured) => {
      const base = server ?? headless.base;
      for (const [slide, m] of Object.entries(measured)) await fetch(`${base}/${store.token}/measure`, { method: "POST", body: JSON.stringify({ slide, rev: m.rev, slots: m.slots }) });
      await waitForFigures(server, store.token, waitMs, () => held.services!.hooks.idle(store.token, waitMs));
    };
    const { pdf, measured, warnings } = await reprintIfRedrawn(store, await print(), remeasure, print);
    const beside = pdfTarget(store.dir);
    const out = values.out ? writeOut(resolve(values.out), pdf) : writeFreshPdf(beside.dir, beside.stem, pdf);
    const stale = pending.length ? `figures still drawing when the PDF was made (last good figures used): ${pending.join(", ")}\n` : "";
    const options = reportOptions(values);
    const code = printReport(warnings, new Map([[store.token, store]]), headless.app.config.root, options, `${commentPreamble(headless.app, store)}${stale}`);
    if (options.format === "human") process.stdout.write(`wrote ${out} (${Object.keys(measured).length} slides, ${pack!.pack.canvas.w} x ${pack!.pack.canvas.h} pt)\n`);
    return code;
  } finally {
    held.services?.hooks.close();
    await headless.close();
  }
}

/**
 * Write the file `--out` named, replacing it if it exists: the user asked for that path.
 *
 * @returns the path.
 */
function writeOut(out: string, pdf: Buffer): string {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, pdf);
  return out;
}
