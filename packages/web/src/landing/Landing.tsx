/**
 * The landing page at `/`: every deck the server holds, by title and address,
 * the way to the inbox, and the New deck and New project buttons. Decks not in
 * a project stay ungrouped at the top; each project is a collapsible section
 * of its decks. A search field narrows the rows by title or token as it is
 * typed; the sort, by last edit (newest first) or by name, is remembered per
 * browser. Archiving a deck hides it; the Archived toggle lists the archived
 * decks, each with Unarchive. The list follows the workspace live
 * (`liveDecks.ts`), keeping the search, the sort and the scroll. Also the page
 * a forgotten deck address falls back to.
 */
import { ChevronDown, ChevronRight, Inbox } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { call } from "../api";
import { at } from "../boot";
import { Button } from "../ui/button";
import { ThemeSwitch } from "../ui/ThemeSwitch";
import { DeckItem, DeckToolbar, type DeckRow, type SortKey } from "./DeckRows";
import { useLiveDecks } from "./liveDecks";
import { NewDeck } from "./NewDeck";
import { NewProject } from "./NewProject";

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

/** Every deck, archived ones included, the project names, the unread count, archiving and moving. */
function useWorkspace() {
  const { decks, setDecks, error, setError, projects, refreshProjects } = useLiveDecks();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    void call<{ unread: number }>("api/inbox?view=open").then((r) => setUnread(r.unread), () => {});
  }, []);
  const toggleArchived = (deck: DeckRow) => {
    setError(null);
    call<{ archived: boolean }>(`api/decks/${deck.token}/${deck.archived ? "unarchive" : "archive"}`, { method: "POST" }).then(
      (r) => setDecks((all) => all?.map((d) => (d.token === deck.token ? { ...d, archived: r.archived } : d)) ?? null),
      (e: Error) => setError(e.message),
    );
  };
  const moveDeck = (deck: DeckRow, project: string | null) => {
    setDecks((all) => all?.map((d) => (d.token === deck.token ? { ...d, project } : d)) ?? null);
    refreshProjects();
  };
  return { decks, error, unread, projects, refreshProjects, toggleArchived, moveDeck };
}

/** The page. */
export function Landing() {
  const { decks, error, unread, projects, refreshProjects, toggleArchived, moveDeck } = useWorkspace();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>(storedSort);
  const [showArchived, setShowArchived] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const pool = useMemo(() => (decks ?? []).filter((d) => d.archived === showArchived), [decks, showArchived]);
  const shown = useMemo(() => shownDecks(pool, query, sort), [pool, query, sort]);
  const archivedCount = decks?.filter((d) => d.archived).length ?? 0;
  const onSort = (next: SortKey) => (setSort(next), storeSort(next));
  useEffect(() => {
    if (showArchived && decks && !archivedCount) setShowArchived(false);
  }, [showArchived, decks, archivedCount]);

  const searching = query.trim().length > 0;
  const { loose, groups, names } = useMemo(() => {
    const by = new Map<string, DeckRow[]>();
    const loose: DeckRow[] = [];
    for (const d of shown) {
      if (d.project) {
        const list = by.get(d.project);
        if (list) list.push(d);
        else by.set(d.project, [d]);
      } else loose.push(d);
    }
    const names = [...new Set([...projects, ...by.keys()])].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));
    return { loose, groups: by, names };
  }, [shown, projects]);

  const toggle = (name: string) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    return next;
  });
  const renderDeck = (d: DeckRow) => <DeckItem key={d.token} deck={d} projects={projects} onArchive={toggleArchived} onMove={moveDeck} />;
  const deckList = (items: DeckRow[]) => <ul className="divide-y divide-line-soft">{items.map(renderDeck)}</ul>;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <header className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-[13px] font-medium">folio</h1>
          <span className="flex items-center gap-1">
            <NewDeck />
            <NewProject onCreated={refreshProjects} />
            <Button asChild variant="outline" size="sm"><a href={at("inbox")}><Inbox />Inbox{unread ? <span className="num rounded-chip bg-ink px-1.5 text-[10px] leading-4 text-on-ink">{unread}</span> : null}</a></Button>
            <ThemeSwitch />
          </span>
        </header>
        {error ? <p role="alert" className="mb-3 text-danger">{error}</p> : null}
        {decks === null && !error ? <p className="text-ink-faint">Reading the workspace</p> : null}
        {decks?.length === 0 && projects.length === 0 ? <p className="text-ink-muted">No decks yet. Make one with New deck, or: folio init-deck decks/NAME --template PACK</p> : null}
        {decks?.length ? <DeckToolbar query={query} onQuery={setQuery} sort={sort} onSort={onSort} archivedCount={archivedCount} showArchived={showArchived} onShowArchived={setShowArchived} /> : null}
        {decks?.length && !pool.length ? <p className="text-ink-muted">Every deck is archived.</p> : null}
        {pool.length && !shown.length ? <p className="text-ink-muted">No deck matches {query.trim()}.</p> : null}
        {loose.length ? <div className="mb-3 overflow-hidden rounded-card border border-line bg-surface">{deckList(loose)}</div> : null}
        {names.map((name) => {
          const items = groups.get(name) ?? [];
          if (searching && !items.length) return null;
          const open = !collapsed.has(name);
          return (
            <section key={name} className="mb-3 overflow-hidden rounded-card border border-line bg-surface">
              <button type="button" onClick={() => toggle(name)} aria-expanded={open} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[12px] font-medium text-ink-muted transition-colors duration-[120ms] hover:bg-whisper">
                {open ? <ChevronDown aria-hidden className="size-3.5 shrink-0 text-ink-faint" /> : <ChevronRight aria-hidden className="size-3.5 shrink-0 text-ink-faint" />}
                <span className="min-w-0 flex-1 truncate">{name}</span>
              </button>
              {open ? (items.length ? deckList(items) : <p className="px-4 pb-3 text-[12px] text-ink-faint">No decks</p>) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
