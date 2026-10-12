/**
 * The floating sketch toolbar at the foot of the scene in Edit, centred
 * between the rail and the panel (the `--scene-*` insets the editor sets):
 * the Cursor tool (text editing, the default), then the comment tools region, pen,
 * rectangle and arrow, undo and clear; and, for a comment whose slide has
 * changed since, the steps from "then" to "now".
 */
import { MousePointer2, MoveUpRight, PenLine, Square, SquareDashedMousePointer, Undo2, Eraser } from "lucide-react";
import { useEffect } from "react";
import { revisionSteps } from "@folio/core";
import { Button } from "../ui/button";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import type { DeckState } from "../editor/deckState";
import { TOOL_KEYS, useToolKeys } from "./toolKeys";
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
  const moved = state.mode === "edit" && focused && (steps.length > 1 || steps[0]?.rev !== currentRev);
  const draft = model.draft?.slide === state.current ? model.draft : null;
  useToolKeys(state.mode === "edit", !!draft, model.setTool);
  useEffect(() => model.setTool("cursor"), [state.mode, model.setTool]);
  const undo = () => model.editDraft((d) => (d.marks.length ? { ...d, marks: d.marks.slice(0, -1) } : { ...d, region: null }));
  return (
    <div data-chrome="sketch-toolbar" className="pointer-events-none fixed bottom-[calc(var(--scene-bottom,0px)+4rem)] left-[var(--scene-left,0px)] right-[var(--scene-right,0px)] z-[20] flex flex-col items-center gap-2 px-3">
      {moved ? (
        <Segmented
          label="Slide version"
          className="glass pointer-events-auto"
          value={String(model.step < 0 ? steps.length : model.step)}
          onChange={(v) => model.setStep(Number(v) >= steps.length ? -1 : Number(v))}
          options={[...steps.map((s, i) => ({ value: String(i), label: i === 0 ? "Then" : `Reply ${i}`, title: `${s.author}, ${new Date(s.at).toLocaleString()}` })), { value: String(steps.length), label: "Now", title: "The slide as it is now" }]}
        />
      ) : null}
      {state.mode === "edit" ? (
        <div role="toolbar" aria-label="Tools" className="glass pointer-events-auto flex items-center gap-0.5 rounded-control bg-sunken p-0.5">
          <ToolChoice tool={model.tool} setTool={model.setTool} />
          <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
          <Tip label="Undo the last mark"><Button size="iconSm" className="rounded-chip! text-ink-muted hover:text-ink [&_svg]:size-3.5" aria-label="Undo" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={undo}><Undo2 /></Button></Tip>
          <Tip label="Clear the sketch"><Button size="iconSm" className="rounded-chip! text-ink-muted hover:text-ink [&_svg]:size-3.5" aria-label="Clear" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={() => model.editDraft((d) => ({ ...d, marks: [], region: null }))}><Eraser /></Button></Tip>
        </div>
      ) : null}
    </div>
  );
}

/** The Cursor tool, a divider, then the four comment tools: one choice across two groups. */
function ToolChoice({ tool, setTool }: { tool: Tool; setTool: (t: Tool) => void }) {
  return (
    <>
      <Segmented<Tool> label="Cursor tool" className="bg-transparent p-0" value={tool} onChange={setTool} options={[{ value: "cursor", label: <MousePointer2 />, title: `Edit text (${TOOL_KEYS.cursor})` }]} />
      <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
      <Segmented<Tool>
        label="Comment tool"
        className="bg-transparent p-0"
        value={tool}
        onChange={setTool}
        options={[
          { value: "region", label: <SquareDashedMousePointer />, title: `Region: drag a box, or click a slot, to comment (${TOOL_KEYS.region})` },
          { value: "pen", label: <PenLine />, title: `Pen (${TOOL_KEYS.pen})` },
          { value: "rect", label: <Square />, title: `Rectangle (${TOOL_KEYS.rect})` },
          { value: "arrow", label: <MoveUpRight />, title: `Arrow (${TOOL_KEYS.arrow})` },
        ]}
      />
    </>
  );
}
