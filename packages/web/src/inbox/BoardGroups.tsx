/**
 * Where a card sits, as people count it: the page ("p. 12", its slide's place
 * in the deck order) with the slide id after it, and the board's "Group cards
 * by page", which puts one slide's cards together under a small header.
 */
import type { ReactNode } from "react";
import { pageGroups, type InboxRow } from "@folio/core";
import { cn } from "../ui/cn";

/**
 * The page and slide id: "p. 12 · s029", or the id alone when the slide is no
 * longer in the deck.
 *
 * @param props.page - the slide's page, or null.
 * @param props.slide - the slide id.
 * @param props.className - the ink of the page (the id is always the faint ink).
 */
export function PageLabel({ page, slide, className }: { page: number | null; slide: string; className?: string }) {
  if (page === null) return <span className={cn("num shrink-0", className)}>{slide}</span>;
  return (
    <span className={cn("num shrink-0", className)}>
      p. {page}<span className="text-ink-faint"> · {slide}</span>
    </span>
  );
}

/** A group's header row inside a column: the deck (when several show), then the page and slide. */
function GroupHeader({ row, deckShown }: { row: Pick<InboxRow, "deckTitle" | "page" | "slide">; deckShown: boolean }) {
  return (
    <li role="presentation" data-page-group={row.slide} className="flex items-center gap-1.5 px-1 pt-1.5 text-[11px] text-ink-muted first:pt-0">
      {deckShown ? <span className="truncate">{row.deckTitle}</span> : null}
      <PageLabel page={row.page} slide={row.slide} className="text-ink-muted" />
    </li>
  );
}

/**
 * A column's cards in the order they are drawn: grouped by page when asked.
 *
 * @param rows - the column's cards, in its own order.
 * @param grouped - whether to group them by page.
 * @returns the cards in drawing order.
 */
export function drawOrder(rows: InboxRow[], grouped: boolean): InboxRow[] {
  return grouped ? pageGroups(rows).flatMap((g) => g.rows) : rows;
}

/**
 * A column's cards, each drawn by `card`, under page headers when grouped.
 *
 * @param props.rows - the cards, in the column's order.
 * @param props.grouped - whether to group them by page.
 * @param props.deckShown - whether a header names the deck.
 * @param props.card - draws one card.
 */
export function GroupedCards({ rows, grouped, deckShown, card }: { rows: InboxRow[]; grouped: boolean; deckShown: boolean; card: (row: InboxRow) => ReactNode }) {
  if (!grouped) return <>{rows.map(card)}</>;
  return (
    <>
      {pageGroups(rows).map((g) => [<GroupHeader key={`page:${g.deck}:${g.slide}`} row={g.rows[0]!} deckShown={deckShown} />, ...g.rows.map(card)])}
    </>
  );
}
