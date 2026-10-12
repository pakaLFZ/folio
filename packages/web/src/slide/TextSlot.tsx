/**
 * One text slot: positioned at its box in pt, styled by its role, measured after
 * every layout, and editable in place in edit mode. The font size never changes.
 */
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent, type MouseEvent, type RefObject } from "react";
import { fontFamilyOf, lineLimitOf, linePitch, placeholderOf, type Box, type ResolvedTextSlot } from "@folio/core";
import { useSlideEnv } from "./env";
import { domToMarkup, markupToHtml } from "./markupDom";
import { measureText, PX_PER_PT } from "./measure";

const JUSTIFY: Record<string, CSSProperties["justifyContent"]> = { top: "flex-start", middle: "center", bottom: "flex-end" };

/**
 * The CSS of a text style.
 *
 * @param text - the resolved slot.
 * @param family - the CSS family list.
 * @param ink - the background's ink, used when the role names no colour.
 * @returns inline styles for the text element.
 */
function textStyle(text: ResolvedTextSlot, family: string, ink: string): CSSProperties {
  const s = text.style;
  return {
    fontFamily: family,
    fontSize: `${s.size}pt`,
    fontWeight: s.weight,
    fontStyle: s.italic ? "italic" : "normal",
    lineHeight: `${linePitch(s)}pt`,
    textAlign: s.align,
    textAlignLast: s.align === "justify" ? "left" : undefined,
    textTransform: s.transform === "uppercase" ? "uppercase" : "none",
    color: s.color ?? ink,
    whiteSpace: s.wrap ? "pre-wrap" : "pre",
  };
}

/**
 * Render a text slot.
 *
 * @param props.text - the slot with its resolved style and limit.
 * @param props.value - the markup string, or null for an empty slot.
 * @param props.ink - the background variant's ink colour.
 * @param props.box - the box as laid out: the declared one, or the flowed one
 *   of a slot placed `below` another (its height may be zero or less).
 * @param props.onReach - told how far the text reaches below the box top, in
 *   pt, when another slot sits below this one.
 */
export function TextSlot({ text: declared, value, ink, box, onReach }: { text: ResolvedTextSlot; value: string | null; ink: string; box: Box; onReach?: (pt: number) => void }) {
  const env = useSlideEnv();
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [x, y, w, h] = box;
  const text = { ...declared, lineLimit: lineLimitOf(declared.slot, declared.style, Math.max(0, h)) };
  const edit = useSlotEditing(text, value ?? "", textRef, boxRef, declared.slot.below ? h : undefined, onReach);
  const over = env.overflow[text.name];
  const squeezed = !!declared.slot.below && h <= 0;
  const overflowing = squeezed || (!!over && (over.lines > text.lineLimit || (!text.style.wrap && over.overPt > 0.5)));
  const overflow = !overflowing ? undefined : squeezed ? "flow" : over!.lines > text.lineLimit ? "lines" : "width";
  const sample = env.mode === "edit" || env.mode === "thumb" ? placeholderOf(text.name, text.slot) : undefined;
  const outline = env.mode === "print" || env.mode === "thumb" || env.mode === "view" ? undefined : overflowing ? "1px solid var(--color-danger)" : env.selectedSlot === text.name ? "1px solid rgb(0 0 0 / 0.35)" : env.mode === "edit" ? "1px dashed rgb(0 0 0 / 0.14)" : undefined;
  return (
    <div ref={boxRef} className="folio-slot" data-slot={text.name} data-overflow={overflow} style={{ left: `${x}pt`, top: `${y}pt`, width: `${w}pt`, height: `${Math.max(0, h)}pt`, justifyContent: JUSTIFY[text.style.anchor], outline, outlineOffset: 2 }} onMouseDown={env.mode === "edit" ? (e) => e.target === boxRef.current && caretAtStart(e, textRef.current) : undefined}>
      <div ref={textRef} className="folio-text" data-placeholder={sample} style={{ ...textStyle(text, fontFamilyOf(env.pack, text.style), ink), minHeight: sample ? `${linePitch(text.style)}pt` : undefined }} contentEditable={env.mode === "edit"} suppressContentEditableWarning spellCheck={false} {...edit} />
    </div>
  );
}

/**
 * Measuring and in-place editing of one text slot.
 *
 * @param text - the slot.
 * @param shown - the stored markup.
 * @param textRef - the editable element; `boxRef` the slot box.
 * @param flowedPt - the laid-out height of a slot placed `below` another, sent with the measurement.
 * @param onReach - told the bottom of the last line, in pt below the box top (0 when empty).
 * @returns the event handlers for the editable element. While it has focus,
 *   the DOM is the user's and is not overwritten by a re-render.
 */
