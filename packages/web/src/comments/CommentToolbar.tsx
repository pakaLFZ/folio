/**
 * The floating comment toolbar at the foot of the scene, centred between the
 * rail and the panel (the `--scene-*` insets the editor sets): region, pen,
 * rectangle and arrow, undo and clear.
 */
import { MoveUpRight, PenLine, Square, SquareDashedMousePointer, Undo2, Eraser } from "lucide-react";
import { Button } from "../ui/button";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import type { DeckState } from "../editor/deckState";
import type { CommentsModel, Tool } from "./useComments";

/**
 * The toolbar.
 *
 * @param props.model - the comments model.
 * @param props.state - the deck state.
 */
export function CommentToolbar({ model, state }: { model: CommentsModel; state: DeckState }) {
  const draft = model.draft?.slide === state.current ? model.draft : null;
  const undo = () => model.editDraft((d) => (d.marks.length ? { ...d, marks: d.marks.slice(0, -1) } : { ...d, region: null }));
  return (
    <div data-chrome="sketch-toolbar" className="pointer-events-none fixed bottom-[calc(var(--scene-bottom,0px)+4rem)] left-[var(--scene-left,0px)] right-[var(--scene-right,0px)] z-[20] flex flex-col items-center gap-2 px-3">
      {state.mode === "comment" ? (
        <div role="toolbar" aria-label="Sketch" className="glass pointer-events-auto flex items-center gap-0.5 rounded-control bg-sunken p-0.5">
          <Segmented<Tool>
            label="Sketch tool"
            className="bg-transparent p-0"
            value={model.tool}
            onChange={model.setTool}
            options={[
              { value: "region", label: <SquareDashedMousePointer />, title: "Region: drag a box, or click a slot" },
              { value: "pen", label: <PenLine />, title: "Pen" },
              { value: "rect", label: <Square />, title: "Rectangle" },
              { value: "arrow", label: <MoveUpRight />, title: "Arrow" },
            ]}
          />
          <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
          <Tip label="Undo the last mark"><Button size="iconSm" className="rounded-chip! text-ink-muted hover:text-ink [&_svg]:size-3.5" aria-label="Undo" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={undo}><Undo2 /></Button></Tip>
          <Tip label="Clear the sketch"><Button size="iconSm" className="rounded-chip! text-ink-muted hover:text-ink [&_svg]:size-3.5" aria-label="Clear" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={() => model.editDraft((d) => ({ ...d, marks: [], region: null }))}><Eraser /></Button></Tip>
        </div>
      ) : null}
    </div>
  );
}
