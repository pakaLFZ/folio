/**
 * One table cell's text. A cell of a table typed into in Edit mode
 * (spec/slides/tables.md, "Editing cells") takes typing in place as a text
 * slot does: its raw markup while focused, saved on blur, Tab or Ctrl+S as
 * that cell alone; Tab and Shift+Tab move between cells, Escape reverts.
 */
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { useSlideEnv } from "./env";
import { domToMarkup, markupToHtml } from "./markupDom";
import { toggleScript } from "./TextSlot";

interface CellProps {
  slot: string;
  /** The body row, 0-based, or -1 for the header. */
  row: number;
  col: number;
  source: string;
  pitch: number;
  ink: string;
  editable: boolean;
}

/** A cell's text: drawn markup, or an editable one when its table is typed into. */
export function TableCell(props: CellProps) {
  const env = useSlideEnv();
  if (props.editable) return <EditableCell {...props} />;
  return <div className="folio-text folio-cell" style={{ lineHeight: `${props.pitch}pt` }} dangerouslySetInnerHTML={{ __html: markupToHtml(props.source, env.pack.colors, props.ink, env.mode) }} />;
}

function EditableCell({ slot, row, col, source, pitch, ink }: CellProps) {
  const env = useSlideEnv();
  const ref = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  useLayoutEffect(() => {
    if (!editing && ref.current) ref.current.innerHTML = markupToHtml(source, env.pack.colors, ink, env.mode);
  });
  const onFocus = () => {
    if (!editing && ref.current) ref.current.innerHTML = markupToHtml(source, env.pack.colors, ink, env.mode, true);
    setEditing(true);
    env.onEditing?.(slot);
    env.onSelectSlot?.(slot);
  };
  const onBlur = () => {
    setEditing(false);
    env.onEditing?.(null);
    const next = ref.current ? domToMarkup(ref.current) : source;
    if (next !== source) env.onCommitCell?.(slot, row, col, next);
  };
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s*\n\s*/g, " "));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => ref.current && cellKey(e, ref.current, slot, source, env.pack.colors, env.onHistory);
  return <div ref={ref} className="folio-text folio-cell" data-cell={`${row},${col}`} style={{ lineHeight: `${pitch}pt` }} contentEditable suppressContentEditableWarning spellCheck={false} onFocus={onFocus} onBlur={onBlur} onPaste={onPaste} onKeyDown={onKeyDown} />;
}

/**
 * Keys inside an edited cell: Tab and Shift+Tab move, Escape reverts, Ctrl+S
 * saves, Ctrl+B bolds, Ctrl+= and Ctrl+Shift+= toggle sub- and superscript,
 * Ctrl+Z with nothing typed steps the deck's history, Enter is refused.
 */
function cellKey(e: KeyboardEvent<HTMLDivElement>, el: HTMLDivElement, slot: string, source: string, palette: Record<string, string>, onHistory?: (slot: string, direction: "undo" | "redo") => void): void {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (e.key === "Tab") {
    e.preventDefault();
    stepCell(el, e.shiftKey ? -1 : 1);
  } else if (e.key === "Escape") {
    el.innerHTML = markupToHtml(source, palette, undefined, "edit", true);
    el.blur();
  } else if (mod && (key === "z" || key === "y") && domToMarkup(el) === source) {
    e.preventDefault();
    el.blur();
    onHistory?.(slot, key === "y" || e.shiftKey ? "redo" : "undo");
  } else if (mod && key === "s") {
    e.preventDefault();
    el.blur();
  } else if (mod && (e.key === "=" || e.key === "+")) {
    e.preventDefault();
    toggleScript(e.shiftKey ? "SUP" : "SUB");
  } else if (mod && key === "b") {
    e.preventDefault();
    document.execCommand("bold");
  } else if ((mod && (key === "i" || key === "u")) || e.key === "Enter") e.preventDefault();
}

/** Focus the next (or previous) editable cell of the same table, in reading order, with its text selected. */
function stepCell(el: HTMLDivElement, direction: 1 | -1): void {
  const cells = Array.from(el.closest("table")?.querySelectorAll<HTMLElement>('.folio-cell[contenteditable="true"]') ?? []);
  const next = cells[cells.indexOf(el) + direction];
  if (!next) return;
  next.focus();
  getSelection()?.selectAllChildren(next);
}
