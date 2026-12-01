/**
 * A review card's message on the board (`spec/comments/reviews.md`): a quiet
 * "review" marker, then the message with each `@s012` cite drawn inline as
 * the Reviews panel's page chip. A chip opens the cited slide in Review mode;
 * the rest of the card opens the chat, as for a comment.
 */
import type { InboxRow } from "@folio/core";
import { at } from "../boot";
import { CiteText, type CiteDeck } from "../comments/CiteText";

/**
 * The message of a review card.
 *
 * @param props.row - a review's board row; its `cites` give the pages.
 * @returns the marker and the text with inline chips.
 */
export function ReviewText({ row }: { row: InboxRow }) {
  const deck: CiteDeck = {
    order: [],
    pages: Object.fromEntries((row.cites ?? []).map((c) => [c.slide, c.page])),
    href: (slide) => at(`${row.deck}/?${new URLSearchParams({ slide, mode: "review" })}`),
    nested: true,
  };
  return (
    <>
      <span className="num text-[10px] text-ink-faint" data-review-marker>review · </span>
      {row.lastMessage ? <CiteText text={row.lastMessage} deck={deck} /> : "(attachment)"}
    </>
  );
}
