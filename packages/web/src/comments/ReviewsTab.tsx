/**
 * The Reviews list, the panel in Review mode (`spec/comments/reviews.md`):
 * every open review of the deck, whatever slide is open, grouped by the agent
 * that wrote it (its name and count over its cards). A card is the Comments
 * tab's card: its anchor page, the agent's first message with each `@s012`
 * cite as a page chip, the unread bell and the hover Resolve. Pressing a
 * card moves the editor to its anchor slide and opens the full chat with the
 * input bar; pressing a chip moves to the cited slide. The card anchored on
 * the open slide is marked.
 */
import type { KeyboardEvent } from "react";
import type { DeckState, DeckStore } from "../editor/deckState";
import { NO_SELECTION } from "../editor/railSelection";
import { cn } from "../ui/cn";
import { bubbleClass, Chat } from "./Chat";
import { CiteText, type CiteDeck } from "./CiteText";
import { ResolveButton, UnreadBell } from "./CommentsTab";
import type { CommentsModel, CommentView } from "./useComments";

/**
 * Move the editor to a slide, as an in-deck link does.
 *
 * @param slide - the slide id.
 */
export function goToSlide(store: DeckStore, slide: string): void {
  if (!store.get().manifest.some((m) => m.id === slide)) return;
  store.set((s) => ({ ...s, current: slide, selectedSlot: null, selection: NO_SELECTION }));
  void store.ensure(slide);
}

/**
 * The open reviews by agent, each agent's cards by anchor page then age.
 *
 * @returns one group per agent, in the order of each one's first card.
 */
export function reviewGroups(comments: CommentView[], order: readonly string[]): { agent: string; reviews: CommentView[] }[] {
  const page = (c: CommentView) => order.indexOf(c.slide);
  const open = comments.filter((c) => c.kind === "review" && c.status !== "resolved").sort((a, b) => page(a) - page(b) || a.createdAt.localeCompare(b.createdAt));
  const groups = new Map<string, CommentView[]>();
  for (const c of open) {
    const agent = c.thread[0]?.author ?? "agent";
    groups.set(agent, [...(groups.get(agent) ?? []), c]);
  }
  return [...groups].map(([agent, reviews]) => ({ agent, reviews }));
}

/** One review card. */
function ReviewCard({ c, model, deck, here, selected, onSelect }: { c: CommentView; model: CommentsModel; deck: CiteDeck; here: boolean; selected: boolean; onSelect: () => void }) {
  const first = c.thread[0];
  const unread = !selected && !!c.unread;
  const page = deck.order.indexOf(c.slide) + 1;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    onSelect();
  };
  return (
    <li data-review={c.id} data-slide={c.slide} aria-current={here || undefined} aria-expanded={selected} tabIndex={0} onClick={onSelect} onKeyDown={onKeyDown} className={cn("group relative flex min-w-0 cursor-pointer flex-col gap-2 rounded-card border p-2.5 transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", selected ? "border-line-strong bg-whisper" : here ? "border-line-strong" : "border-line hover:border-line-strong")}>
      <ResolveButton c={c} model={model} />
      {unread ? <UnreadBell /> : null}
      <div className="flex min-w-0 flex-col items-start gap-1 pl-8">
        <span className="num flex items-center gap-1.5 text-[11px] text-ink-muted">
          {here ? <span aria-label="Open slide" className="size-1.5 rounded-full bg-ink" /> : null}
          {page > 0 ? `p. ${page}` : c.slide}
          {c.orphaned ? <span className="text-danger">{c.orphaned}</span> : null}
        </span>
        {first?.text ? <p className={cn(bubbleClass(false), "max-w-full")}><CiteText text={first.text} deck={deck} /></p> : null}
      </div>
      {selected ? (
        <div className="cursor-auto" onClick={(e) => e.stopPropagation()}>
          <Chat comment={c} compact from={1} openOnClick={false} renderText={(text) => <CiteText text={text} deck={deck} />} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * The list.
 *
 * @param props.model - the comments model; reviews are its `kind: "review"` records.
 */
export function ReviewsTab({ store, state, model }: { store: DeckStore; state: DeckState; model: CommentsModel }) {
  const order = state.manifest.map((m) => m.id);
  const deck: CiteDeck = { order, titles: Object.fromEntries(state.manifest.map((m) => [m.id, m.title])), onCite: (slide) => goToSlide(store, slide) };
  const groups = reviewGroups(model.comments, order);
  const select = (c: CommentView) => {
    goToSlide(store, c.slide);
    model.setFocus(model.focus === c.id ? null : c.id);
  };
  if (!groups.length) return <p className="py-3 text-[12px] text-ink-faint">No reviews yet. Agents write them with folio review add.</p>;
  return (
    <div className="flex flex-col gap-3 py-2">
      {groups.map((g) => (
        <section key={g.agent} aria-label={`Reviews by ${g.agent}`} className="flex flex-col gap-2">
          <h3 className="flex items-baseline gap-2 text-[12px] font-medium">{g.agent}<span className="num text-[11px] font-normal text-ink-faint">{g.reviews.length}</span></h3>
          <ul className="flex flex-col gap-2">
            {g.reviews.map((c) => <ReviewCard key={c.id} c={c} model={model} deck={deck} here={c.slide === state.current} selected={model.focus === c.id} onSelect={() => select(c)} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
