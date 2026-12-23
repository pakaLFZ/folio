/**
 * Dragging slides in the rail as cards (spec/slides/editing.md): a press that
 * moves lifts the selected slides off the list into a stack that takes the
 * pointer's place (`RailStack.tsx`), the others make room for it, and letting
 * go deals the cards into that place. It follows the pointer itself rather
 * than the browser's drag and drop, which draws no cards of its own and which
 * the desktop app's window keeps from the page.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { DeckStore } from "./deckState";
import { movePages } from "./pages";
import { dragSlots, gapAt, gapLanding, homeGap, stackCards } from "./railGap";
import { autoScroll, slotAt } from "./railGrid";
import { selectedIds } from "./railSelection";

/** How far a press moves before it is a drag, in px. */
const THRESHOLD = 5;
/** How far outside the rail the stack may be held and still land in it, in px. */
const REACH_PX = 140;
const MOST_CARDS = 3;
const HELD_CLASS = "rail-holding";

export interface RailDrag {
  ids: string[];
  /** The slides drawn as the stack's cards, front first. */
  cards: string[];
  gap: number;
  /** Set once the stack is let go: the cards are on their way to their slots. */
  landing: boolean;
  /** Where each thumbnail was seen when the stack was let go, from the top of the list's window. */
  seen?: Map<string, number>;
  /** The pointer, live, and where on the front card it holds the stack. */
  pointer: { x: number; y: number };
  hold: { x: number; y: number };
}

const thumbOf = (list: HTMLElement, id: string) => list.querySelector<HTMLElement>(`[data-rail-slide="${CSS.escape(id)}"] [data-thumb]`);

/** One press: from the button going down to the stack being let go. */
class Press {
  private drag: RailDrag | null = null;
  private frame = 0;
  private home = 0;
  private half = 0;
  /** The slot it was taken from, until it has been held over another: a stack picked up and put down moves nothing. */
  private origin: number | null = null;
  private readonly pointer: { x: number; y: number };

  constructor(private readonly store: DeckStore, private readonly list: HTMLElement, private readonly id: string, private readonly from: { x: number; y: number }, private readonly show: (d: RailDrag | null) => void, private readonly over: () => void) {
    this.pointer = { ...from };
    addEventListener("pointermove", this.move);
    addEventListener("pointerup", this.up);
    addEventListener("pointercancel", this.cancel);
    addEventListener("blur", this.cancel);
    addEventListener("keydown", this.key, true);
  }

  private order = () => this.store.get().manifest.map((e) => e.id);

  private move = (e: PointerEvent) => {
    Object.assign(this.pointer, { x: e.clientX, y: e.clientY });
    if (!this.drag && Math.hypot(e.clientX - this.from.x, e.clientY - this.from.y) >= THRESHOLD) this.lift();
  };

  private lift(): void {
    const chosen = selectedIds(this.store.get());
    const ids = chosen.includes(this.id) ? chosen : [this.id];
    const box = thumbOf(this.list, this.id)?.getBoundingClientRect();
    if (!box) return this.cancel();
    this.home = homeGap(this.order(), ids);
    this.half = box.height / 2;
    const hold = { x: this.from.x - box.left, y: this.from.y - box.top };
    this.origin = slotAt(this.list, this.middle(hold));
    this.drag = { ids, cards: stackCards(ids, this.id, MOST_CARDS), gap: this.home, landing: false, pointer: this.pointer, hold };
    document.documentElement.classList.add(HELD_CLASS);
    this.show(this.drag);
    this.frame = requestAnimationFrame(this.follow);
  }

  /** The height of the front card's middle, which says where the stack is. */
  private middle = (hold: { y: number }) => this.pointer.y - hold.y + this.half;

  /** Every frame, so the list scrolls on while the stack is held still at its edge. */
  private follow = () => {
    if (!this.drag) return;
    const box = this.list.getBoundingClientRect();
    const near = this.pointer.x > box.left - REACH_PX && this.pointer.x < box.right + REACH_PX;
    if (near) autoScroll(this.list, this.pointer.y);
    const slot = slotAt(this.list, this.middle(this.drag.hold));
    if (slot !== this.origin) this.origin = null;
    const gap = near && this.origin === null ? gapAt(slot, this.order().length, this.drag.ids.length) : this.home;
    if (gap !== this.drag.gap) this.show((this.drag = { ...this.drag, gap }));
    this.frame = requestAnimationFrame(this.follow);
  };

  private up = () => this.release(true);
  private cancel = () => this.release(false);
  private key = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !this.drag) return;
    e.preventDefault();
    e.stopPropagation();
    this.cancel();
  };

  private release(drop: boolean): void {
    const { drag } = this;
    this.stop();
    if (!drag) return this.over();
    // The click that follows letting go is the drag's, not a choice of slide.
    const swallow = (e: MouseEvent) => (e.preventDefault(), e.stopPropagation());
    addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", swallow, true), 0);
    const there = drag.ids.filter((id) => this.order().includes(id));
    const before = drop ? gapLanding(this.order(), there, drag.gap) : undefined;
    const top = this.list.getBoundingClientRect().top + this.list.clientTop;
    const seen = new Map([...this.list.querySelectorAll<HTMLElement>("[data-rail-slide]")].map((el) => [el.dataset.railSlide!, el.getBoundingClientRect().top - top]));
    this.show({ ...drag, landing: true, seen });
    if (before !== undefined) movePages(this.store, there, before);
    this.over();
  }

  /** Let go of the window: nothing more is heard from it. */
  stop(): void {
    this.drag = null;
    cancelAnimationFrame(this.frame);
    document.documentElement.classList.remove(HELD_CLASS);
    removeEventListener("pointermove", this.move);
    removeEventListener("pointerup", this.up);
    removeEventListener("pointercancel", this.cancel);
    removeEventListener("blur", this.cancel);
    removeEventListener("keydown", this.key, true);
  }
}

/**
 * The rail's drag.
 *
 * @param list - the scrolling list that holds the thumbnails.
 * @returns the drag, if any; each slide's slot while the stack is held (null
 *   otherwise); `press` for a thumbnail's pointerdown; and `landed`, called
 *   once the cards have reached their slots.
 */
export function useRailDrag(store: DeckStore, order: string[], list: RefObject<HTMLDivElement | null>) {
  const [drag, setDrag] = useState<RailDrag | null>(null);
  const pressed = useRef<Press | null>(null);
  useEffect(() => () => pressed.current?.stop(), []);
  const press = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0 || e.pointerType === "touch" || !list.current || pressed.current) return;
    pressed.current = new Press(store, list.current, id, { x: e.clientX, y: e.clientY }, setDrag, () => (pressed.current = null));
  };
  const slots = drag && !drag.landing ? dragSlots(order, drag.ids, drag.gap) : null;
  return { drag, slots, press, landed: () => setDrag((d) => (d?.landing ? null : d)) };
}
