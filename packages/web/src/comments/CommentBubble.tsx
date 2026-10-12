/**
 * The new-comment bubble: the composer in a small glass card on the canvas,
 * beside the region it is about, with a pointer toward it. It follows the
 * slide as the window and panels change; below 900 px it docks to the foot of
 * the window as a sheet. Esc or the close button discards the draft.
 */
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { intersectingSlots, marksBounds, type Box, type Pack } from "@folio/core";
import type { DeckState } from "../editor/deckState";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { placeBubble, type Placement, type Rect } from "./bubblePlace";
import { Composer } from "./Composer";
import type { CommentsModel, DraftState } from "./useComments";

const BUBBLE_WIDTH = 320;
const DOCK_BELOW_PX = 900;
const EDGE = 12;
const TOP_ROW = 60;

/** The anchor box on screen, from the slide's drawn rectangle. */
function onScreen(anchor: Box, canvas: Pack["canvas"]): Rect | null {
  const slide = document.querySelector("main .folio-slide");
  if (!slide) return null;
  const r = slide.getBoundingClientRect();
  const k = r.width / canvas.w;
  return { left: r.left + anchor[0] * k, top: r.top + anchor[1] * k, right: r.left + (anchor[0] + anchor[2]) * k, bottom: r.top + (anchor[1] + anchor[3]) * k };
}

/** The scene left free by the rail, the panel, the top row and the sketch toolbar. */
function freeScene(): Rect {
  const rail = document.querySelector('nav[aria-label="Slides"]')?.getBoundingClientRect();
  const panel = document.querySelector('aside[aria-label="Deck panel"]')?.getBoundingClientRect();
  const tools = document.querySelector('[aria-label="Sketch tool"]')?.getBoundingClientRect();
  return { left: rail ? rail.right + EDGE : EDGE, top: TOP_ROW, right: (panel ? panel.left : innerWidth) - EDGE, bottom: (tools ? tools.top : innerHeight) - EDGE };
}

/** True below the docking width. */
function useDocked(): boolean {
  const [docked, setDocked] = useState(() => innerWidth < DOCK_BELOW_PX);
  useEffect(() => {
    const on = () => setDocked(innerWidth < DOCK_BELOW_PX);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return docked;
}

/**
 * Keep the bubble beside its anchor through resizes, scrolls and zoom.
 *
 * @returns the placement, or null while docked or not yet measured.
 */
function usePlacement(ref: RefObject<HTMLElement | null>, anchor: Box, canvas: Pack["canvas"], docked: boolean): Placement | null {
  const [place, setPlace] = useState<Placement | null>(null);
  const key = anchor.join(",");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || docked) return setPlace(null);
    const update = () => {
      const sel = onScreen(anchor, canvas);
      const viewport = { left: EDGE, top: EDGE, right: innerWidth - EDGE, bottom: innerHeight - EDGE };
      if (sel) setPlace(placeBubble(sel, { w: el.offsetWidth, h: el.offsetHeight }, [freeScene(), viewport]));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const slide = document.querySelector("main .folio-slide")?.parentElement;
    if (slide) ro.observe(slide);
    addEventListener("resize", update);
    addEventListener("scroll", update, true);
    return () => (ro.disconnect(), removeEventListener("resize", update), removeEventListener("scroll", update, true));
  }, [key, canvas, docked]);
  return place;
}

/** Esc anywhere discards the draft while the bubble is open. */
function useEscape(discard: () => void): void {
  const latest = useRef(discard);
  latest.current = discard;
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && latest.current();
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
}

