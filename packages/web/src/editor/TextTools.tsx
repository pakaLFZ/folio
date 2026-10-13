/**
 * The Text tool in the bottom tool row and its options popover, pinned above
 * its button while the tool is on or a text box is selected: it sets the next
 * box drawn, or edits the selected one (spec/slides/drawing.md, "Text boxes
 * in the editor"). T turns the tool on; its other keys are the shape keys'.
 */
import { Type } from "lucide-react";
import { textBoxRole, type Pack } from "@folio/core";
import { Segmented } from "../ui/segmented";
import type { DeckState, DeckStore } from "./deckState";
import { propsOf } from "./shapeModel";
import { chooseText, ToolPopover } from "./ShapeTools";
import { writeShape } from "./shapeWrites";
import { lookOf, lookOps, textBoxesOf, withChange, type TextLook } from "./textBoxModel";
import { TextOptions } from "./TextOptions";
import { ItemDraftToggle } from "./DraftToggle";

/** The text box selected on the current slide, if any. */
export function selectedTextBox(s: DeckState): string | undefined {
  const spec = s.current ? s.slides[s.current]?.spec : null;
  return spec && s.selectedSlot ? textBoxesOf(propsOf(spec)).find((x) => x.name === s.selectedSlot)?.name : undefined;
}

/** The popover's controls: the selected box's own look, else the next box's. */
function TextPopover({ store, state, pack }: { store: DeckStore; state: DeckState; pack: Pack }) {
  const name = selectedTextBox(state);
  const base = pack.roles[textBoxRole(pack)];
  const spec = state.current ? state.slides[state.current]?.spec : null;
  if (name && spec && state.current) {
    const id = state.current;
    const edit = (change: Partial<TextLook>) => void writeShape(store, id, name, (now) => lookOps(now, name, withChange(lookOf(propsOf(now), name), change)));
    return (
      <ToolPopover label="Text box options" kind="text" title={`Text box ${name.slice("text:".length)}`} name={name}>
        <ItemDraftToggle store={store} state={state} name={name} />
        <TextOptions look={lookOf(propsOf(spec), name)} base={base} pack={pack} onChange={edit} />
      </ToolPopover>
    );
  }
  const set = (change: Partial<TextLook>) => store.set((s) => ({ ...s, textNext: withChange(s.textNext ?? {}, change) }));
  return (
    <ToolPopover label="Text box options" kind="text" title="Next text box">
      <ItemDraftToggle store={store} state={state} />
      <TextOptions look={state.textNext ?? {}} base={base} pack={pack} onChange={set} />
    </ToolPopover>
  );
}

/**
 * The Text tool's button, with its popover pinned above it while the tool is
 * on or a text box is selected.
 *
 * @param props.onPick - called when the tool is picked, so the comment tools step aside.
 */
export function TextToolButton({ store, state, pack, onPick }: { store: DeckStore; state: DeckState; pack: Pack; onPick: () => void }) {
  const open = !!state.textTool || !!selectedTextBox(state);
  return (
    <div className="relative flex" data-text-tool-button="">
      <Segmented<"text" | "">
        label="Text tool"
        className="bg-transparent p-0"
        itemClassName="size-[var(--corner-hit)] flex-none px-0"
        value={state.textTool ? "text" : ""}
        onChange={() => (onPick(), chooseText(store))}
        options={[{ value: "text", label: <Type />, name: "Text box", title: "Text box: drag on the slide to draw one and type in it; options above (T)" }]}
      />
      {open ? <TextPopover store={store} state={state} pack={pack} /> : null}
    </div>
  );
}
