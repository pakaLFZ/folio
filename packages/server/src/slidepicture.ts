/**
 * A slide, or one element of it, as a PNG for the clipboard (spec/live/clipboard.md): the print page the PDF is made from, pictured at 450 dots an inch.
 */
import type { Browser } from "playwright";
import type { FolioApp } from "./app.js";
import { sendProblem, type Router } from "./httpkit.js";
import { openPrintPage } from "./pdf.js";
import { deckOr404 } from "./routes-deck.js";

/** Device pixels per CSS pixel: 450 dots an inch, a CSS pixel being 1/96 inch. */
const PICTURE_SCALE = 450 / 96;

/** `GET /<deck>/slides/<id>/picture[?slot=NAME]`: the PNG; a slot is pictured without what lies behind it. */
export function slidePictureRoutes(router: Router, app: FolioApp, browser: { get(): Promise<Browser> }, base: string): void {
  router.on("GET", "/:deck/slides/:id/picture", async (_req, res, p, url) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    if (!store.slideIds().includes(p.id!)) return sendProblem(res, 404, "No such slide", p.id!);
    const slot = url.searchParams.get("slot");
    try {
      const { page } = await openPrintPage(await browser.get(), base, store.token, [p.id!], 30_000, { deviceScaleFactor: PICTURE_SCALE }, true);
      try {
        const slide = page.locator(`section[data-slide="${p.id}"]`);
        const target = slot ? slide.locator(`[data-slot="${slot.replace(/["\\]/g, "\\$&")}"]`).first() : slide;
        if (!(await target.count())) return sendProblem(res, 404, "No such element", `${p.id} shows no ${slot}`);
        if (slot) await target.evaluate(isolate);
        const png = await target.screenshot({ animations: "disabled", omitBackground: !!slot });
        res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store", "content-length": png.length });
        res.end(png);
      } finally {
        await page.close();
      }
    } catch (error) {
      sendProblem(res, 500, "No picture", (error as Error).message.split("\n")[0]!);
    }
  });
}

/** Runs in the page: hide everything but one element, so its picture has a clear ground. */
function isolate(element: Element): void {
  for (let at: Element | null = element; at && at !== document.documentElement; at = at.parentElement) {
    if (at !== element) (at as HTMLElement).style.background = "transparent";
    for (const other of at.parentElement?.children ?? []) if (other !== at) (other as HTMLElement).style.visibility = "hidden";
  }
  document.documentElement.style.background = "transparent";
}
