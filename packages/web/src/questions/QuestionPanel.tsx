/**
 * The questionnaire chosen on the inbox board, as a form in a panel beside the
 * board, where a comment's chat opens. On a phone it covers the board.
 */
import { ExternalLink, X } from "lucide-react";
import type { InboxRow } from "@folio/core";
import { at } from "../boot";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";
import { QuestionForm } from "./QuestionForm";
import { useQuestion } from "./useQuestions";

/** The editor address that opens a questionnaire, on its slide when it names one. */
export function questionLink(row: Pick<InboxRow, "deck" | "id" | "slide">): string {
  const q = new URLSearchParams({ ...(row.slide ? { slide: row.slide } : {}), question: row.id });
  return at(`${row.deck}/?${q}`);
}

/**
 * The panel.
 *
 * @param props.row - the card that was opened.
 * @param props.onClose - closes the panel.
 */
export function QuestionPanel({ row, onClose }: { row: InboxRow; onClose: () => void }) {
  const q = useQuestion(row.deck, row.id);
  return (
    <aside aria-label="Questionnaire" className="glass fixed inset-0 z-[25] flex flex-col sm:absolute sm:inset-auto sm:bottom-3 sm:right-3 sm:top-0 sm:w-[380px] sm:rounded-pane">
      <header className="flex items-center gap-1 px-3 pb-1 pt-2.5">
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{row.deckTitle} {row.slide ? <span className="num text-[11px] font-normal text-ink-faint">{row.slide}</span> : null}</p>
        <Tip label="Open in the editor"><Button asChild size="iconSm" aria-label="Open in the editor"><a href={questionLink(row)}><ExternalLink /></a></Button></Tip>
        <Button size="iconSm" aria-label="Close" onClick={onClose}><X /></Button>
      </header>
      <div className="scroll-stable min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-2">{q ? <QuestionForm key={q.id} token={row.deck} q={q} /> : <p className="text-[12px] text-ink-faint">Opening the questionnaire</p>}</div>
    </aside>
  );
}
