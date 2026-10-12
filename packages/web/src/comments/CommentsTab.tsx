/**
 * The Comments tab: one plain list of the current slide's open issues, in the
 * order agents will work them (`executionOrder`: the board's Queue top first,
 * then In progress, Review and Held). Resolved issues live on the board's Done
 * column and in `folio comment search`. Every issue shows its first message as
 * a chat bubble; pressing it selects the issue, which adds the rest of the
 * thread, the input bar and Resolve. The comment being written lives in the
 * bubble on the canvas. In View mode the list is read-only: no input bar, no
 * Resolve.
 */
import { Check } from "lucide-react";
import { executionOrder, type Pack } from "@folio/core";
import type { DeckState, DeckStore } from "../editor/deckState";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { bubbleClass, Chat, MessageItem, USER } from "./Chat";
import type { CommentsModel, CommentView } from "./useComments";

/** The selected issue's thread after its first message, and its actions. */
function IssueThread({ c, model, readOnly }: { c: CommentView; model: CommentsModel; readOnly: boolean }) {
  return (
    <>
      {c.orphaned ? <p className="text-[12px] text-danger">{c.orphaned}</p> : null}
      <Chat comment={c} compact from={1} reply={!readOnly} />
      {readOnly ? null : (
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => void model.setStatus(c.id, "resolved")}><Check />Resolve</Button>
        </div>
      )}
    </>
  );
}

/** One issue: its first message, and the whole thread once selected. */
function Issue({ c, model, selected, readOnly, onSelect }: { c: CommentView; model: CommentsModel; selected: boolean; readOnly: boolean; onSelect: () => void }) {
  const first = c.thread[0];
  const bubble = first?.text ? (
    <button type="button" aria-expanded={selected} onClick={(e) => (e.stopPropagation(), onSelect())} className={cn(bubbleClass(first.author === USER), "cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink")}>
      {first.text}
    </button>
  ) : undefined;
  return (
    <li data-comment={c.id} aria-current={selected || undefined} onClick={selected ? undefined : onSelect} className={cn("flex min-w-0 cursor-pointer flex-col gap-2 rounded-card p-2 transition-colors duration-[120ms]", selected ? "cursor-auto bg-whisper" : "hover:bg-whisper")}>
      <ol className="flex min-w-0 flex-col">{first ? <MessageItem comment={c} message={first} index={0} bubble={bubble} /> : null}</ol>
      {selected ? <IssueThread c={c} model={model} readOnly={readOnly} /> : null}
    </li>
  );
}

/**
 * The tab.
 *
 * @param props.model - the comments model.
 */
export function CommentsTab({ store, state, model }: { store: DeckStore; state: DeckState; pack: Pack; model: CommentsModel }) {
  const issues = executionOrder(model.comments.filter((c) => c.slide === state.current && c.status !== "resolved"), USER);
  const readOnly = state.mode === "view";
  const select = (c: CommentView) => {
    store.set((s) => ({ ...s, mode: s.mode === "view" ? "view" : "comment" }));
    model.setFocus(model.focus === c.id ? null : c.id);
  };
  if (!issues.length) return <p className="py-3 text-[12px] text-ink-faint">No comments on this slide.</p>;
  return (
    <ul className="space-y-1 py-2">
      {issues.map((c) => <Issue key={c.id} c={c} model={model} selected={model.focus === c.id} readOnly={readOnly} onSelect={() => select(c)} />)}
    </ul>
  );
}
