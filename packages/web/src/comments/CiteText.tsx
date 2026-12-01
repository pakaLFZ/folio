/**
 * Message text with its page cites (`@s012`, `spec/comments/reviews.md`)
 * drawn as small page chips ("p. 12") whose tooltip is the slide's title. In
 * the editor a chip moves to the slide (`onCite`); on the board it is a link
 * (`href`). A token that names no slide of the deck stays plain text.
 */
import { citeParts, citePartsByPage, type PageCite } from "@folio/core";
import { cn } from "../ui/cn";
import { Tip } from "../ui/tooltip";

/** The deck a message's cites are read against. */
export interface CiteDeck {
  /** Slide ids in presentation order. */
  order: readonly string[];
  /** Slide titles by id, for the chips' tooltips. */
  titles?: Record<string, string | undefined>;
  /** Called with the cited slide when a chip is pressed (the editor). */
  onCite?: (slide: string) => void;
  /** The address a chip links to (the board). */
  href?: (slide: string) => string;
  /** Page numbers by slide id, read instead of `order` (a board row knows only its cited pages). */
  pages?: Readonly<Record<string, number>>;
  /** The chips sit inside another link (a board card): drawn as a span that follows `href` itself. */
  nested?: boolean;
}

/**
 * Follow an address the way a plain link click would, so the in-place
 * navigation (`nav.ts`) picks it up: a detached anchor, clicked.
 */
function follow(href: string): void {
  const a = document.createElement("a");
  a.href = href;
  document.body.append(a);
  a.click();
  a.remove();
}

const CHIP = "num mx-0.5 inline-flex items-baseline rounded-chip border border-line bg-raised px-1 text-[10px] leading-4 text-ink-muted no-underline transition-colors duration-[120ms] hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-ink";

/**
 * One page chip.
 *
 * @param props.cite - the cited slide and its page.
 * @param props.deck - how the chip acts and its tooltip.
 */
export function PageChip({ cite, deck, className }: { cite: PageCite; deck: CiteDeck; className?: string }) {
  const title = deck.titles?.[cite.slide];
  const label = `p. ${cite.page}`;
  const name = `Page ${cite.page}${title ? `, ${title}` : ""}`;
  const go = (e: { preventDefault: () => void; stopPropagation: () => void }) => (e.preventDefault(), e.stopPropagation(), follow(deck.href!(cite.slide)));
  const chip = deck.href && deck.nested ? (
    <span role="link" tabIndex={0} data-cite={cite.slide} data-href={deck.href(cite.slide)} aria-label={name} onClick={go} onKeyDown={(e) => e.key === "Enter" && go(e)} className={cn(CHIP, "cursor-pointer", className)}>{label}</span>
  ) : deck.href ? (
    <a href={deck.href(cite.slide)} data-cite={cite.slide} aria-label={name} onClick={(e) => e.stopPropagation()} className={cn(CHIP, className)}>{label}</a>
  ) : deck.onCite ? (
    <button type="button" data-cite={cite.slide} aria-label={name} onClick={(e) => (e.stopPropagation(), deck.onCite!(cite.slide))} className={cn(CHIP, "cursor-pointer", className)}>{label}</button>
  ) : (
    <span data-cite={cite.slide} aria-label={name} className={cn(CHIP, className)}>{label}</span>
  );
  return <Tip label={title || cite.slide}>{chip}</Tip>;
}

/**
 * The text with its cites as chips.
 *
 * @param props.text - the message text.
 * @param props.deck - the deck order, titles and what a chip does.
 */
export function CiteText({ text, deck }: { text: string; deck: CiteDeck }) {
  return <>{(deck.pages ? citePartsByPage(text, deck.pages) : citeParts(text, deck.order)).map((p, i) => ("text" in p ? <span key={i}>{p.text}</span> : <PageChip key={i} cite={p.cite} deck={deck} />))}</>;
}