/** The small pointer on the edge facing the selection. */
function Pointer({ place }: { place: Placement }) {
  const along = place.tip - 7;
  const at = { right: { left: -7, top: along, turn: 0 }, left: { right: -7, top: along, turn: 180 }, below: { top: -7, left: along, turn: 90 }, above: { bottom: -7, left: along, turn: -90 } }[place.side];
  const { turn, ...edges } = at;
  return (
    <svg aria-hidden width={14} height={14} viewBox="0 0 14 14" className="pointer-events-none absolute" style={{ ...edges, transform: `rotate(${turn}deg)` }}>
      <path d="M7.5 0 L0.5 7 L7.5 14 Z" fill="var(--panel-fill)" />
      <path d="M7.5 0 L0.5 7 L7.5 14" fill="none" stroke="var(--glass-edge)" />
    </svg>
  );
}

/** What the draft is about, as the bubble's head. */
function whereOf(d: DraftState, state: DeckState, pack: Pack): string {
  const record = state.slides[d.slide];
  const layout = record?.spec ? pack.layouts[record.spec.elements[record.spec.root]?.type ?? ""] : undefined;
  const slots = d.region && layout ? intersectingSlots(d.region, layout) : [];
  const where = d.region ? (slots.length ? `Region over ${slots.join(", ")}` : "Region over no slot") : d.marks.length ? "Region: around the sketch" : "No region yet: drag on the slide";
  return `${where}${d.marks.length ? `, ${d.marks.length} mark${d.marks.length === 1 ? "" : "s"}` : ""}`;
}

/**
 * The bubble, shown in comment mode while this slide has a draft.
 *
 * @param props.model - the comments model; the draft is its draft.
 */
export function CommentBubble({ model, state, pack }: { model: CommentsModel; state: DeckState; pack: Pack }) {
  const draft = state.mode === "comment" && model.draft?.slide === state.current ? model.draft : null;
  const anchor = draft ? (draft.region ?? marksBounds(draft.marks)) : null;
  if (!draft || (!anchor && !draft.text && !draft.uploads.length)) return null;
  return <Bubble model={model} draft={draft} anchor={anchor ?? [pack.canvas.w, 0, 0, 0]} where={whereOf(draft, state, pack)} canvas={pack.canvas} />;
}

/** The card itself; takes focus whenever its selection changes. */
function Bubble({ model, draft, anchor, where, canvas }: { model: CommentsModel; draft: DraftState; anchor: Box; where: string; canvas: Pack["canvas"] }) {
  const ref = useRef<HTMLElement>(null);
  const docked = useDocked();
  const place = usePlacement(ref, anchor, canvas, docked);
  const focusKey = `${draft.id}:${anchor.join(",")}:${draft.marks.length}`;
  useLayoutEffect(() => ref.current?.querySelector<HTMLElement>("textarea, input:not([type=file])")?.focus({ preventScroll: true }), [focusKey]);
  useEscape(() => void model.discardDraft());
  return (
    <section
      ref={ref}
      role="dialog"
      aria-label="New comment"
      className={cn("glass fixed z-[26] space-y-1.5 p-2", docked ? "inset-x-0 bottom-0 rounded-t-[24px] px-3 pb-3" : "rounded-[14px]", !docked && !place && "opacity-0")}
      style={docked ? undefined : { left: place?.x ?? 0, top: place?.y ?? 0, width: BUBBLE_WIDTH }}
    >
      {place && !docked ? <Pointer place={place} /> : null}
      <div className="flex items-center gap-1 pl-1">
        <p className="min-w-0 flex-1 truncate text-[11px] text-ink-muted">{where}</p>
        <Button size="iconSm" aria-label="Discard comment" title="Discard (Esc)" onClick={() => void model.discardDraft()}><X /></Button>
      </div>
      <Composer
        text={draft.text}
        onText={(t) => model.editDraft((x) => ({ ...x, text: t }))}
        uploads={draft.uploads}
        onUploads={(u) => model.editDraft((x) => ({ ...x, uploads: u }))}
        upload={model.upload}
        uploadUrl={model.uploadUrl}
        onSend={() => void model.send()}
        sendLabel="Send"
        placeholder="What should change here?"
      />
    </section>
  );
}
