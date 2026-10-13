/**
 * The Questions tab: the deck's questionnaires, open first, then answered,
 * then withdrawn. Choosing one shows its form in the tab, with a back arrow
 * to the list; `?question=<id>` in the address opens the tab on it.
 */
import { ArrowLeft } from "lucide-react";
import { useCallback, useState } from "react";
import type { Questionnaire } from "@folio/core";
import { ago } from "../inbox/inboxData";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { QuestionForm } from "./QuestionForm";
import { listOrder } from "./useQuestions";

const STATUS: Record<Questionnaire["status"], string> = { open: "Waiting for you", answered: "Answered", withdrawn: "Withdrawn" };

/**
 * The questionnaire in focus, named in the URL.
 *
 * @returns its id and a setter that keeps the URL in step.
 */
export function useQuestionFocus(): [string | null, (id: string | null) => void] {
  const [focus, setFocusState] = useState<string | null>(() => new URLSearchParams(location.search).get("question"));
  const setFocus = useCallback((id: string | null) => {
    setFocusState(id);
    const url = new URL(location.href);
    if (id) url.searchParams.set("question", id);
    else url.searchParams.delete("question");
    history.replaceState(history.state, "", url);
  }, []);
  return [focus, setFocus];
}

/** One questionnaire in the list. */
function Row({ q, onOpen }: { q: Questionnaire; onOpen: () => void }) {
  return (
    <li>
      <button type="button" data-question-card={q.id} onClick={onOpen} className={cn("flex w-full flex-col gap-1 rounded-card border p-2.5 text-left transition-colors duration-[120ms] hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus", q.status === "open" ? "border-line-strong" : "border-line")}>
        <span className="flex items-center gap-2">
          {q.status === "open" ? <span className="size-1.5 shrink-0 rounded-full bg-ink" aria-hidden /> : null}
          <span className={cn("min-w-0 flex-1 truncate text-[13px]", q.status === "open" ? "font-medium text-ink" : "text-ink-muted")}>{q.title}</span>
        </span>
        <span className="flex gap-2 text-[11px] text-ink-faint">
          <span>{STATUS[q.status]}</span>
          <span className="num">{q.asker}</span>
          {q.slide ? <span className="num">{q.slide}</span> : null}
          <span className="num ml-auto">{q.questions.length} {q.questions.length === 1 ? "question" : "questions"}, {ago(q.createdAt)}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * The tab.
 *
 * @param props.list - the deck's questionnaires, or null while loading.
 * @param props.focus - the one open in the tab; `onFocus` changes it.
 */
export function QuestionsTab({ token, list, focus, onFocus }: { token: string; list: Questionnaire[] | null; focus: string | null; onFocus: (id: string | null) => void }) {
  const chosen = list?.find((q) => q.id === focus);
  if (chosen) {
    return (
      <div className="flex flex-col gap-3 py-2">
        <Button variant="ghost" size="sm" className="-ml-2 self-start px-2 text-ink-muted hover:text-ink" onClick={() => onFocus(null)}><ArrowLeft />All questions</Button>
        <QuestionForm key={chosen.id} token={token} q={chosen} />
      </div>
    );
  }
  if (!list) return <p className="py-3 text-[12px] text-ink-faint">Reading the questions</p>;
  if (!list.length) return <p className="py-3 text-[12px] text-ink-faint">No agent has asked anything.</p>;
  return <ul className="flex flex-col gap-2 py-2">{listOrder(list).map((q) => <Row key={q.id} q={q} onOpen={() => onFocus(q.id)} />)}</ul>;
}
