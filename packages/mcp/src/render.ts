/**
 * `check` and `shot`: headless Chromium, through the same server functions the
 * CLI calls (`createFolioServer`, `openPrintPage`, `warnings.slideWarnings`,
 * `summarize`, `page.screenshot`). Imported lazily so the pure tools never pull
 * Playwright in; a machine without it gets a named refusal, not a stack trace.
 */
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fitProps, layoutFit, summarize } from "@folio/core";
import {
  createFolioServer, deckDataWarnings, findWorkspace, FolioApp, loadConfig, openPrintPage, staleWebBuild,
  type DeckStore, type Measured,
} from "@folio/server";
import type { Browser } from "playwright";
import { openDeck } from "./resolve.js";
import { missingChromium, missingPack, missingSlide } from "./refusals.js";

const SHOT_WIDTH = 960;
const SHOT_TIMEOUT_MS = 60_000;
const PX_PER_PT = 4 / 3;

interface Headless {
  app: FolioApp;
  base: string;
  browser: Browser;
  close: () => Promise<void>;
}

/** Load Chromium, or refuse naming the install command (the CLI's own wording). */
async function chromium(): Promise<import("playwright").BrowserType> {
  try {
    return (await import("playwright")).chromium;
  } catch {
    throw new Error(missingChromium());
  }
}

/** Serve the workspace in-process on a free loopback port and open Chromium. */
async function startHeadless(root: string): Promise<Headless> {
  const config = loadConfig(root);
  const app = new FolioApp(config);
  const server: Server = createFolioServer(app, { prefix: "" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const browser = await (await chromium()).launch();
  const close = async () => {
    await browser.close();
    await app.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  return { app, base, browser, close };
}

/** The slide ids to render: the asked-for ids, or every slide of the deck. */
function chosen(store: DeckStore, asked: unknown): string[] {
  if (Array.isArray(asked)) return asked.filter((s): s is string => typeof s === "string" && store.readSlide(s) !== null);
  return store.slideIds();
}

async function renderDeck(args: Record<string, unknown>, shot: boolean): Promise<unknown> {
  const { store } = openDeck(String(args.deck ?? ""), args.workspace ? String(args.workspace) : undefined);
  const stale = staleWebBuild();
  if (stale) throw new Error(stale.replace(/^folio: /, ""));
  const headless = await startHeadless(findWorkspace(store.dir));
  try {
    const local = headless.app.workspace.findDeck(store.dir)!;
    const ids = chosen(local, args.slides);
    return shot ? shoot(headless, local, ids, args) : checkDeck(headless, local, ids, args);
  } finally {
    await headless.close();
  }
}

/** `folio fits <deck>/<id>`: the slide rendered once per layout, with the fit verdict of each. */
async function fitDeck(args: Record<string, unknown>): Promise<unknown> {
  const deckRef = String(args.deck ?? "");
  const { workspace, store } = openDeck(deckRef, args.workspace ? String(args.workspace) : undefined);
  const slide = String(args.slide ?? "");
  const pack = workspace.packOf(store);
  if (!pack) throw new Error(missingPack(store.deck.template, workspace.config.templatesDir, [...workspace.packs.keys()]));
  const record = store.readSlide(slide);
  if (!record) throw new Error(missingSlide(deckRef, slide, store.slideIds()));
  if (!record.spec) throw new Error(`slide ${slide} cannot be read: ${record.error ?? "not a slide spec"}`);
  const stale = staleWebBuild();
  if (stale) throw new Error(stale.replace(/^folio: /, ""));
  const headless = await startHeadless(findWorkspace(store.dir));
  try {
    const local = headless.app.workspace.findDeck(store.dir)!;
    const timeout = Number(args.timeout ?? 60) * 1000;
    const where = { deck: local.token, slide };
    const at = new Date().toISOString();
    const props = fitProps(record.spec?.elements[record.spec.root]?.props ?? {});
    const layouts: { layout: string; fits: boolean; findings?: unknown[] }[] = [];
    for (const [name, layout] of Object.entries(pack.pack.layouts)) {
      const { page, measured } = await openPrintPage(headless.browser, headless.base, local.token, [slide], timeout, {}, false, name);
      await page.close();
      layouts.push({ layout: name, ...layoutFit(where, pack.pack, layout, measured[slide]?.slots ?? [], at, props) });
    }
    return { deck: local.token, slide, pack: `${pack.pack.name}@${pack.pack.version}`, fits: layouts.filter((l) => l.fits).map((l) => l.layout), layouts };
  } finally {
    await headless.close();
  }
}

/** `folio check`: render and measure, then every warning with its summary. */
async function checkDeck(headless: Headless, store: DeckStore, ids: string[], args: Record<string, unknown>): Promise<unknown> {
  const timeout = Number(args.timeout ?? 60) * 1000;
  const { page, measured } = await openPrintPage(headless.browser, headless.base, store.token, ids, timeout);
  await page.close();
  const warnings = [...store.slideIds().flatMap((id) => headless.app.warnings.slideWarnings(store, id, measured[id] ?? null)), ...deckDataWarnings(store)];
  const summary = summarize(warnings);
  return { deck: store.token, slides: ids.length, summary: { error: summary.error, warning: summary.warning, note: summary.note }, warnings };
}

/** `folio shot`: one base64 PNG per slide, at the asked width. */
async function shoot(headless: Headless, store: DeckStore, ids: string[], args: Record<string, unknown>): Promise<unknown> {
  const width = Number(args.width ?? SHOT_WIDTH);
  const pack = headless.app.workspace.packOf(store);
  if (!pack) throw new Error(missingPack(store.deck.template, headless.app.config.templatesDir, [...headless.app.workspace.packs.keys()]));
  const { w, h } = pack.pack.canvas;
  const viewport = { width: Math.ceil(w * PX_PER_PT), height: Math.ceil(h * PX_PER_PT) };
  const { page } = await openPrintPage(headless.browser, headless.base, store.token, ids, SHOT_TIMEOUT_MS, { viewport, deviceScaleFactor: width / viewport.width }, args.marks === true);
  try {
    const shots: { slide: string; pngBase64: string }[] = [];
    for (const id of ids) {
      const top = await page.locator(`section.folio-print-page[data-slide="${id}"]`).evaluate((element) => (element as HTMLElement).offsetTop);
      await page.evaluate((y) => window.scrollTo(0, y), top);
      const png = await page.screenshot();
      shots.push({ slide: id, pngBase64: png.toString("base64") });
    }
    return { deck: store.token, width, shots };
  } finally {
    await page.close();
  }
}

/** The `check` tool. */
export function check(args: Record<string, unknown>): Promise<unknown> {
  return renderDeck(args, false);
}

/** The `fits` tool. */
export function fits(args: Record<string, unknown>): Promise<unknown> {
  return fitDeck(args);
}

/** The `shot` tool. */
export function shot(args: Record<string, unknown>): Promise<unknown> {
  return renderDeck(args, true);
}

/** Re-exported so tests can name the measured type without importing Chromium. */
export type { Measured };
