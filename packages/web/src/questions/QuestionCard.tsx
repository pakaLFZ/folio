/**
 * An open questionnaire on the inbox board: its title, who asks, where and
 * when, and how many questions. A click opens the form beside the board; a
 * modified click opens it in the editor. It does not drag.
 */
import type { InboxRow } from "@folio/core";
import { cn } from "../ui/cn";
import { ago } from "../inbox/inboxData";
import { questionLink } from "./QuestionPanel";

/**
 * The card.
 *
 * @param props.deckShown - names the deck before the slide; off in single deck mode.
 */
export function QuestionCard({ row, deckShown, onOpen }: { row: InboxRow; deckShown: boolean; onOpen: () => void }) {
  const n = row.questionCount ?? 0;
  return (
    <li className="rounded-card bg-surface outline outline-1 outline-line-strong" data-card={row.id} data-question-card={row.id}>
      <a href={questionLink(row)} onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey) && (e.preventDefault(), e.stopPropagation(), onOpen())} className="flex flex-col gap-1 rounded-card p-2 focus-visible:outline-2">
        <span className="flex items-center gap-1.5 text-[11px] text-ink-faint">
          <span className="size-1.5 shrink-0 rounded-full bg-ink" aria-hidden />
          {deckShown ? <span className="truncate text-ink-muted">{row.deckTitle}</span> : null}
          {row.slide ? <span className={cn("num shrink-0", !deckShown && "text-ink-muted")}>{row.slide}</span> : null}
          <span className="num ml-auto shrink-0">{ago(row.createdAt)}</span>
        </span>
        <span className="line-clamp-3 text-[12px] font-medium leading-snug">{row.lastMessage}</span>
        <span className="num text-[10px] text-ink-muted">{row.lastAuthor} asks {n} {n === 1 ? "question" : "questions"}</span>
      </a>
    </li>
  );
}
