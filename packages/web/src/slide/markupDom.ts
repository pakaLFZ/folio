/**
 * Slot markup to HTML for display and editing, and the edited DOM back to markup.
 */
import { parseMarkup, serializeMarkup, type Run } from "@folio/core";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Render marked-up slot text as HTML.
 *
 * @param source - the slot string.
 * @returns HTML using `<b>`, `<sub>` and `<sup>`; newlines stay as text and are
 *   shown by `white-space: pre-wrap`.
 */
export function markupToHtml(source: string): string {
  return parseMarkup(source)
    .map((run) => {
      let html = escapeHtml(run.text);
      if (run.script === "sub") html = `<sub>${html}</sub>`;
      if (run.script === "sup") html = `<sup>${html}</sup>`;
      return run.bold ? `<b>${html}</b>` : html;
    })
    .join("");
}

/**
 * Collect the runs of an edited element.
 *
 * @param node - the contenteditable element or one of its descendants.
 * @param state - formatting inherited from ancestors.
 * @param out - runs gathered so far.
 */
function walk(node: Node, state: Omit<Run, "text">, out: Run[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? "").replace(/\u200b/g, "");
    if (text) out.push({ ...state, text });
    return;
  }
  if (!(node instanceof HTMLElement)) return;
  const tag = node.tagName;
  if (tag === "BR") return void out.push({ ...state, text: "\n" });
  const weight = Number(node.style.fontWeight) || (node.style.fontWeight === "bold" ? 700 : 0);
  const next = {
    bold: state.bold || tag === "B" || tag === "STRONG" || weight >= 600,
    script: tag === "SUB" ? ("sub" as const) : tag === "SUP" ? ("sup" as const) : state.script,
  };
  const block = (tag === "DIV" || tag === "P") && out.length > 0 && !out[out.length - 1]!.text.endsWith("\n");
  if (block) out.push({ ...state, text: "\n" });
  node.childNodes.forEach((child) => walk(child, next, out));
}

/**
 * Read an edited slot back as markup.
 *
 * @param element - the contenteditable element.
 * @returns the slot string; a trailing newline the browser adds is dropped.
 */
export function domToMarkup(element: HTMLElement): string {
  const runs: Run[] = [];
  element.childNodes.forEach((child) => walk(child, { bold: false, script: "none" }, runs));
  return serializeMarkup(runs).replace(/\n$/, "");
}
