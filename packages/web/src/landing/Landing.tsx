/**
 * The landing page at `/`: every deck the server holds, by title and address,
 * the way to the inbox, and the New deck button. Also the page a forgotten
 * deck address falls back to.
 */
import { Inbox } from "lucide-react";
import { useEffect, useState } from "react";
import { call } from "../api";
import { at } from "../boot";
import { Button } from "../ui/button";
import { ThemeSwitch } from "../ui/ThemeSwitch";
import { NewDeck } from "./NewDeck";

interface DeckRow {
  token: string;
  title: string;
}

/** The page. */
export function Landing() {
  const [decks, setDecks] = useState<DeckRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    void call<{ decks: DeckRow[] }>("api/decks").then((r) => setDecks(r.decks), (e: Error) => setError(e.message));
    void call<{ unread: number }>("api/inbox?view=open").then((r) => setUnread(r.unread), () => {});
  }, []);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <header className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-[13px] font-medium">folio</h1>
          <span className="flex items-center gap-1">
            <NewDeck />
            <Button asChild variant="outline" size="sm"><a href={at("inbox")}><Inbox />Inbox{unread ? <span className="num rounded-chip bg-ink px-1.5 text-[10px] leading-4 text-on-ink">{unread}</span> : null}</a></Button>
            <ThemeSwitch />
          </span>
        </header>
        {error ? <p className="text-danger">{error}</p> : null}
        {decks === null && !error ? <p className="text-ink-faint">Reading the workspace</p> : null}
        {decks?.length === 0 ? <p className="text-ink-muted">No decks yet. Make one with New deck, or: folio init-deck decks/NAME --template PACK</p> : null}
        <ul className="divide-y divide-line-soft rounded-card border border-line bg-surface">
          {decks?.map((d) => (
            <li key={d.token}>
              <a href={at(`${d.token}/`)} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 hover:bg-whisper">
                <span className="min-w-0 flex-1 truncate font-medium">{d.title}</span>
                <span className="num text-[11px] text-ink-faint">/{d.token}/</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
