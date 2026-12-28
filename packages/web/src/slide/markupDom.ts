/** Slot markup to HTML and edited DOM back to markup. */
import { cssColor, parseLinkTarget, parseMarkup, parseParagraphs, renderMath, serializeMarkup, type Run } from "@folio/core";

/** How a slide is shown, which decides how a link behaves. */
export type MarkupMode = "view" | "edit" | "print" | "thumb";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attrs = (run: Run) => Object.entries(run).filter(([k, v]) => !["text", "bold", "script", "link"].includes(k) && v !== undefined && v !== false);
const data = (run: Run) => attrs(run).map(([k, v]) => ` data-run-${k}="${escapeHtml(String(v))}"`).join("");

/** The accent colour links default to: the pack's first named colour, else the ink. */
const accent = (palette: Record<string, string>, ink: string): string => Object.values(palette)[0] ?? ink;

/** Wrap a run's visible HTML in its link, with the href and data a click or the PDF needs. */
function linkAnchor(run: Run, html: string, mode: MarkupMode, palette: Record<string, string>, ink: string): string {
  const target = parseLinkTarget(run.link ?? "");
  if (!target) return html;
  const color = accent(palette, ink);
  const data = ` data-link-target="${escapeHtml(run.link!)}" data-link-kind="${target.kind}"`;
  const style = ` class="folio-link" style="color:${cssColor(color, palette, ink)};text-decoration:underline;cursor:pointer"`;
  if (mode === "edit" || mode === "thumb") return `<a${data}${style}>${html}</a>`;
  if (target.kind === "url") return `<a${data}${style} href="${escapeHtml(target.href)}" target="_blank" rel="noopener">${html}</a>`;
  return mode === "print" ? `<a${data}${style} href="#slide-${escapeHtml(target.id)}">${html}</a>` : `<a${data}${style} href="#">${html}</a>`;
}

/** HTML of one run without its link wrapper: math, escaping, script, bold, italic and the explicit style span. */
function runHtml(run: Run, palette: Record<string, string>, ink: string, editing: boolean): string {
  let html: string;
  if (run.math && !editing) {
    try { html = `<span data-math-source="${escapeHtml(`${run.math === "display" ? "$$" : "$"}${run.text}${run.math === "display" ? "$$" : "$"}`)}">${renderMath(run.text, run.math === "display")}</span>`; }
    catch { html = escapeHtml(`${run.math === "display" ? "$$" : "$"}${run.text}${run.math === "display" ? "$$" : "$"}`); }
  } else html = escapeHtml(run.math ? `${run.math === "display" ? "$$" : "$"}${run.text}${run.math === "display" ? "$$" : "$"}` : editing ? run.text : run.text.replace(/\\\$/g, "$"));
  html = html.replace(/\u2028/g, "<br>");
  if (run.script === "sub") html = `<sub>${html}</sub>`;
  if (run.script === "sup") html = `<sup>${html}</sup>`;
  if (run.bold) html = `<b>${html}</b>`;
  if (run.italic) html = `<i>${html}</i>`;
  if (run.underline) html = `<u>${html}</u>`;
  if (run.strike) html = `<s>${html}</s>`;
  if (attrs(run).length) {
    const styles = [
      run.size ? `font-size:${run.size}pt;line-height:${run.size * 1.2}pt` : "",
      run.color ? `color:${cssColor(run.color, palette, ink)}` : "",
      run.highlight ? `background-color:${cssColor(run.highlight, palette, ink)}` : "",
      run.font ? `font-family:${escapeHtml(run.font)}` : "",
    ].filter(Boolean).join(";");
    html = `<span${data(run)} style="${styles}">${html}</span>`;
  }
  return html;
}

