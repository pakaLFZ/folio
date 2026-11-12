/**
 * The Text tool in the bottom tool row and its options toolbar, in the top row
 * beside the View/Edit switch while the tool is on or a text box is selected:
 * it sets the next box drawn, or edits the selected one (spec/slides/drawing.md, "Text boxes
 * in the editor"). T turns the tool on; its other keys are the shape keys'.
 */
import { Type, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { textBoxRole, type Pack } from "@folio/core";
import { Segmented } from "../ui/segmented";
import type { DeckState, DeckStore } from "./deckState";
import { propsOf } from "./shapeModel";
import { chooseText, closeToolPopover, useClickOutside } from "./ShapeTools";
import { writeShape } from "./shapeWrites";
import { lookOf, lookOps, textBoxesOf, withChange, type TextLook } from "./textBoxModel";
import { blockLanguageOps, blocksOf, blockStyleOf, blockStyleOps } from "./blockModel";
import { BlockOptions } from "./BlockOptions";
import type { CodeLanguage } from "@folio/core";
import { TextOptions } from "./TextOptions";
import { ItemDraftToggle } from "./DraftToggle";

/** The text box selected on the current slide, if any. */
export function selectedTextBox(s: DeckState): string | undefined {
  const spec = s.current ? s.slides[s.current]?.spec : null;
  return spec && s.selectedSlot ? textBoxesOf(propsOf(spec)).find((x) => x.name === s.selectedSlot)?.name : undefined;
}

/** The block selected on the current slide, if any. */
export function selectedBlock(s: DeckState): string | undefined {
  const spec = s.current ? s.slides[s.current]?.spec : null;
  return spec && s.selectedSlot ? blocksOf(propsOf(spec)).find((x) => x.name === s.selectedSlot)?.name : undefined;
}

/**
 * A row that scrolls sideways when it is wider than the screen: a mouse
 * wheel's vertical turn moves it left and right, as a trackpad's sideways
 * swipe already does.
 */
function useWheelScrollsSideways() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    };
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, []);
  return ref;
}

/**
 * The toolbar's frame: what it edits (on a wide screen), the controls, and an
 * X that drops the tool and the selection.
 */
function Bar({ store, title, name, children }: { store: DeckStore; title: string; name?: string; children: React.ReactNode }) {
  const bar = useWheelScrollsSideways();
  return (
    <div ref={bar} role="toolbar" aria-label="Text box options" data-tool-options="" data-text-options={name ?? "next"} className="glass ml-[var(--gutter)] flex h-[var(--corner-btn)] min-w-0 items-center gap-1 overflow-x-auto rounded-pane px-1.5 [scrollbar-width:none] [&>*]:shrink-0">
      <span className="hidden whitespace-nowrap pl-1.5 text-[12px] text-ink-muted 2xl:inline">{title}</span>
      {children}
      <button type="button" aria-label="Close Text box options" onClick={() => closeToolPopover(store)} className="flex size-7 items-center justify-center rounded-chip text-ink-faint transition-colors duration-[120ms] hover:bg-whisper hover:text-ink [&_svg]:size-3.5">
        <X aria-hidden />
      </button>
    </div>
  );
}

const DRAFT = "w-auto [&>*]:flex-none [&>*]:px-2";

/**
 * The Text toolbar, in the top row right of the View/Edit switch, while the
 * Text tool is on or a text box or block is selected in Edit: the selected
 * item's own options, each change one write, else the next box's.
 */
export function TextBar({ store, state, pack }: { store: DeckStore; state: DeckState; pack: Pack }) {
  if (state.mode !== "edit") return null;
  const block = selectedBlock(state);
  const name = selectedTextBox(state);
  const spec = state.current ? state.slides[state.current]?.spec : null;
  const base = pack.roles[textBoxRole(pack)];
  if (block && spec && state.current) {
    const id = state.current;
    const props = propsOf(spec);
    const value = props[block];
    const language = value && typeof value === "object" ? (value as { language?: CodeLanguage }).language : undefined;
    return (
      <Bar store={store} title={`Block ${block.slice("block:".length)}`} name={block}>
        <ItemDraftToggle store={store} state={state} name={block} className={DRAFT} />
        <BlockOptions pack={pack} style={blockStyleOf(props, block) ?? ""} language={language} onStyle={(style) => style && void writeShape(store, id, block, (now) => blockStyleOps(now, pack, block, style))} onLanguage={(l) => void writeShape(store, id, block, (now) => blockLanguageOps(now, pack, block, l))} />
      </Bar>
    );
  }
  if (name && spec && state.current) {
    const id = state.current;
    const edit = (change: Partial<TextLook>) => void writeShape(store, id, name, (now) => lookOps(now, name, withChange(lookOf(propsOf(now), name), change)));
    return (
      <Bar store={store} title={`Text box ${name.slice("text:".length)}`} name={name}>
        <ItemDraftToggle store={store} state={state} name={name} className={DRAFT} />
        <TextOptions look={lookOf(propsOf(spec), name)} base={base} pack={pack} onChange={edit} />
      </Bar>
    );
  }
  if (!state.textTool) return null;
  const set = (change: Partial<TextLook>) => store.set((s) => ({ ...s, textNext: withChange(s.textNext ?? {}, change) }));
  const next = state.blockNext ?? null;
  const setBlock = (style: string) => store.set((s) => ({ ...s, blockNext: style ? { style } : null }));
  return (
    <Bar store={store} title={next ? "Next block" : "Next text box"}>
      <ItemDraftToggle store={store} state={state} className={DRAFT} />
      <BlockOptions pack={pack} style={next?.style ?? ""} language={next?.language} plain="Text box" onStyle={setBlock} onLanguage={(language) => store.set((s) => ({ ...s, blockNext: s.blockNext ? { ...s.blockNext, language } : null }))} />
      {next ? null : <TextOptions look={state.textNext ?? {}} base={base} pack={pack} onChange={set} />}
    </Bar>
  );
}

/**
 * The Text tool's button. While the tool is on or a text box is selected, a
 * click outside the button, the toolbar and every selectable element drops
 * the tool and the selection.
 *
 * @param props.onPick - called when the tool is picked, so the comment tools step aside.
 */
export function TextToolButton({ store, state, onPick }: { store: DeckStore; state: DeckState; onPick: () => void }) {
  const open = !!state.textTool || !!selectedTextBox(state) || !!selectedBlock(state);
  const button = useRef<HTMLDivElement>(null);
  useClickOutside(store, button, open);
  return (
    <div ref={button} className="relative flex" data-text-tool-button="">
      <Segmented<"text" | "">
        label="Text tool"
        className="bg-transparent p-0"
        itemClassName="size-[var(--corner-hit)] flex-none px-0"
        value={state.textTool ? "text" : ""}
        onChange={() => (onPick(), chooseText(store))}
        options={[{ value: "text", label: <Type />, name: "Text box", title: "Text box: drag on the slide to draw one and type in it; options in the top bar (T)" }]}
      />
    </div>
  );
}
