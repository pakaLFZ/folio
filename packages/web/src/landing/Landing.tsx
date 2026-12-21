/**
 * The landing page at `/`: every deck the server holds, by title and address,
 * the way to the inbox, and the New deck and New folder buttons. It browses
 * like a file manager: the top level lists the folders, then the decks in no
 * folder; opening a folder lists its decks, with an address bar (Up and a
 * breadcrumb) to go back. The open folder is the address's `?folder=`, so the
 * browser's Back and a reload keep it. A search field narrows the rows by title or token as it is
 * typed; the sort, by last edit (newest first) or by name, is remembered per
 * browser. Archiving a deck hides it; the Archived toggle lists the archived
 * decks, each with Unarchive. The list follows the workspace live
 * (`liveDecks.ts`), keeping the search, the sort and the scroll; the address
 * bar's Refresh reads it again at once. Also the page
 * a forgotten deck address falls back to.
 */
import { ArrowUp, ChevronRight, Inbox, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { call } from "../api";
import { at } from "../boot";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { ThemeSwitch } from "../ui/ThemeSwitch";
import { Tip } from "../ui/tooltip";
import { ColumnHeads, DeckItem, DeckToolbar, FolderItem, type DeckRow, type SortKey } from "./DeckRows";
import { useLiveDecks } from "./liveDecks";
import { NewDeck } from "./NewDeck";
import { NewFolder } from "./NewFolder";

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

function folderInAddress(): string | null {
  return new URLSearchParams(location.search).get("folder");
}

/** The open folder (null at the top level), kept in the address and its history. */
function useOpenFolder(): [string | null, (name: string | null) => void] {
  const [open, setOpen] = useState(folderInAddress);
  useEffect(() => {
    const onPop = () => setOpen(folderInAddress());
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const go = (name: string | null) => {
    const url = new URL(location.href);
    if (name === null) url.searchParams.delete("folder");
    else url.searchParams.set("folder", name);
    history.pushState(history.state, "", url);
    setOpen(name);
  };
  return [open, go];
}

/**
 * The folder header's Refresh: reads the whole list once; the icon turns while that read runs.
 *
 * @param props.busy - whether the click's read is waiting or running.
 */
function RefreshButton({ busy, onRefresh }: { busy: boolean; onRefresh: () => void }) {
  return (
    <Tip label="Refresh">
      <Button variant="ghost" size="iconSm" aria-label="Refresh the deck list" aria-busy={busy} onClick={onRefresh} className="shrink-0 text-ink-muted hover:text-ink [&_svg]:size-3.5">
        <RefreshCw aria-hidden className={cn(busy && "animate-spin motion-reduce:animate-none")} />
      </Button>
    </Tip>
  );
}

/** Up, the breadcrumb (the top level, then the open folder) and Refresh. */
function AddressBar({ folder, onGo, refresh }: { folder: string | null; onGo: (name: string | null) => void; refresh: { busy: boolean; onRefresh: () => void } }) {
  return (
    <nav aria-label="Location" className="mb-3 flex items-center gap-1.5">
      <Button variant="ghost" size="iconSm" aria-label="Up" disabled={folder === null} onClick={() => onGo(null)} className="shrink-0 text-ink-muted hover:text-ink"><ArrowUp /></Button>
      <div className="flex min-w-0 flex-1 items-center gap-1 text-[12px] leading-4">
        <button type="button" onClick={() => onGo(null)} className={folder === null ? "text-ink" : "text-ink-muted hover:text-ink hover:underline"}>All decks</button>
        {folder !== null ? <><ChevronRight aria-hidden className="size-3.5 shrink-0 text-ink-faint" /><span className="truncate text-ink">{folder}</span></> : null}
      </div>
      <RefreshButton {...refresh} />
    </nav>
  );
}

/** Every deck, archived ones included, the folder names, the unread count, archiving, moving and Refresh. */
function useWorkspace() {
  const { decks, changeDecks, error, setError, folders, refreshFolders, refresh, refreshing } = useLiveDecks();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    void call<{ unread: number }>("api/inbox?view=open").then((r) => setUnread(r.unread), () => {});
  }, []);
  const toggleArchived = (deck: DeckRow) => {
    setError(null);
    call<{ archived: boolean }>(`api/decks/${deck.token}/${deck.archived ? "unarchive" : "archive"}`, { method: "POST" }).then(
      (r) => changeDecks((all) => all.map((d) => (d.token === deck.token ? { ...d, archived: r.archived } : d))),
      (e: Error) => setError(e.message),
    );
  };
  const moveDeck = (deck: DeckRow, folder: string | null) => {
    changeDecks((all) => all.map((d) => (d.token === deck.token ? { ...d, folder } : d)));
    refreshFolders();
  };
  return { decks, error, unread, folders, refreshFolders, toggleArchived, moveDeck, refresh: { busy: refreshing, onRefresh: refresh } };
}

/** The page. */
export function Landing() {
  const { decks, error, unread, folders, refreshFolders, toggleArchived, moveDeck, refresh } = useWorkspace();
  const [openFolder, goFolder] = useOpenFolder();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>(storedSort);
  const [showArchived, setShowArchived] = useState(false);
  const pool = useMemo(() => (decks ?? []).filter((d) => d.archived === showArchived), [decks, showArchived]);
  const shown = useMemo(() => shownDecks(pool, query, sort), [pool, query, sort]);
  const archivedCount = decks?.filter((d) => d.archived).length ?? 0;
  const onSort = (next: SortKey) => (setSort(next), storeSort(next));
  useEffect(() => {
    if (showArchived && decks && !archivedCount) setShowArchived(false);
  }, [showArchived, decks, archivedCount]);

  const searching = query.trim().length > 0;
  const names = useMemo(
    () => [...new Set([...folders, ...pool.flatMap((d) => (d.folder ? [d.folder] : []))])].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })),
    [pool, folders],
  );
  const atTop = openFolder === null;
  const folderRows = atTop ? names.filter((n) => !searching || n.toLowerCase().includes(query.trim().toLowerCase())) : [];
  const deckRows = atTop ? (searching ? shown : shown.filter((d) => !d.folder)) : shown.filter((d) => d.folder === openFolder);
  const empty = !folderRows.length && !deckRows.length;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <header className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-[13px] font-medium">folio</h1>
          <span className="flex items-center gap-1">
            <NewDeck />
            <NewFolder onCreated={refreshFolders} />
            <Button asChild variant="outline" size="sm"><a href={at("inbox")}><Inbox />Inbox{unread ? <span className="num rounded-chip bg-ink px-1.5 text-[10px] leading-4 text-on-ink">{unread}</span> : null}</a></Button>
            <ThemeSwitch />
          </span>
        </header>
        {error ? <p role="alert" className="mb-3 text-danger">{error}</p> : null}
        {decks === null && !error ? <p className="text-ink-faint">Reading the workspace</p> : null}
        {decks?.length === 0 && folders.length === 0 ? <p className="text-ink-muted">No decks yet. Make one with New deck, or: folio init-deck decks/NAME --template PACK</p> : null}
        {decks?.length || folders.length ? (
          <>
            <AddressBar folder={openFolder} onGo={goFolder} refresh={refresh} />
            <DeckToolbar query={query} onQuery={setQuery} sort={sort} onSort={onSort} archivedCount={archivedCount} showArchived={showArchived} onShowArchived={setShowArchived} />
            <div className="overflow-hidden rounded-card border border-line bg-surface">
              <ColumnHeads />
              {empty ? (
                <p className="px-4 py-6 text-center text-[12px] text-ink-faint">{searching ? `No deck matches ${query.trim()}.` : atTop ? "Every deck is archived." : "This folder is empty."}</p>
              ) : (
                <ul className="divide-y divide-line-soft">
                  {folderRows.map((n) => <FolderItem key={`folder:${n}`} name={n} decks={pool.filter((d) => d.folder === n)} onOpen={(name) => (setQuery(""), goFolder(name))} />)}
                  {deckRows.map((d) => <DeckItem key={d.token} deck={d} folders={folders} onArchive={toggleArchived} onMove={moveDeck} />)}
                </ul>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
