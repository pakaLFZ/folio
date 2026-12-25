/**
 * What a copied element looks like to every other program, and what a paste from one looks like to the editor (spec/live/clipboard.md). The clipboard's own formats carry it: a picture as `image/png`, words, tables and pictures as ordinary `text/html`. Each item sits in an element whose `data-clip` attribute adds, as JSON, what plain HTML cannot say; a program that does not know the attribute ignores it.
 *
 * Mathematics stays as `$...$` inside `<span data-math>`, so a literal dollar sign is never taken for it.
 */
import { cssColor, doiIn, parseLinkTarget, parseParagraphs, serializeMarkup, type Paragraph, type Run } from "@folio/core";

/** The JSON in `data-clip`. `w` and `h` are the item's size where it came from, in CSS pixels; fields folio does not know are kept with a picture. */
export interface ClipNote {
  clip: 1;
  from: string;
  kind: "text" | "table" | "picture" | "paper";
  /** Which copy this is, so the program that made it knows its own. */
  id?: string;
  title?: string;
  w?: number;
  h?: number;
  /** The paper: `doi:...` or `arxiv:...`. */
  cite?: string;
  [more: string]: unknown;
}

export type Clip =
  | { kind: "text"; note: ClipNote | null; markup: string }
  | { kind: "table"; note: ClipNote | null; columns: string[]; rows: string[][] }
  | { kind: "picture"; note: ClipNote; src: string }
  | { kind: "paper"; note: ClipNote; doi: string };

export const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const clipHtml = (note: ClipNote, inner: string) => `<div data-clip="${escapeHtml(JSON.stringify(note))}">${inner}</div>`;
export const pictureHtml = (src: string, w: number, h: number, title: string) => `<img src="${escapeHtml(src)}" width="${Math.round(w)}" height="${Math.round(h)}" alt="${escapeHtml(title)}">`;

function runHtml(run: Run, palette: Record<string, string>, ink: string): string {
  if (run.math) {
    const mark = run.math === "display" ? "$$" : "$";
    return `<span data-math="">${escapeHtml(`${mark}${run.text}${mark}`)}</span>`;
  }
  let html = escapeHtml(run.text.replace(/\\\$/g, "$")).replace(/\u2028/g, "<br>");
  for (const [on, tag] of [[run.script === "sub", "sub"], [run.script === "sup", "sup"], [run.bold, "b"], [run.italic, "i"], [run.underline, "u"], [run.strike, "s"]] as const) if (on) html = `<${tag}>${html}</${tag}>`;
  const style = [run.color && `color:${cssColor(run.color, palette, ink)}`, run.highlight && `background-color:${cssColor(run.highlight, palette, ink)}`, run.size && `font-size:${run.size}pt`].filter(Boolean).join(";");
  if (style) html = `<span style="${style}">${html}</span>`;
  const target = parseLinkTarget(run.link ?? "");
  return target?.kind === "url" ? `<a href="${escapeHtml(target.href)}">${html}</a>` : html;
}

const inlineHtml = (runs: Run[], palette: Record<string, string>, ink: string) => runs.map((run) => runHtml(run, palette, ink)).join("");

/** A run of list lines from `at` whose level is at least `level`, as one nested list. */
function listHtml(lines: Paragraph[], at: number, level: number, line: (p: Paragraph) => string): { html: string; next: number } {
  const tag = lines[at]!.kind === "number" ? "ol" : "ul";
  let html = `<${tag}>`;
  let i = at;
  while (i < lines.length && lines[i]!.kind && lines[i]!.level >= level) {
    if (lines[i]!.level === level && (lines[i]!.kind === "number" ? "ol" : "ul") !== tag) break;
    let inner = lines[i]!.level === level ? line(lines[i++]!) : "";
    if (i < lines.length && lines[i]!.kind && lines[i]!.level > level) {
      const nested = listHtml(lines, i, lines[i]!.level, line);
      inner += nested.html;
      i = nested.next;
    }
    html += `<li>${inner}</li>`;
  }
  return { html: `${html}</${tag}>`, next: i };
}