/** HTML for the common Edit, View, thumbnail and print renderer. */
function runsToHtml(runs: Run[], palette: Record<string, string>, ink: string, mode: MarkupMode = "view", editing = false): string {
  const parts: string[] = [];
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (run.link === undefined) { parts.push(runHtml(run, palette, ink, editing)); continue; }
    // One link may span several runs (a subscript or bold inside its text); wrap the whole group in a single anchor.
    let end = i;
    while (end + 1 < runs.length && runs[end + 1]!.link === run.link) end++;
    const inner = runs.slice(i, end + 1).map((r) => runHtml(r, palette, ink, editing)).join("");
    parts.push(linkAnchor(run, inner, mode, palette, ink));
    i = end;
  }
  return parts.join("");
}

/**
 * Slot markup to HTML. `mode` decides how a link behaves (follow, inert,
 * print anchor); `editing` is the focused slot showing its raw source: math
 * stays `$...$` and `\$` stays literal until the slot is rendered again.
 */
export function markupToHtml(source: string, palette: Record<string, string> = {}, ink = "#000000", mode: MarkupMode = "view", editing = false): string {
  const paragraphs = parseParagraphs(source);
  if (!paragraphs.some((p) => p.kind)) {
    if (source.split("\n").some((line) => /^\\(?:- |\d+\. )/.test(line))) return paragraphs.map((p, index) => `<div data-paragraph=""${/^\\(?:- |\d+\. )/.test(source.split("\n")[index] ?? "") ? ' data-literal=""' : ""}>${runsToHtml(p.runs, palette, ink, mode, editing) || "<br>"}</div>`).join("");
    return runsToHtml(parseMarkup(source), palette, ink, mode, editing);
  }
  return paragraphs.map((p) => {
    const marker = p.kind ? ` data-list="${p.kind}" data-level="${p.level}" data-marker="${p.marker}"` : "";
    const first = p.runs[0];
    const color = first?.color ? cssColor(first.color, palette, ink) : "currentColor";
    const css = p.kind ? ` style="--list-marker-color:${color};--list-marker-size:${first?.size ? `${first.size}pt` : "1em"}"` : "";
    return `<div data-paragraph=""${marker}${css}>${runsToHtml(p.runs, palette, ink, mode, editing) || "<br>"}</div>`;
  }).join("");
}

/** Walk browser HTML without admitting pasted arbitrary styles as pack attributes. */
function walk(node: Node, state: Omit<Run, "text">, out: Run[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? "").replace(/\u200b/g, "").replace(/\n/g, node.parentElement?.closest('[data-paragraph]') ? "\u2028" : "\n");
    if (text) out.push({ ...state, text });
    return;
  }
  if (!(node instanceof HTMLElement)) return;
  const tag = node.tagName;
  if (tag === "BR") return void out.push({ ...state, text: node.parentElement?.closest('[data-paragraph]') ? "\u2028" : "\n" });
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
    link: source.linkTarget ?? state.link,
  };
  // A drawn formula is read back as its source, never as the letters it is drawn with.
  if (source.mathSource) {
    const mark = source.mathSource.startsWith("$$") ? 2 : 1;
    return void out.push({ ...next, text: source.mathSource.slice(mark, -mark), math: mark === 2 ? "display" : "inline" });
  }
  const block = (tag === "DIV" || tag === "P") && out.length > 0 && !out[out.length - 1]!.text.endsWith("\n");
  if (block) out.push({ ...state, text: "\n" });
  node.childNodes.forEach((child) => walk(child, next, out));
}

/** Convert an edited slot to its JSON string. */
export function domToMarkup(element: HTMLElement): string {
  const paragraphs = [...element.children].filter((child) => child instanceof HTMLElement && child.hasAttribute("data-paragraph"));
  if (paragraphs.length) return paragraphs.map((child) => {
    const runs: Run[] = [];
    if (!(child.childNodes.length === 1 && child.firstChild instanceof HTMLBRElement)) child.childNodes.forEach((node) => walk(node, { bold: false, script: "none" }, runs));
    const kind = child.getAttribute("data-list");
    const level = Number(child.getAttribute("data-level"));
    const prefix = kind && level >= 1 && level <= 3 ? `${"  ".repeat(level - 1)}${kind === "bullet" ? "- " : "1. "}` : "";
    const content = serializeMarkup(runs);
    return prefix + (kind ? content : child.hasAttribute('data-literal') && /^(?:- |\d+\. )/.test(content) ? `\\${content}` : content);
  }).join("\n");
  const runs: Run[] = [];
  element.childNodes.forEach((child) => walk(child, { bold: false, script: "none" }, runs));
  const content = serializeMarkup(runs).replace(/\n$/, "");
  return element.hasAttribute('data-list-literal') && /^(?:- |\d+\. )/.test(content) ? `\\${content}` : content;
}

