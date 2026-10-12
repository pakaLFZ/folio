/**
 * The floating comment toolbar at the foot of the scene: region, pen,
 * rectangle and arrow, undo and clear; and, for a comment whose slide has
 * changed since, the steps from "then" to "now".
 */
import { MoveUpRight, PenLine, Square, SquareDashedMousePointer, Undo2, Eraser } from "lucide-react";
import { revisionSteps } from "@folio/core";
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
  const focused = model.comments.find((c) => c.id === model.focus && c.slide === state.current);
  const steps = focused ? revisionSteps(focused) : [];
  const currentRev = state.current ? state.slides[state.current]?.rev : undefined;
  const moved = state.mode === "comment" && focused && (steps.length > 1 || steps[0]?.rev !== currentRev);
  const draft = model.draft?.slide === state.current ? model.draft : null;
  const undo = () => model.editDraft((d) => (d.marks.length ? { ...d, marks: d.marks.slice(0, -1) } : { ...d, region: null }));
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-16 z-[20] flex flex-col items-center gap-2 px-3">
      {moved ? (
        <Segmented
          label="Slide version"
          className="glass pointer-events-auto"
          value={String(model.step < 0 ? steps.length : model.step)}
          onChange={(v) => model.setStep(Number(v) >= steps.length ? -1 : Number(v))}
          options={[...steps.map((s, i) => ({ value: String(i), label: i === 0 ? "Then" : `Reply ${i}`, title: `${s.author}, ${new Date(s.at).toLocaleString()}` })), { value: String(steps.length), label: "Now", title: "The slide as it is now" }]}
        />
      ) : null}
      {state.mode === "comment" ? (
        <div className="glass pointer-events-auto flex items-center gap-1 rounded-control p-0.5">
          <Segmented<Tool>
            label="Sketch tool"
            value={model.tool}
            onChange={model.setTool}
            options={[
              { value: "region", label: <SquareDashedMousePointer />, title: "Region: drag a box, or click a slot" },
              { value: "pen", label: <PenLine />, title: "Pen" },
              { value: "rect", label: <Square />, title: "Rectangle" },
              { value: "arrow", label: <MoveUpRight />, title: "Arrow" },
            ]}
          />
          <Tip label="Undo the last mark"><Button size="icon" aria-label="Undo" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={undo}><Undo2 /></Button></Tip>
          <Tip label="Clear the sketch"><Button size="icon" aria-label="Clear" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={() => model.editDraft((d) => ({ ...d, marks: [], region: null }))}><Eraser /></Button></Tip>
        </div>
      ) : null}
    </div>
  );
}
