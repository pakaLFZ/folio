/**
 * The landing page's deck list: the search, sort and Archived row above it,
 * and one row per deck. A row's Archive (or, in the archived list, Unarchive)
 * button shows on hover or keyboard focus, just left of the token; clicking it
 * never follows the row's link.
 */
import { Archive, ArchiveRestore, Folder, Presentation, Search } from "lucide-react";
import type { MouseEvent } from "react";
import { at } from "../boot";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Input } from "../ui/field";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import { MoveDeck } from "./MoveDeck";

export interface DeckRow {
  token: string;
  title: string;
  editedAt: string;
  archived: boolean;
  folder: string | null;
}

export type SortKey = "edited" | "name";

const SORTS: { value: SortKey; label: string; title: string }[] = [
  { value: "edited", label: "Edited", title: "Last edited first" },
  { value: "name", label: "Name", title: "By name, A to Z" },
];

/**
 * Search, sort and the Archived toggle.
 *
 * @param props.archivedCount - how many decks are archived; the toggle hides at zero unless it is on.
 */
export function DeckToolbar({ query, onQuery, sort, onSort, archivedCount, showArchived, onShowArchived }: { query: string; onQuery: (q: string) => void; sort: SortKey; onSort: (s: SortKey) => void; archivedCount: number; showArchived: boolean; onShowArchived: (on: boolean) => void }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <label className="relative min-w-0 flex-1">
        <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-faint" />
        <Input type="search" aria-label="Search decks" placeholder="Search by title or token" value={query} onChange={(e) => onQuery(e.target.value)} className="pl-8" />
      </label>
      <Segmented<SortKey> label="Sort decks" value={sort} onChange={onSort} className="shrink-0" options={SORTS} />
      {archivedCount || showArchived ? (
        <Button variant="ghost" size="sm" aria-label={`Archived (${archivedCount})`} aria-pressed={showArchived} onClick={() => onShowArchived(!showArchived)} className={cn("shrink-0 font-normal", showArchived ? "bg-whisper text-ink" : "text-ink-muted")}>
          Archived ({archivedCount})
        </Button>
      ) : null}
    </div>
  );
}

/** A date as Explorer's Date modified column shows it. */
export function modified(iso: string): string {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "";
}

const ROW = "grid grid-cols-[minmax(0,1fr)_3.75rem_8.5rem_3.5rem_5rem] items-center gap-x-3 px-4 py-2";

/** The column headings above the rows. */
export function ColumnHeads() {
  return (
    <div className={cn(ROW, "border-b border-line-soft py-1.5 text-[11px] text-ink-faint")}>
      <span>Name</span>
      <span />
      <span>Date modified</span>
      <span>Type</span>
      <span>Address</span>
    </div>
  );
}

/**
 * One folder, a row like a deck's: the folder icon, its name, the newest edit
 * of its decks and how many it holds. Clicking it opens the folder.
 */
export function FolderItem({ name, decks, onOpen }: { name: string; decks: DeckRow[]; onOpen: (name: string) => void }) {
  const newest = decks.reduce((a, d) => (d.editedAt > a ? d.editedAt : a), "");
  return (
    <li>
      <button type="button" onClick={() => onOpen(name)} aria-label={`Open folder ${name}`} className={cn(ROW, "w-full text-left hover:bg-whisper")}>
        <span className="flex min-w-0 items-center gap-2.5">
          <Folder aria-hidden className="size-4 shrink-0 fill-folder text-folder" />
          <span className="truncate font-medium">{name}</span>
        </span>
        <span className="num text-right text-[11px] text-ink-faint">{decks.length} {decks.length === 1 ? "deck" : "decks"}</span>
        <span className="num text-[12px] text-ink-muted">{modified(newest)}</span>
        <span className="text-[12px] text-ink-muted">Folder</span>
        <span />
      </button>
    </li>
  );
}

/**
 * One deck: its icon and title, the archive and move buttons, its last edit
 * and its token, all one link. The buttons show on hover or keyboard focus, just left of the token.
 *
 * @param props.onArchive - called with the deck when its button is clicked.
 * @param props.onMove - called with the deck and its new folder when moved.
 */
export function DeckItem({ deck, folders, onArchive, onMove }: { deck: DeckRow; folders: string[]; onArchive: (deck: DeckRow) => void; onMove: (deck: DeckRow, folder: string | null) => void }) {
  const verb = deck.archived ? "Unarchive" : "Archive";
  const click = (e: MouseEvent) => (e.preventDefault(), e.stopPropagation(), onArchive(deck));
  return (
    <li className="group">
      <a href={at(`${deck.token}/`)} className={cn(ROW, "hover:bg-whisper")}>
        <span className="flex min-w-0 items-center gap-2.5">
          <Presentation aria-hidden className="size-4 shrink-0 text-ink-faint" />
          <span className={cn("truncate font-medium", deck.archived && "text-ink-muted")}>{deck.title}</span>
        </span>
        <span className="flex items-center justify-end gap-1">
        <Tip label={verb}>
          <button type="button" aria-label={`${verb} ${deck.title}`} onClick={click} className="-my-1.5 flex size-7 shrink-0 items-center justify-center rounded-chip text-ink-muted opacity-0 transition-[opacity,background-color,color] duration-[120ms] hover:bg-line-soft hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [&_svg]:size-3.5">
            {deck.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
          </button>
        </Tip>
        <MoveDeck deck={deck} folders={folders} onMove={onMove} />
        </span>
        <span className="num text-[12px] text-ink-muted">{modified(deck.editedAt)}</span>
        <span className="text-[12px] text-ink-muted">Deck</span>
        <span className="num text-[11px] text-ink-faint">/{deck.token}/</span>
      </a>
    </li>
  );
}
