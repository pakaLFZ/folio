/**
 * The Comments tab: this slide's threads, then open threads on other slides;
 * the comment being written lives in the bubble on the canvas. A thread shows
 * every message with its files and screenshots; the user replies, resolves or
 * reopens.
 */
import { Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { commentTurn, type Pack } from "@folio/core";
import type { DeckState, DeckStore } from "../editor/deckState";
import { Section } from "../editor/SlideTab";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Chat, FollowBell } from "./Chat";
import type { CommentsModel, CommentView } from "./useComments";

/** One thread. */
function Thread({ c, n, model, open, onOpen }: { c: CommentView; n: number; model: CommentsModel; open: boolean; onOpen: () => void }) {
  const turn = c.status === "answered" ? "answered: yours to resolve" : commentTurn(c.thread) === "agent" ? "waiting on agent" : "your turn";
  return (
    <li className={cn("rounded-md", open ? "bg-whisper p-2" : "hover:bg-whisper")}>
      <button className="flex w-full items-center gap-2 px-1 py-1 text-left" onClick={onOpen}>
        <span className="num flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] text-white">{n}</span>
        <span className="min-w-0 flex-1 truncate text-[12px]">{c.thread[0]?.text || "(attachment)"}</span>
        <span className={cn("shrink-0 text-[11px]", c.status === "resolved" ? "text-ink-faint" : turn === "your turn" ? "text-ink" : "text-ink-muted")}>{c.status === "resolved" ? "resolved" : turn}</span>
      </button>
      {open ? (
        <div className="space-y-2 px-1 pt-1">
          <div className="flex items-center gap-1">
            <p className="num min-w-0 flex-1 truncate text-[11px] text-ink-faint">{c.components.map((k) => k.slot).join(", ") || "whole slide"}{c.assignee ? ` / ${c.assignee}` : ""}</p>
            <FollowBell comment={c} />
          </div>
          {c.orphaned ? <p className="text-[12px] text-danger">{c.orphaned}</p> : null}
          <Chat comment={c} compact />
          <div className="flex gap-1.5">
            {c.status === "resolved" ? (
              <Button size="sm" variant="outline" onClick={() => void model.setStatus(c.id, "open")}><RotateCcw />Reopen</Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => void model.setStatus(c.id, "resolved")}><Check />Resolve</Button>
            )}
          </div>
        </div>
      ) : null}
    </li>
  );
}

/**
 * The tab.
 *
 * @param props.model - the comments model.
 */
export function CommentsTab({ store, state, model }: { store: DeckStore; state: DeckState; pack: Pack; model: CommentsModel }) {
  const [archived, setArchived] = useState(false);
  const here = model.comments.filter((c) => c.slide === state.current && (archived || c.status !== "resolved"));
  const elsewhere = model.comments.filter((c) => c.slide !== state.current && c.status !== "resolved");
  const go = (c: CommentView) => {
    store.set((s) => ({ ...s, current: c.slide, mode: "comment" }));
    model.setFocus(model.focus === c.id ? null : c.id);
  };
  return (
    <div className="divide-y divide-line-soft">
      {state.mode !== "comment" ? <p className="py-3 text-[12px] text-ink-muted">Switch to Comment mode to mark a region or sketch on the slide.</p> : model.draft?.slide !== state.current ? <p className="py-3 text-[12px] text-ink-muted">Draw a region on the slide to comment</p> : null}
      <Section title="This slide" aside={<button className="text-[11px] text-ink-faint hover:text-ink" onClick={() => setArchived(!archived)}>{archived ? "Hide resolved" : "Show resolved"}</button>}>
        {here.length ? <ul className="space-y-1">{here.map((c, i) => <Thread key={c.id} c={c} n={i + 1} model={model} open={model.focus === c.id} onOpen={() => go(c)} />)}</ul> : <p className="text-[12px] text-ink-faint">No comments on this slide.</p>}
      </Section>
      {elsewhere.length ? (
        <Section title="Other slides">
          <ul className="space-y-1">{elsewhere.map((c) => <Thread key={c.id} c={c} n={state.manifest.findIndex((m) => m.id === c.slide) + 1} model={model} open={false} onOpen={() => go(c)} />)}</ul>
        </Section>
      ) : null}
    </div>
  );
}
