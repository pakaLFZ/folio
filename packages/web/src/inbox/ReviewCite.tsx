/**
 * A review card's line on the board: who wrote the review and the pages its
 * first message cites, as chips (`spec/comments/reviews.md`). The chips are
 * not links here: the card itself is one, and opens the review's chat.
 */
import type { InboxRow } from "@folio/core";
import { PageChip } from "../comments/CiteText";

/**
 * The line, or nothing for a comment.
 *
 * @param props.row - the board row.
 */
export function ReviewCite({ row }: { row: InboxRow }) {
  if (row.kind !== "review") return null;
  const agent = row.authors[0] ?? "agent";
  return (
    <span className="mt-1 flex flex-wrap items-center gap-0.5 text-[10px] text-ink-muted" data-review-of={agent}>
      <span className="num mr-0.5">review by {agent}</span>
      {(row.cites ?? []).map((c) => <PageChip key={c.slide} cite={c} deck={{ order: [] }} className="mx-0" />)}
    </span>
  );
}