/** Insert a copied Folio HTML fragment as sanitized inline runs. */
export function pasteMarkup(html: string, palette: Record<string, string>): boolean {
  if (!/data-run-|<(?:b|strong|i|em|u|s|strike|sub|sup)\b/i.test(html)) return false;
  const holder = document.createElement("div");
  holder.innerHTML = html;
  document.execCommand("insertHTML", false, markupToHtml(domToMarkup(holder), palette, undefined, "edit", true));
  return true;
}

/** How many characters stand before a place in a slot. Outside paragraphs a line just begun is an element of the browser's, not yet a character: it counts as the line break it will be. */
function offset(root: HTMLElement, node: Node, pos: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, pos);
  if (root.querySelector("[data-paragraph]")) return range.toString().length;
  const runs: Run[] = [];
  range.cloneContents().childNodes.forEach((child) => walk(child, { bold: false, script: "none" }, runs));
  return runs.reduce((sum, run) => sum + run.text.length, 0);
}

/** Give a slot being typed in the nodes its markup makes, so an offset means the same place in both; the selection is the caller's to put back. */
export function settle(root: HTMLElement, palette: Record<string, string>): void {
  if (!root.querySelector("[data-paragraph]") && root.querySelector("div, p, br")) root.innerHTML = markupToHtml(domToMarkup(root), palette, undefined, "edit", true);
}

