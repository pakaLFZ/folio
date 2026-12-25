/**
 * The slides being dragged, drawn as cards in the pointer's place: the grabbed
 * slide in front, up to two more fanned behind it, and how many there are on
 * the front one. The cards gather from their places in the list, follow the
 * pointer, and are dealt back into their slots when it lets go. They move by
 * their own style, not through React, so they keep up with the pointer.
 */
import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { GLIDE_EASE, reducedMotion } from "./useGlide";
import type { RailDrag } from "./useRailDrag";

const GATHER_MS = 200;
const DEAL_MS = 220;
/** How each card of the stack lies, front first. */
const FAN = ["translate(0px, 0px) rotate(0deg)", "translate(7px, 6px) rotate(3deg)", "translate(-5px, 9px) rotate(-3.5deg)"];

const placeOf = (list: HTMLElement, id: string) => list.querySelector<HTMLElement>(`[data-rail-slide="${CSS.escape(id)}"] [data-thumb]`);

/**
 * The stack.
 *
 * @param props.list - the rail's list, where the cards come from and go to.
 * @param props.size - a thumbnail's size.
 * @param props.draw - draws a slide at that size.
 * @param props.onLanded - called once the cards are in their slots.
 */
export function RailStack({ drag, list, size, draw, onLanded }: { drag: RailDrag; list: RefObject<HTMLElement | null>; size: { w: number; h: number }; draw: (id: string) => ReactNode; onLanded: () => void }) {
  const stack = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  /** The stack's own origin in the window (a host may hold the page in a moved box), and where it is now. */
  const at = useRef({ ox: 0, oy: 0, x: 0, y: 0 });
  useLayoutEffect(() => {
    if (drag.landing) return;
    const el = stack.current!;
    el.style.transform = "";
    const own = el.getBoundingClientRect();
    Object.assign(at.current, { ox: own.left, oy: own.top });
    let frame = 0;
    const follow = () => {
      Object.assign(at.current, { x: drag.pointer.x - drag.hold.x, y: drag.pointer.y - drag.hold.y });
      el.style.transform = `translate3d(${at.current.x - at.current.ox}px, ${at.current.y - at.current.oy}px, 0)`;
      frame = requestAnimationFrame(follow);
    };
    const starts = drag.cards.map((id) => placeOf(list.current!, id)?.getBoundingClientRect());
    follow();
    if (!reducedMotion()) {
      cards.current.forEach((card, i) => {
        const from = starts[i];
        if (card && i && from) card.animate([{ transform: `translate(${from.left - at.current.x}px, ${from.top - at.current.y}px)` }, { transform: FAN[i]! }], { duration: GATHER_MS, easing: GLIDE_EASE });
      });
    }
    return () => cancelAnimationFrame(frame);
  }, [drag.landing]);
  useLayoutEffect(() => {
    if (!drag.landing) return;
    if (reducedMotion()) return onLanded();
    const deals = cards.current.flatMap((card, i) => {
      // The cards' own thumbnails are in their slots by now, hidden, and nothing else moves them.
      const to = card && placeOf(list.current!, drag.cards[i]!)?.getBoundingClientRect();
      return card && to ? [card.animate([{ transform: getComputedStyle(card).transform }, { transform: `translate(${to.left - at.current.x}px, ${to.top - at.current.y}px)`, boxShadow: "none" }], { duration: DEAL_MS, easing: GLIDE_EASE, fill: "forwards" })] : [];
    });
    let live = true;
    void Promise.allSettled(deals.map((a) => a.finished)).then(() => live && onLanded());
    return () => void (live = false);
  }, [drag.landing]);
  return createPortal(
    <div ref={stack} aria-hidden data-rail-stack={drag.ids.length} className="pointer-events-none fixed left-0 top-0 z-[60]" style={{ width: size.w, height: size.h }}>
      {drag.cards.map((id, i) => (
        <div key={id} ref={(el) => void (cards.current[i] = el)} className="absolute inset-0 bg-paper shadow-[var(--card-lift)] outline outline-1 outline-line-strong" style={{ zIndex: drag.cards.length - i, transform: FAN[i] }}>
          {draw(id)}
          {i === 0 && drag.ids.length > 1 ? <span data-stack-count className={`num absolute -right-2.5 -top-2.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-ink px-1.5 text-[13px] font-semibold text-on-ink ring-2 ring-surface transition-opacity duration-[120ms] ${drag.landing ? "opacity-0" : ""}`}>{drag.ids.length}</span> : null}
        </div>
      ))}
    </div>,
    document.body,
  );
}
