/**
 * A code block's content: highlighted lines, whitespace kept, never wrapped,
 * with an optional gutter of line numbers. In Edit mode a click opens a plain
 * monospace text area over it; leaving saves, Escape reverts, Tab indents by
 * two spaces. The language stays as the slide gave it.
 */
import { useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { codeValue, fontFamilyOf, linePitch, refinedBlockStyle, type ResolvedBlock } from "@folio/core";
import { useSlideEnv } from "./env";
import { highlightLines } from "./highlight";
import { PX_PER_PT } from "./measure";

/**
 * Measure rendered code.
 *
 * @param el - the code block's content element.
 * @returns its height in pt, and each line (1-based) whose text runs past the code column, by how many pt.
 */
export function measureCode(el: HTMLElement): { heightPt: number; wide: { line: number; overPt: number }[] } {
  const column = el.querySelector<HTMLElement>("[data-code-column]");
  const width = column?.clientWidth ?? 0;
  const wide: { line: number; overPt: number }[] = [];
  el.querySelectorAll<HTMLElement>("[data-code-line] > span").forEach((span, i) => {
    const over = (span.offsetWidth - width) / PX_PER_PT;
    if (over > 0.5) wide.push({ line: i + 1, overPt: Math.round(over * 10) / 10 });
  });
  return { heightPt: el.offsetHeight / PX_PER_PT, wide };
}

/** The code's text style as CSS: the block's font, size and pitch, whitespace kept, the syntax colours as variables. */
function codeCss(block: ResolvedBlock, family: string): CSSProperties {
  const s = block.textStyle;
  const vars = Object.fromEntries(Object.entries(block.syntax).map(([token, color]) => [`--syntax-${token}`, color]));
  return { ...vars, fontFamily: family, fontSize: `${s.size}pt`, fontWeight: s.weight, lineHeight: `${linePitch(s)}pt`, color: s.color ?? undefined, whiteSpace: "pre", tabSize: 4, display: "flex", gap: `${s.size}pt`, flexShrink: 0 } as CSSProperties;
}

/** Render a code block's content, or its text area while it is being edited. */
export function CodeBlock({ name, block, value, contentRef }: { name: string; block: ResolvedBlock; value: unknown; contentRef: RefObject<HTMLDivElement | null> }) {
  const env = useSlideEnv();
  const [draft, setDraft] = useState<string | null>(null);
  const family = fontFamilyOf(env.pack, block.textStyle);
  const css = codeCss(block, family);
  const pitch = `${linePitch(block.textStyle)}pt`;
  const lines = highlightLines(block.content ?? "", block.language);
  const save = () => {
    if (draft === null) return;
    setDraft(null);
    env.onEditing?.(null);
    if (draft === (block.content ?? "")) return;
    const named = value && typeof value === "object" ? (value as { language?: ResolvedBlock["language"] }).language : undefined;
    env.onCommit?.(name, draft === "" ? null : codeValue(draft, named, refinedBlockStyle(env.pack, { style: block.styleName }).style.language));
  };
  const open = () => env.mode === "edit" && draft === null && (setDraft(block.content ?? ""), env.onEditing?.(name), env.onSelectSlot?.(name));
  return (
    <div ref={contentRef} className="folio-code" data-language={block.language} style={css} onClick={open}>
      {block.lineNumbers ? <div className="folio-code-gutter">{lines.map((_, i) => <div key={i} style={{ minHeight: pitch }}>{i + 1}</div>)}</div> : null}
      <div data-code-column="" style={{ flex: 1, minWidth: 0 }}>
        {block.content === null && (env.mode === "edit" || env.mode === "thumb") ? <div style={{ opacity: 0.4, minHeight: pitch }}>Code</div> : null}
        {block.content === null ? null : lines.map((html, i) => <div key={i} data-code-line="" style={{ minHeight: pitch }}><span dangerouslySetInnerHTML={{ __html: html }} /></div>)}
      </div>
      {draft !== null ? <textarea aria-label={`Code of ${name}`} autoFocus spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => codeKey(e, setDraft, () => (setDraft(null), env.onEditing?.(null)))}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", boxSizing: "border-box", padding: `${block.padding}pt`, font: "inherit", lineHeight: "inherit", color: "inherit", whiteSpace: "pre", resize: "none", border: "none", outline: "none", background: block.fill === "none" ? "#ffffff" : block.fill, overflow: "auto", zIndex: 1 }} /> : null}
    </div>
  );
}

/** Keys in the code text area: Escape reverts and leaves, Ctrl+S leaves (saving), Tab inserts two spaces. */
function codeKey(e: KeyboardEvent<HTMLTextAreaElement>, setDraft: (d: string) => void, cancel: () => void): void {
  const area = e.currentTarget;
  if (e.key === "Escape") {
    e.preventDefault();
    cancel();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    area.blur();
  } else if (e.key === "Tab" && !e.shiftKey) {
    e.preventDefault();
    const { selectionStart: at, selectionEnd: end, value } = area;
    setDraft(`${value.slice(0, at)}  ${value.slice(end)}`);
    requestAnimationFrame(() => area.setSelectionRange(at + 2, at + 2));
  }
}
