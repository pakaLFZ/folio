/**
 * What `folio shot` draws in the browser besides the slides: the contact sheet
 * (an HTML grid of the slide pictures, labelled) and the marks overlay (every
 * slot's box and the warnings on it). Both are plain strings handed to the
 * page, so nothing here depends on how this file is compiled.
 */
import { isActive, type FolioWarning } from "@folio/core";

export const SHEET_COLUMNS = 3;
export const THUMB_WIDTH = 480;

export interface SheetTile {
  slide: string;
  layout: string;
  warnings: number;
  png: Buffer;
}

/** The warning codes of one slide: by slot, and those on no slot. */
export interface SlideMarks {
  slots: Record<string, string[]>;
  loose: string[];
}

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Group the active warnings of each slide for the marks overlay.
 *
 * @returns the codes by slide id, by slot.
 */
export function marksOf(warnings: FolioWarning[]): Record<string, SlideMarks> {
  const marks: Record<string, SlideMarks> = {};
  for (const w of warnings.filter(isActive)) {
    const own = (marks[w.location.slide] ??= { slots: {}, loose: [] });
    const codes = w.location.slot ? (own.slots[w.location.slot] ??= []) : own.loose;
    if (!codes.includes(w.code)) codes.push(w.code);
  }
  return marks;
}

/**
 * The script that outlines every slot of the print page: thin blue with its
 * name, red with the warning codes when it has any; codes on no slot (or on a
 * slot the page does not draw) go in a red label at the slide's top left.
 *
 * @param marks - from `marksOf`.
 * @returns a script for `page.evaluate`.
 */
export function marksScript(marks: Record<string, SlideMarks>): string {
  return `(() => {
  const marks = ${JSON.stringify(marks)};
  const label = (text, red) => {
    const tag = document.createElement("span");
    tag.textContent = text;
    tag.style.cssText = "position:absolute;left:0;top:0;font:600 11px/14px ui-monospace,Menlo,monospace;padding:0 3px;white-space:nowrap;color:#fff;background:" + (red ? "#dc2626" : "rgba(37,99,235,.8)");
    return tag;
  };
  for (const page of document.querySelectorAll(".folio-print-page")) {
    const slide = page.querySelector(".folio-slide");
    if (!slide) continue;
    const own = marks[page.dataset.slide] || { slots: {}, loose: [] };
    const origin = slide.getBoundingClientRect();
    const drawn = new Set();
    for (const el of slide.querySelectorAll("[data-slot]")) {
      const name = el.dataset.slot;
      const codes = own.slots[name] || [];
      const r = el.getBoundingClientRect();
      const box = document.createElement("div");
      box.style.cssText = "position:absolute;pointer-events:none;z-index:2147483647;box-sizing:border-box;left:" + (r.left - origin.left) + "px;top:" + (r.top - origin.top) + "px;width:" + r.width + "px;height:" + r.height + "px;border:" + (codes.length ? "2px solid #dc2626" : "1px dashed #2563eb");
      const tag = label([name, ...codes].join(" "), codes.length > 0);
      if (r.top - origin.top >= 15) tag.style.top = "-15px";
      box.append(tag);
      slide.append(box);
      drawn.add(name);
    }
    const loose = [...own.loose, ...Object.entries(own.slots).filter(([name]) => !drawn.has(name)).map(([name, codes]) => name + " " + codes.join(" "))];
    if (!loose.length) continue;
    const corner = label(loose.join(" | "), true);
    corner.style.zIndex = "2147483647";
    slide.append(corner);
  }
})()`;
}

/**
 * The contact sheet: every slide's picture as a thumbnail, labelled with its
 * id, layout and warning count, in a grid of at most three columns.
 *
 * @returns an HTML document whose `.sheet` element is the picture.
 */
export function sheetHtml(tiles: SheetTile[]): string {
  const columns = Math.max(1, Math.min(SHEET_COLUMNS, tiles.length));
  const cells = tiles.map((t) => {
    const count = `${t.warnings} warning${t.warnings === 1 ? "" : "s"}`;
    const caption = `<b>${escapeHtml(t.slide)}</b> ${escapeHtml(t.layout)} <span class="${t.warnings ? "warn" : "ok"}">${count}</span>`;
    return `<figure><img src="data:image/png;base64,${t.png.toString("base64")}"><figcaption>${caption}</figcaption></figure>`;
  });
  const style = [
    "body{margin:0;background:#d4d4d8;font:14px/1.3 system-ui,sans-serif;color:#18181b}",
    `.sheet{display:grid;grid-template-columns:repeat(${columns},${THUMB_WIDTH}px);gap:14px;padding:14px;width:max-content;background:#d4d4d8}`,
    `figure{margin:0}img{display:block;width:${THUMB_WIDTH}px;outline:1px solid #a1a1aa}`,
    "figcaption{padding-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.warn{color:#b91c1c;font-weight:700}.ok{color:#52525b}",
  ].join("");
  return `<!doctype html><meta charset="utf-8"><style>${style}</style><div class="sheet">${cells.join("")}</div>`;
}
