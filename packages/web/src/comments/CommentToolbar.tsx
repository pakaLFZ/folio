/**
 * The floating sketch toolbar at the foot of the scene in Edit, centred on
 * the window whether the rail or the panel is open (user, 2026-12-13): the
 * Cursor (text editing, the default); after a divider the marks of a comment
 * together, Region, Pen, Rectangle, Arrow, Undo and Eraser; after another the
 * editor's own Shape and Text box, which make content of the slide. While a draft tool other than
 * Undo is current, a note above the toolbar says the marks it draws are
 * drafts for comments, not slide edits. With the pen, the rectangle or the
 * arrow, a row over the tools holds colour, thickness, Send to agent and ×
 * (in the desktop app, the second row under the top one).
 */
import { MousePointer, MoveUpRight, Pen, Square, SquareMousePointer, Undo2, Eraser } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Button } from "../ui/button";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import "../shared-window/elements";
import type { DeckState } from "../editor/deckState";
import { TOOL_KEYS, useToolKeys } from "./toolKeys";
import type { CommentsModel, Tool } from "./useComments";

const DRAFT_TOOLS = new Set<Tool>(["region", "pen", "rect", "arrow", "eraser"]);

const DRAWS = new Set<Tool>(["pen", "rect", "arrow"]);
const ITEM = "size-[var(--corner-hit)] flex-none px-0";

/** The editor's own tools, as the toolbar carries them. */
export interface ShapeToolSlot {
  active: boolean;
  drop: () => void;
  button: ReactNode;
}

/**
 * The toolbar.
 *
 * @param props.model - the comments model.
 * @param props.state - the deck state.
 * @param props.shape - the Shape tool: while it is on no comment tool shows
 *   chosen, and picking one drops it.
 */
export function CommentToolbar({ model, state, shape }: { model: CommentsModel; state: DeckState; shape?: ShapeToolSlot }) {
  const draft = model.draft?.slide === state.current ? model.draft : null;
  useToolKeys(state.mode === "edit", !!draft, shape?.active ? "cursor" : model.tool, model.setTool);
  useEffect(() => model.setTool("cursor"), [state.mode, model.setTool]);
  const tool = shape?.active ? ("" as Tool) : model.tool;
  const setTool = (t: Tool) => (shape?.drop(), model.setTool(t));
  const undo = () => model.editDraft((d) => (d.marks.length ? { ...d, marks: d.marks.slice(0, -1) } : { ...d, region: null }));
  const draftNote = state.mode === "edit" && DRAFT_TOOLS.has(tool);
  return (
    <div data-chrome="sketch-toolbar" className="pointer-events-none fixed bottom-[calc(var(--scene-bottom,0px)+var(--panel-inset)+var(--glass-edge-w)+var(--tabbar-margin)-2px)] inset-x-0 z-[20] flex flex-col items-center gap-2 px-3">
      {draftNote ? (
        <div className="w-fit whitespace-nowrap rounded-card border border-line bg-surface px-2.5 py-1.5 text-[12px] leading-snug text-ink shadow-[var(--glass-lift)]">
          Draft marks only: they don&apos;t edit the slide.
        </div>
      ) : null}
      {state.mode === "edit" ? (
        <div role="toolbar" aria-label="Tools" className="an-tools glass pointer-events-auto flex items-center gap-0.5 rounded-control bg-sunken p-0.5">
          <Segmented<Tool> label="Cursor tool" className="bg-transparent p-0" itemClassName={ITEM} value={tool} onChange={setTool} options={[{ value: "cursor", label: <MousePointer />, name: `Edit text (${TOOL_KEYS.cursor})` }]} />
          <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
          <Segmented<Tool>
            label="Comment tool"
            className="bg-transparent p-0"
            itemClassName={ITEM}
            value={tool}
            onChange={setTool}
            options={[
              { value: "region", label: <SquareMousePointer />, name: `Region: drag a box, or click a slot, to comment (${TOOL_KEYS.region})` },
              { value: "pen", label: <Pen />, name: `Pen (${TOOL_KEYS.pen})` },
              { value: "rect", label: <Square />, name: `Rectangle (${TOOL_KEYS.rect})` },
              { value: "arrow", label: <MoveUpRight />, name: `Arrow (${TOOL_KEYS.arrow})` },
            ]}
          />
          <Tip label="Undo the last mark"><Button size="icon" className="rounded-chip! text-ink-muted hover:text-ink" aria-label="Undo" disabled={!draft || (!draft.marks.length && !draft.region)} onClick={undo}><Undo2 /></Button></Tip>
          <Segmented<Tool> label="Eraser tool" className="bg-transparent p-0" itemClassName={ITEM} value={tool} onChange={setTool} options={[{ value: "eraser", label: <Eraser />, name: `Eraser: touch a mark to remove it (${TOOL_KEYS.eraser})` }]} />
          {shape ? (
            <>
              <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
              {shape.button}
            </>
          ) : null}
        </div>
      ) : null}
      <DrawOptions model={model} on={state.mode === "edit" && DRAWS.has(tool)} ready={!!draft?.marks.length} />
    </div>
  );
}

/** Colour, thickness, Send to agent and × for the tools that draw: the row the sibling apps share. A choice goes to the last mark too. */
function DrawOptions({ model, on, ready }: { model: CommentsModel; on: boolean; ready: boolean }) {
  const { ink, setInk } = model;
  const choose = ({ detail }: CustomEvent<{ name: string; value: string | number }>) => {
    const change = { [detail.name]: detail.value };
    setInk({ ...ink, ...change });
    if (ready) model.editDraft((d) => ({ ...d, marks: d.marks.map((m, i) => (i === d.marks.length - 1 ? { ...m, ...change } : m)) }), true);
  };
  return (
    <adnotae-options
      shown={on ? { label: "Drawing options", items: [{ kind: "colour", value: ink.colour }, { kind: "width", value: ink.width }], send: ready } : null}
      onadnotae-option={choose}
      onadnotae-send-now={() => void model.send()}
      onadnotae-finish={model.leaveTool}
    />
  );
}
