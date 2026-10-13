/** Deck PowerPoint export: gather rendered fallbacks and stream OOXML bytes. */
import { basename } from "node:path";
import { resolveAliases, slideLayout, slideRoot, type Pack } from "@folio/core";
import { writeDeckPptx, type DeckSlide, type RenderedSlots } from "./pptx/deck.js";
import type { FolioApp } from "./app.js";
import type { DeckStore } from "./deckstore.js";
import { deckOr404 } from "./routes-deck.js";
import { sendProblem, type Router } from "./httpkit.js";
import { openPrintPage } from "./pdf.js";

export interface PptxExport { bytes: Uint8Array; file: string; slides: number; approximations: string[] }

/** Capture only slot content that needs browser rendering; these images never enter the workspace. */
export async function renderedSlots(page: import("playwright").Page, pack: Pack, slides: DeckSlide[]): Promise<RenderedSlots> {
  const rendered: RenderedSlots = {};
  for (const slide of slides) {
    const root = slideRoot(slide.spec);
    const layout = root && slideLayout(pack, root.layout, root.props);
    if (!root || !layout) continue;
    const props = resolveAliases(root.props, layout.aliases);
    for (const [name, slot] of Object.entries(layout.slots)) {
      const value = props[name];
      if (value === null || value === undefined || value === "") continue;
      const target = page.locator(`section[data-slide="${slide.id}"] [data-slot="${name}"]`);
      if (!await target.count()) continue;
      const box = await target.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const slide = el.closest(".folio-slide")!.getBoundingClientRect();
        return [(rect.left - slide.left) * 0.75, (rect.top - slide.top) * 0.75, rect.width * 0.75, rect.height * 0.75] as [number, number, number, number];
      });
      rendered[`${slide.id}/${name}`] = { box };
      if (slot.hook && typeof value === "string" && slot.role !== "figure" && slot.role !== "table") {
        const text = await target.locator(".folio-text").first().evaluate((root) => {
          const walk = (node: Node): string => {
            if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
            if (!(node instanceof HTMLElement)) return "";
            const content = [...node.childNodes].map(walk).join("");
            if (node.tagName === "STRONG" || node.tagName === "B") return `**${content}**`;
            if (node.tagName === "SUB") return `_{${content}}`;
            if (node.tagName === "SUP") return `^{${content}}`;
            if (node.tagName === "BR") return "\n";
            return content;
          };
          return [...root.childNodes].map(walk).join("");
        });
        rendered[`${slide.id}/${name}`]!.text = text;
      } else if (slot.role === "table") {
        const table = target.locator("table");
        if (await table.count()) {
          const data = await table.evaluate((el) => ({
            columns: [...el.querySelectorAll("thead th")].map((cell) => cell.textContent ?? ""),
            rows: [...el.querySelectorAll("tbody tr")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent ?? "")),
          }));
          const source = value && typeof value === "object" && "columns" in value ? value.columns : null;
          const columns = data.columns.length ? data.columns : Array.isArray(source) ? source.filter((s): s is string => typeof s === "string") : [];
          if (columns.length) rendered[`${slide.id}/${name}`]!.table = { columns, rows: data.rows };
        }
        rendered[`${slide.id}/${name}`]!.png = await target.screenshot({ animations: "disabled" });
      } else if (slot.role === "figure") {
        if (!await target.locator("img").count()) throw new Error(`${slide.id}/${name} has no rendered figure to export`);
        rendered[`${slide.id}/${name}`]!.png = await target.screenshot({ animations: "disabled" });
      }
    }
  }
  return rendered;
}

/** Build PowerPoint bytes from the deck and its loaded pack, optionally selecting slide ids. */
export async function exportDeckPptx(app: FolioApp, store: DeckStore, browser: { get(): Promise<import("playwright").Browser> }, base: string, ids?: string[]): Promise<PptxExport> {
  const loaded = app.workspace.packOf(store);
  if (!loaded) throw new Error(`pack ${store.deck.template} is not installed`);
  const ordered = store.slideIds();
  if (ids?.some((id) => !ordered.includes(id))) throw new Error(`unknown slide ${ids.find((id) => !ordered.includes(id))}`);
  const selected = ids?.length ? ordered.filter((id) => ids.includes(id)) : ordered;
  const slides = selected.map((id) => {
    const record = store.readSlide(id);
    if (!record?.spec) throw new Error(`slide ${id} cannot be read: ${record?.error ?? "missing"}`);
    return { id, spec: record.spec };
  });
  const { page } = await openPrintPage(await browser.get(), base, store.token, selected);
  try {
    const rendered = await renderedSlots(page, loaded.pack, slides);
    const result = writeDeckPptx(loaded.pack, loaded.dir, store.dir, slides, rendered);
    return { bytes: result.bytes, file: `${basename(store.dir)}.pptx`, slides: slides.length, approximations: result.approximations.map((a) => `${a.slide}/${a.slot}: ${a.reason}`) };
  } finally { await page.close(); }
}

/** POST route used by the editor Download popover. */
export function pptxRoutes(router: Router, app: FolioApp, exportPptx: (store: DeckStore) => Promise<PptxExport>): void {
  router.on("POST", "/:deck/export-pptx", async (_req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    try {
      const output = await exportPptx(store);
      res.writeHead(200, {
        "content-type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "content-disposition": `attachment; filename="${output.file.replace(/"/g, "")}"`,
        "cache-control": "no-store",
        "x-folio-file": output.file,
        "x-folio-slides": String(output.slides),
        "x-folio-approximations": String(output.approximations.length),
      });
      res.end(output.bytes);
    } catch (error) { sendProblem(res, 500, "PowerPoint export failed", (error as Error).message.split("\n")[0]!); }
  });
}