function useSlotEditing(text: ResolvedTextSlot, shown: string, textRef: RefObject<HTMLDivElement | null>, boxRef: RefObject<HTMLDivElement | null>, flowedPt?: number, onReach?: (pt: number) => void) {
  const env = useSlideEnv();
  const [editing, setEditing] = useState(false);
  const measure = () => {
    const el = textRef.current;
    markEmpty(el);
    if (!boxRef.current || !el) return;
    const m = measureText(text.name, el, boxRef.current, linePitch(text.style));
    env.onSlotMeasured?.(flowedPt === undefined ? m : { ...m, boxPt: flowedPt });
    onReach?.(el.hasAttribute("data-empty") ? 0 : (el.offsetTop + el.offsetHeight) / PX_PER_PT);
  };
  useLayoutEffect(() => {
    if (!editing && textRef.current) textRef.current.innerHTML = markupToHtml(shown);
    measure();
  });
  const onBlur = () => {
    setEditing(false);
    env.onEditing?.(null);
    const next = textRef.current ? domToMarkup(textRef.current) : shown;
    if (next !== shown) env.onCommit?.(text.name, next);
  };
  const onFocus = () => {
    setEditing(true);
    env.onEditing?.(text.name);
    env.onSelectSlot?.(text.name);
  };
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const plain = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text.style.wrap ? plain : plain.replace(/\s*\n\s*/g, " "));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => slotKey(e, text, shown, textRef.current, env.overflow[text.name]?.lines ?? 0);
  return { onFocus, onBlur, onInput: measure, onPaste, onKeyDown };
}

/**
 * Mark the editable element empty, so the stylesheet shows its placeholder.
 * Only the attribute changes: the placeholder is drawn by CSS, never typed
 * into the DOM, so it is never measured, saved or sent.
 */
function markEmpty(el: HTMLDivElement | null): void {
  el?.toggleAttribute("data-empty", !el.textContent?.replace(/​/g, ""));
}

/**
 * A press on an empty slot's box, outside its one line of text, puts the caret
 * at the start of the slot, as clicking a placeholder does in PowerPoint.
 */
function caretAtStart(e: MouseEvent<HTMLDivElement>, el: HTMLDivElement | null): void {
  if (!el?.hasAttribute("data-empty")) return;
  e.preventDefault();
  el.focus();
  getSelection()?.collapse(el, 0);
}

/**
 * Keys inside an edited slot: Escape reverts, Ctrl+S saves, Ctrl+= and
 * Ctrl+Shift+= toggle sub- and superscript, Enter is refused in a one-line
 * slot, and an enforced slot refuses typing past its limit.
 */
function slotKey(e: KeyboardEvent<HTMLDivElement>, text: ResolvedTextSlot, shown: string, el: HTMLDivElement | null, lines: number): void {
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === "Escape") {
    if (el) el.innerHTML = markupToHtml(shown);
    el?.blur();
  } else if (mod && e.key.toLowerCase() === "s") {
    e.preventDefault();
    el?.blur();
  } else if (mod && (e.key === "=" || e.key === "+")) {
    e.preventDefault();
    toggleScript(e.shiftKey ? "SUP" : "SUB");
  } else if (!text.style.wrap && e.key === "Enter") e.preventDefault();
  else if (text.slot.enforce && e.key.length === 1 && lines >= text.lineLimit && atLimit(el, text)) e.preventDefault();
}

/**
 * Toggle subscript or superscript. With a selection, the selection is wrapped
 * or unwrapped; with only a caret inside a sub or sup, the caret steps out of
 * it, so the next characters are typed on the baseline.
 *
 * @param tag - `SUB` or `SUP`.
 */
function toggleScript(tag: "SUB" | "SUP"): void {
  const sel = getSelection();
  const node = sel?.anchorNode;
  const inside = node && (node instanceof Element ? node : node.parentElement)?.closest(tag.toLowerCase());
  if (sel && sel.isCollapsed && inside) {
    const after = document.createTextNode("\u200b");
    inside.after(after);
    sel.collapse(after, 1);
    return;
  }
  document.execCommand(tag === "SUP" ? "superscript" : "subscript");
}

/**
 * Whether typing one more character could add a line to an enforced slot.
 *
 * @returns true when the slot already fills its last allowed line.
 */
function atLimit(el: HTMLDivElement | null, text: ResolvedTextSlot): boolean {
  if (!el) return false;
  return el.offsetHeight / (4 / 3) >= text.lineLimit * linePitch(text.style) - 0.5;
}
