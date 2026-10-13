/** Slot markup to HTML and edited DOM back to markup. */
import { cssColor, parseMarkup, serializeMarkup, type Run } from "@folio/core";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attrs = (run: Run) => Object.entries(run).filter(([k, v]) => !["text", "bold", "script"].includes(k) && v !== undefined && v !== false);
const data = (run: Run) => attrs(run).map(([k, v]) => ` data-run-${k}="${escapeHtml(String(v))}"`).join("");

/** HTML for the common Edit, View, thumbnail and print renderer. */
export function markupToHtml(source: string, palette: Record<string, string> = {}, ink = "#000000"): string {
  return parseMarkup(source).map((run) => {
    let html = escapeHtml(run.text);
    if (run.script === "sub") html = `<sub>${html}</sub>`;
    if (run.script === "sup") html = `<sup>${html}</sup>`;
    if (run.bold) html = `<b>${html}</b>`;
    if (run.italic) html = `<i>${html}</i>`;
    if (run.underline) html = `<u>${html}</u>`;
    if (run.strike) html = `<s>${html}</s>`;
    if (!attrs(run).length) return html;
    const styles = [
      run.size ? `font-size:${run.size}pt;line-height:${run.size * 1.2}pt` : "",
      run.color ? `color:${cssColor(run.color, palette, ink)}` : "",
      run.highlight ? `background-color:${cssColor(run.highlight, palette, ink)}` : "",
      run.font ? `font-family:${escapeHtml(run.font)}` : "",
    ].filter(Boolean).join(";");
    return `<span${data(run)} style="${styles}">${html}</span>`;
  }).join("");
}

/** Walk browser HTML without admitting pasted arbitrary styles as pack attributes. */
function walk(node: Node, state: Omit<Run, "text">, out: Run[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? "").replace(/\u200b/g, "");
    if (text) out.push({ ...state, text });
    return;
  }
  if (!(node instanceof HTMLElement)) return;
  const tag = node.tagName;
  if (tag === "BR") return void out.push({ ...state, text: "\n" });
  const source = node.dataset;
  const next: Omit<Run, "text"> = {
    ...state,
    bold: state.bold || tag === "B" || tag === "STRONG",
    script: tag === "SUB" ? "sub" : tag === "SUP" ? "sup" : state.script,
    ...(source.runSize ? { size: Number(source.runSize) } : {}),
    ...(source.runColor ? { color: source.runColor } : {}),
    ...(source.runFont ? { font: source.runFont } : {}),
    ...(source.runHighlight ? { highlight: source.runHighlight } : {}),
    italic: state.italic || tag === "I" || tag === "EM",
    underline: state.underline || tag === "U",
    strike: state.strike || tag === "S" || tag === "STRIKE",
  };
  const block = (tag === "DIV" || tag === "P") && out.length > 0 && !out[out.length - 1]!.text.endsWith("\n");
  if (block) out.push({ ...state, text: "\n" });
  node.childNodes.forEach((child) => walk(child, next, out));
}

/** Convert an edited slot to its JSON string. */
export function domToMarkup(element: HTMLElement): string {
  const runs: Run[] = [];
  element.childNodes.forEach((child) => walk(child, { bold: false, script: "none" }, runs));
  return serializeMarkup(runs).replace(/\n$/, "");
}

/** Insert a copied Folio HTML fragment as sanitized inline runs. */
export function pasteMarkup(html: string, palette: Record<string, string>): boolean {
  if (!/data-run-|<(?:b|strong|i|em|u|s|strike|sub|sup)\b/i.test(html)) return false;
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.execCommand("insertHTML", false, markupToHtml(domToMarkup(holder), palette));
  return true;
}

function offset(root: HTMLElement, node: Node, pos: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, pos);
  return range.toString().length;
}

function restore(root: HTMLElement, from: number, to: number): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let length = 0;
  let started = false;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const end = length + (node.textContent?.length ?? 0);
    if (!started && from <= end) { range.setStart(node, from - length); started = true; }
    if (started && to <= end) { range.setEnd(node, to - length); break; }
    length = end;
  }
  if (!started) return;
  if (!range.endContainer) range.setEnd(range.startContainer, range.startOffset);
  const selection = getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Current character offsets inside one editable slot. */
export function selectedOffsets(root: HTMLElement): [number, number] | null {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.anchorNode || !sel.focusNode || !root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return null;
  const a = offset(root, sel.anchorNode, sel.anchorOffset);
  const b = offset(root, sel.focusNode, sel.focusOffset);
  return [Math.min(a, b), Math.max(a, b)];
}

/** Apply one character style to the current selection and keep the range selected. */
export function styleSelection(root: HTMLElement, change: Partial<Run>, palette: Record<string, string> = {}): boolean {
  const offsets = selectedOffsets(root);
  if (!offsets) return false;
  const source = domToMarkup(root);
  const runs = parseMarkup(source);
  const next: Run[] = [];
  let cursor = 0;
  for (const run of runs) {
    const start = Math.max(0, offsets[0] - cursor);
    const end = Math.min(run.text.length, offsets[1] - cursor);
    if (start > 0) next.push({ ...run, text: run.text.slice(0, start) });
    if (end > start) next.push({ ...run, ...change, text: run.text.slice(start, end) });
    if (end < run.text.length) next.push({ ...run, text: run.text.slice(Math.max(start, end)) });
    cursor += run.text.length;
  }
  root.innerHTML = markupToHtml(serializeMarkup(next), palette);
  restore(root, ...offsets);
  root.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}
