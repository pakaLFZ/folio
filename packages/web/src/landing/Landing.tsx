/**
 * The landing page at `/`: every deck the server holds, by title and address,
 * the way to the inbox, and the New deck button. A search field narrows the
 * rows by title or token as it is typed; the sort, by last edit (newest
 * first) or by name, is remembered per browser. Also the page a forgotten
 * deck address falls back to.
 */
import { Inbox, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { call } from "../api";
import { at } from "../boot";
import { Button } from "../ui/button";
import { Input } from "../ui/field";
import { Segmented } from "../ui/segmented";
import { ThemeSwitch } from "../ui/ThemeSwitch";
import { NewDeck } from "./NewDeck";

interface DeckRow {
  token: string;
  title: string;
  editedAt: string;
}

type SortKey = "edited" | "name";

const SORT_KEY = "folio-landing-sort";

const ORDER: Record<SortKey, (a: DeckRow, b: DeckRow) => number> = {
  edited: (a, b) => b.editedAt.localeCompare(a.editedAt),
  name: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }),
};

function storedSort(): SortKey {
  try {
    return localStorage.getItem(SORT_KEY) === "name" ? "name" : "edited";
  } catch {
    return "edited";
  }
}

function storeSort(sort: SortKey): void {
  try {
    localStorage.setItem(SORT_KEY, sort);
  } catch {
    return;
  }
}

/** The decks whose title or token holds the query, in the chosen order. */
function shownDecks(decks: DeckRow[], query: string, sort: SortKey): DeckRow[] {
  const q = query.trim().toLowerCase().replace(/^\/+|\/+$/g, "");
  return decks.filter((d) => d.title.toLowerCase().includes(q) || d.token.includes(q)).sort(ORDER[sort]);
}

/** The page. */
export function Landing() {
  const [decks, setDecks] = useState<DeckRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>(storedSort);
  const shown = useMemo(() => (decks ? shownDecks(decks, query, sort) : []), [decks, query, sort]);
  const onSort = (next: SortKey) => (setSort(next), storeSort(next));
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
        {decks?.length ? (
          <div className="mb-3 flex items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-faint" />
              <Input type="search" aria-label="Search decks" placeholder="Search by title or token" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-8" />
            </label>
            <Segmented<SortKey> label="Sort decks" value={sort} onChange={onSort} className="shrink-0" options={[{ value: "edited", label: "Edited", title: "Last edited first" }, { value: "name", label: "Name", title: "By name, A to Z" }]} />
          </div>
        ) : null}
        {decks?.length && !shown.length ? <p className="text-ink-muted">No deck matches {query.trim()}.</p> : null}
        <ul className={shown.length ? "divide-y divide-line-soft rounded-card border border-line bg-surface" : "hidden"}>
          {shown.map((d) => (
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