/** Slot markup as plain HTML any program reads: paragraphs, lists, character styles and web links. */
export function markupHtml(source: string, palette: Record<string, string> = {}, ink = "#000000"): string {
  const lines = parseParagraphs(source);
  const line = (p: Paragraph) => inlineHtml(p.runs, palette, ink);
  let html = "";
  for (let i = 0; i < lines.length; ) {
    if (lines[i]!.kind) {
      const list = listHtml(lines, i, lines[i]!.level, line);
      html += list.html;
      i = list.next;
    } else html += `<p>${line(lines[i++]!) || "<br>"}</p>`;
  }
  return html;
}

export function tableHtml(columns: string[], rows: string[][], palette: Record<string, string> = {}): string {
  const cell = (source: string) => parseParagraphs(source).map((p) => inlineHtml(p.runs, palette, "#000000")).join("<br>");
  const body = rows.map((row) => `<tr>${row.map((c) => `<td>${cell(c)}</td>`).join("")}</tr>`).join("");
  return `<table><thead><tr>${columns.map((c) => `<th>${cell(c)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>`;
}

type State = Omit<Run, "text">;
const BLOCKS = /^(P|DIV|H[1-6]|UL|OL|LI|PRE|BLOCKQUOTE|TABLE|TR|SECTION|ARTICLE|FIGURE)$/;

/** The runs of one node's words. */
function runsOf(node: Node, state: State, out: Run[], keepSpace = false): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const words = (node.textContent ?? "").replace(/\u200b/g, "");
    const text = (keepSpace ? words : words.replace(/[ \t\r\n]+/g, " ")).replace(/\$/g, "\\$");
    if (text) out.push({ ...state, text });
    return;
  }
  if (!(node instanceof Element) || /^(IMG|SCRIPT|STYLE)$/.test(node.tagName)) return;
  const tag = node.tagName;
  if (tag === "BR") return void out.push({ ...state, text: "\n" });
  if (node.hasAttribute("data-math")) {
    const math = /^(\$\$?)([\s\S]+?)\1$/.exec(node.textContent ?? "");
    if (math) return void out.push({ ...state, text: math[2]!, math: math[1] === "$$" ? "display" : "inline" });
  }
  const href = tag === "A" ? (node.getAttribute("href") ?? "") : "";
  const next: State = {
    ...state,
    bold: state.bold || tag === "B" || tag === "STRONG",
    script: tag === "SUB" ? "sub" : tag === "SUP" ? "sup" : state.script,
    ...(tag === "I" || tag === "EM" ? { italic: true } : {}),
    ...(tag === "U" ? { underline: true } : {}),
    ...(tag === "S" || tag === "DEL" || tag === "STRIKE" ? { strike: true } : {}),
    ...(/^https?:/i.test(href) ? { link: href.replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/\s/g, "%20") } : {}),
  };
  for (const child of node.childNodes) runsOf(child, next, out, keepSpace);
}

const PLAIN: State = { bold: false, script: "none" };

/** Runs as one line of markup: spaces at its ends dropped, and square brackets out of links, whose text may hold none. */
function lineOf(runs: Run[]): string {
  const clean = runs.map((run) => (run.link === undefined ? run : { ...run, text: run.text.replace(/[[\]]/g, "") }));
  return serializeMarkup(clean).replace(/^[ \n]+|[ \n]+$/g, "");
}

function listLines(list: Element, level: number): string[] {
  const lines: string[] = [];
  for (const item of list.children) {
    if (/^(UL|OL)$/.test(item.tagName)) lines.push(...listLines(item, level + 1));
    if (item.tagName !== "LI") continue;
    const own: Run[] = [];
    const inner: string[] = [];
    for (const child of item.childNodes) {
      if (child instanceof Element && /^(UL|OL)$/.test(child.tagName)) inner.push(...listLines(child, level + 1));
      else runsOf(child, PLAIN, own);
    }
    const indent = "  ".repeat(Math.min(level, 3) - 1);
    lines.push(`${indent}${list.tagName === "OL" ? "1. " : "- "}${lineOf(own).replace(/\n/g, " ")}`, ...inner);
  }
  return lines;
}

/** The slot markup of pasted words: paragraphs, lists (three levels), links and character styles; a heading is a bold line. */
export function htmlMarkup(root: Element): string {
  const lines: string[] = [];
  let runs: Run[] = [];
  const flush = () => {
    const line = lineOf(runs);
    if (line) lines.push(line);
    runs = [];
  };
  for (const node of root.childNodes) {
    if (!(node instanceof Element) || !BLOCKS.test(node.tagName)) {
      runsOf(node, PLAIN, runs);
      continue;
    }
    flush();
    if (/^H[1-6]$/.test(node.tagName)) runsOf(node, { ...PLAIN, bold: true }, runs);
    else if (/^(UL|OL)$/.test(node.tagName)) lines.push(...listLines(node, 1));
    else if (node.tagName === "PRE") runsOf(node, PLAIN, runs, true);
    else {
      const inner = htmlMarkup(node);
      if (inner) lines.push(inner);
    }
    flush();
  }
  flush();
  return lines.join("\n");
}

function tableOf(table: HTMLTableElement, note: ClipNote | null): Clip | null {
  const rows: string[][] = [];
  for (const row of table.rows) {
    const cells: string[] = [];
    for (const cell of row.cells) {
      const runs: Run[] = [];
      const header = cell.tagName === "TH";
      for (const child of cell.childNodes) runsOf(child, PLAIN, runs);
      cells.push(lineOf(header ? runs.map((run) => ({ ...run, bold: false })) : runs).replace(/\n/g, " "), ...Array<string>(Math.max(0, cell.colSpan - 1)).fill(""));
    }
    rows.push(cells);
  }
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (!rows.length || !width) return null;
  const even = rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
  return { kind: "table", note, columns: even[0]!, rows: even.slice(1) };
}

function noteOf(element: Element): ClipNote | null {
  try {
    const note = JSON.parse(element.getAttribute("data-clip") ?? "null") as ClipNote | null;
    return note?.clip === 1 ? note : null;
  } catch {
    return null;
  }
}

const parsed = (html: string) => new DOMParser().parseFromString(html, "text/html");

/** The `id` of the copy a clipboard's HTML holds, if a program that writes `data-clip` made it. */
export function copyIdIn(html: string): string | null {
  if (!html.includes("data-clip")) return null;
  const first = parsed(html).querySelector("[data-clip]");
  return (first && noteOf(first)?.id) ?? null;
}

/** The items a program that writes `data-clip` put on the clipboard, in order; empty for any other HTML. */
export function clipsIn(html: string): Clip[] {
  if (!html.includes("data-clip")) return [];
  return [...parsed(html).querySelectorAll("[data-clip]")].flatMap((element): Clip[] => {
    const note = noteOf(element);
    if (!note) return [];
    const doi = note.kind === "paper" && note.cite ? doiIn(note.cite) : null;
    if (doi) return [{ kind: "paper", note, doi }];
    const table = note.kind === "table" ? element.querySelector("table") : null;
    const read = table ? tableOf(table, note) : null;
    if (read) return [read];
    const src = note.kind === "picture" ? element.querySelector("img")?.getAttribute("src") : null;
    if (src) return [{ kind: "picture", note, src }];
    const markup = htmlMarkup(element);
    return markup ? [{ kind: "text", note, markup }] : [];
  });
}

/** The words another program copied as markup, for a paste inside a text; null when it copied anything else. */
export function copiedWords(html: string): string | null {
  const clips = clipsIn(html);
  const words = clips.flatMap((clip) => (clip.kind === "text" ? [clip.markup] : []));
  return words.length && words.length === clips.length ? words.join("\n") : null;
}

/** A table copied from any other program, when the clipboard's HTML holds one table and no words beside it. */
export function loneTable(html: string): Clip | null {
  if (!/<table/i.test(html)) return null;
  const body = parsed(html).body;
  const tables = body.querySelectorAll("table");
  if (tables.length !== 1) return null;
  const clip = tableOf(tables[0]!, null);
  tables[0]!.remove();
  body.querySelectorAll("style, script").forEach((extra) => extra.remove());
  return body.textContent?.trim() ? null : clip;
}