export function restore(root: HTMLElement, from: number, to: number): void {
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

/** The caret's character offset in one editable slot, when it stands there with nothing selected. */
export function caretOffset(root: HTMLElement): number | null {
  const sel = getSelection();
  return sel?.isCollapsed && sel.anchorNode && root.contains(sel.anchorNode) ? offset(root, sel.anchorNode, sel.anchorOffset) : null;
}

/** How many characters a slot holds, as offsets count them. */
export const textLength = (root: HTMLElement): number => offset(root, root, root.childNodes.length);

/**
 * Where the selection of a text as it is shown will be once the text is its
 * editing markup, a formula being its source and `$` being `\\$` there. An end
 * inside a drawn formula takes all of it.
 */
export function editedOffsets(root: HTMLElement): [number, number] | null {
  const sel = getSelection();
  if (!sel?.rangeCount || !root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return null;
  const selected = sel.getRangeAt(0);
  const count = (node: Node, pos: number, end: boolean): number => {
    const range = document.createRange();
    range.selectNodeContents(root);
    const formula = (node instanceof Element ? node : node.parentElement)?.closest("[data-math-source]");
    if (!formula) range.setEnd(node, pos);
    else if (end) range.setEndAfter(formula);
    else range.setEndBefore(formula);
    const holder = document.createElement("div");
    holder.append(range.cloneContents());
    const formulas = [...holder.querySelectorAll<HTMLElement>("[data-math-source]")].map((el) => (el.replaceChildren(), el));
    const literal = (holder.textContent!.match(/\$/g) ?? []).length;
    formulas.forEach((el) => el.replaceWith(el.dataset.mathSource!));
    return holder.textContent!.length + literal;
  };
  return [count(selected.startContainer, selected.startOffset, false), count(selected.endContainer, selected.endOffset, !selected.collapsed)];
}

/** Whether a slot shows just this markup. */
export function shows(root: HTMLElement, html: string): boolean {
  const next = document.createElement("div");
  next.innerHTML = html;
  return next.innerHTML === root.innerHTML;
}

/** Put markup into a slot unless it already shows it: replacing the nodes under a press loses the caret it is setting. */
export function show(root: HTMLElement, html: string): boolean {
  if (shows(root, html)) return false;
  root.innerHTML = html;
  return true;
}

/** The link target of the whole current selection, or undefined when the runs do not all share it. */
export function selectedLink(root: HTMLElement): string | undefined {
  const offsets = selectedOffsets(root);
  if (!offsets) return undefined;
  const source = domToMarkup(root);
  const runs = root.querySelector("[data-paragraph]") ? parseParagraphs(source).flatMap((p) => p.runs) : parseMarkup(source);
  const selected = runsIn(runs, ...offsets);
  const first = selected[0]?.link;
  return selected.length > 0 && selected.every((run) => run.link === first) ? first : undefined;
}

/** Apply one character style to a markup string from one shown character to another, returning the new markup. */
export function applyStyleToMarkup(source: string, change: Partial<Run>, offsets: [number, number], paragraphs: boolean): string {
  if (!paragraphs) return serializeMarkup(changeRuns(parseMarkup(source), change, offsets, 0));
  let cursor = 0;
  return parseParagraphs(source).map((paragraph, index) => {
    const runs = changeRuns(paragraph.runs, change, offsets, cursor);
    cursor += paragraph.runs.reduce((sum, run) => sum + shownLength(run), 0);
    const prefix = paragraph.kind ? `${"  ".repeat(paragraph.level - 1)}${paragraph.kind === "bullet" ? "- " : "1. "}` : "";
    const content = serializeMarkup(runs);
    return prefix + (!paragraph.kind && /^\\(?:- |\d+\. )/.test(source.split("\n")[index] ?? "") ? `\\${content}` : content);
  }).join("\n");
}

/** Apply one character style to the current selection and keep the range selected. A change that alters nothing leaves the slot's nodes alone: replacing them would end a text being composed (IME). */
export function styleSelection(root: HTMLElement, change: Partial<Run>, palette: Record<string, string> = {}): boolean {
  const offsets = selectedOffsets(root);
  if (!offsets) return false;
  const source = domToMarkup(root);
  const next = applyStyleToMarkup(source, change, offsets, root.querySelector("[data-paragraph]") !== null);
  if (next !== source) root.innerHTML = markupToHtml(next, palette, undefined, "edit", true);
  restore(root, ...offsets);
  if (next !== source) root.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

/** How many characters a run takes in a text being edited: a formula shows its delimiters, a line break inside a list item is no character. */
export const shownLength = (run: Run): number => (run.math ? run.text.length + (run.math === "display" ? 4 : 2) : run.text.replace(/\u2028/g, "").length);

/** The runs that hold any of the characters from one offset to another. */
export function runsIn(runs: Run[], from: number, to: number): Run[] {
  let cursor = 0;
  return runs.filter((run) => {
    const start = cursor;
    cursor += shownLength(run);
    return start < to && cursor > from;
  });
}

/** Where a run's text is cut for a number of its shown characters. */
function cutAt(text: string, shown: number): number {
  let index = 0;
  for (let left = shown; index < text.length && (left > 0 || text[index] === "\u2028"); index++) if (text[index] !== "\u2028") left--;
  return index;
}

function changeRuns(runs: Run[], change: Partial<Run>, offsets: [number, number], origin: number): Run[] {
  const next: Run[] = [];
  let cursor = origin;
  for (const run of runs) {
    const length = shownLength(run);
    const [from, to] = [Math.max(0, offsets[0] - cursor), Math.min(length, offsets[1] - cursor)];
    cursor += length;
    // A formula has one look: part of it selected is all of it.
    if (run.math) { next.push(to > from ? { ...run, ...change } : run); continue; }
    const start = from >= length ? run.text.length : from && cutAt(run.text, from);
    const end = to >= length ? run.text.length : to > 0 ? cutAt(run.text, to) : to;
    if (start > 0) next.push({ ...run, text: run.text.slice(0, start) });
    if (end > start) next.push({ ...run, ...change, text: run.text.slice(start, end) });
    if (end < run.text.length) next.push({ ...run, text: run.text.slice(Math.max(start, end)) });
  }
  return next;
}
