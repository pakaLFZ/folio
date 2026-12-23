/**
 * The new-comment input: the shared input bar alone, attached beside the
 * region it is about, with no card, head line, close button or pointer. It
 * follows the slide as the window and panels change; below 900 px it docks to
 * the foot of the window. Esc discards the draft. A press anywhere else
 * leaves it: an empty draft is discarded, one with text or files is sent. It
 * passes `floating` so the bar itself is matte glass, with the `--glass-lift`
 * shadow, and reads as lifted above the slide; the Comments tab and thread reply bars
 * stay flat. With the Region tool and nothing drafted the same bar follows the
 * pointer, ready to type in (`cursorBar.ts`); a comment started so stays at the
 * point it was started on until a region is drawn. The bar belongs to its
 * draft, not to the current slide: scrolling to another page keeps it.
 */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { marksBounds, type Box, type Pack } from "@folio/core";
import type { DeckState } from "../editor/deckState";
import { cn } from "../ui/cn";
import { besideCursor, freeScene, inItsBox, placeBubble, type Placement, type Rect } from "./bubblePlace";
import { Composer } from "./Composer";
import { spotAt, useFollowPointer, usePointer, type Spot } from "./cursorBar";
import type { CommentsModel, DraftState } from "./useComments";

const BUBBLE_WIDTH = 320;
const DOCK_BELOW_PX = 900;
const EDGE = 12;
const TOP_ROW = 60;
const STAYS_WITH_DRAFT = '[data-sketch-input], [data-chrome="sketch-toolbar"], [data-chrome="zoom"], [data-pan-hand]';
const ON_THE_SLIDE = "[&_p]:w-fit [&_p]:rounded-chip [&_p]:border [&_p]:border-line [&_p]:bg-raised [&_p]:py-0.5";

/** The slide being commented on: the column draws several pages, so it is named, never the first one found. */
const slideOf = (id: string): Element | null => document.querySelector(`main .folio-slide[data-slide="${CSS.escape(id)}"]`);

/** The anchor box on screen, from its slide's drawn rectangle. */
function onScreen(slide: string, anchor: Box, canvas: Pack["canvas"]): Rect | null {
  const r = slideOf(slide)?.getBoundingClientRect();
  if (!r) return null;
  const k = r.width / canvas.w;
  return { left: r.left + anchor[0] * k, top: r.top + anchor[1] * k, right: r.left + (anchor[0] + anchor[2]) * k, bottom: r.top + (anchor[1] + anchor[3]) * k };
}

/** The scene left free by what is drawn around it now. */
function sceneNow(): Rect {
  const rect = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
  return freeScene({ rail: rect('nav[aria-label="Slides"]'), panel: rect('aside[aria-label="Deck panel"]'), tools: rect('[aria-label="Sketch tool"]') }, { w: innerWidth, h: innerHeight }, EDGE, TOP_ROW);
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
 * @param point - whether the anchor is the point a comment was started on, where the bar stays as it was beside the pointer.
 * @param off - no placement: the bar is docked, or follows the pointer.
 * @returns the placement, or null while off or not yet measured.
 */
function usePlacement(ref: RefObject<HTMLElement | null>, slide: string, anchor: Box, canvas: Pack["canvas"], point: boolean, off: boolean): Placement | null {
  const [place, setPlace] = useState<Placement | null>(null);
  const key = anchor.join(",");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || off) return setPlace(null);
    const update = () => {
      const sel = onScreen(slide, anchor, canvas);
      const viewport = { left: EDGE, top: EDGE, right: innerWidth - EDGE, bottom: innerHeight - EDGE };
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      if (sel) setPlace(inItsBox(el, point ? besideCursor({ x: sel.left, y: sel.top }, size, { w: innerWidth, h: innerHeight }) : placeBubble(sel, size, [sceneNow(), viewport])));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const page = slideOf(slide)?.parentElement;
    if (page) ro.observe(page);
    addEventListener("resize", update);
    addEventListener("scroll", update, true);
    return () => (ro.disconnect(), removeEventListener("resize", update), removeEventListener("scroll", update, true));
  }, [slide, key, canvas, point, off]);
  return place;
}

/** Esc anywhere, while the bar is open. */
function useEscape(discard: () => void): void {
  const latest = useRef(discard);
  latest.current = discard;
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && latest.current();
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
}

/**
 * Call `leave` on a primary press outside the bar that does not continue the
 * draft: the slide (a new region or mark), the sketch toolbar, the zoom chip
 * and a Shift or middle-button pan all stay.
 */
function useClickAway(ref: RefObject<HTMLElement | null>, leave: (target: Element) => void): void {
  const latest = useRef(leave);
  latest.current = leave;
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const target = e.target;
      if (e.button !== 0 || e.shiftKey || !(target instanceof Element) || ref.current?.contains(target) || target.closest(STAYS_WITH_DRAFT)) return;
      latest.current(target);
    };
    addEventListener("pointerdown", on, true);
    return () => removeEventListener("pointerdown", on, true);
  }, [ref]);
}

/**
 * The bubble, shown in Edit while there is a draft, and beside the
 * pointer while the Region tool waits for one.
 *
 * @param props.model - the comments model; the draft is its draft.
 * @param props.onSlide - makes a slide the current one, for a comment started on another page of the column.
 */
export function CommentBubble({ model, state, pack, onSlide }: { model: CommentsModel; state: DeckState; pack: Pack; onSlide: (id: string) => void }) {
  const pointer = usePointer();
  const edit = state.mode === "edit";
  const draft = edit ? model.draft : null;
  const point = draft && !draft.region && !draft.marks.length ? draft.point : undefined;
  const anchor: Box | null = draft ? (draft.region ?? marksBounds(draft.marks) ?? (point ? [...point, 0, 0] : null)) : null;
  const composing = !!draft && (model.tool === "region" || (model.tool === "cursor" && (!!draft.marks.length || !!draft.region || !!point || !!draft.text || !!draft.uploads.length))) && (!!anchor || !!draft.text || !!draft.uploads.length);
  const waiting = edit && model.tool === "region" && !draft && !state.shapeTool && !state.textTool;
  if (!composing && !waiting) return null;
  return <Bubble model={model} draft={draft} anchor={anchor} pack={pack} slides={state.slides} pointer={pointer} onSlide={onSlide} />;
}

interface BubbleProps {
  model: CommentsModel;
  draft: DraftState | null;
  anchor: Box | null;
  pack: Pack;
  slides: DeckState["slides"];
  pointer: RefObject<{ x: number; y: number }>;
  onSlide: (id: string) => void;
}

/**
 * The spot a comment was started on by typing, while its draft is still about
 * just that, and the draft edit that starts one.
 */
function useSpot({ model, draft, pack, slides, pointer, onSlide }: BubbleProps): [Spot | null, (update: (d: DraftState) => DraftState) => void] {
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => void (draft || setSpot(null)), [draft]);
  const about = spot && draft && draft.slide === spot.slide && !draft.marks.length && String(draft.region) === String(spot.region);
  const edit = (update: (d: DraftState) => DraftState) => {
    if (draft) return model.editDraft(update, true);
    const at = spotAt(pointer.current, slides, pack);
    if (at) onSlide(at.slide);
    setSpot(at);
    model.editDraft((d) => update({ ...d, region: at?.region ?? null, ...(at?.on ? { point: at.point } : {}) }));
  };
  return [about ? spot : null, edit];
}

/** The bar itself; takes focus whenever its selection changes. */
function Bubble(props: BubbleProps) {
  const { model, draft, anchor, pack, pointer } = props;
  const ref = useRef<HTMLElement>(null);
  const narrow = useDocked();
  const [spot, edit] = useSpot(props);
  const following = !draft;
  const docked = narrow && !following && !spot;
  const box: Box = spot ? [...spot.point, 0, 0] : (anchor ?? [pack.canvas.w, 0, 0, 0]);
  const place = usePlacement(ref, draft?.slide ?? "", box, pack.canvas, !!spot || (!!draft?.point && !box[2] && !box[3]), docked || following);
  useFollowPointer(ref, following, pointer);
  const focusKey = draft ? `${draft.id}:${box.join(",")}:${draft.marks.length}` : "";
  useLayoutEffect(() => void (focusKey && ref.current?.querySelector<HTMLElement>("textarea, input:not([type=file])")?.focus({ preventScroll: true })), [focusKey]);
  const leaving = useRef(false);
  useEscape(() => (draft ? void model.discardDraft() : model.setTool("cursor")));
  useClickAway(ref, () => {
    if (leaving.current || !draft) return;
    leaving.current = true;
    const kept = !!draft.text.trim() || draft.uploads.length > 0;
    void (kept ? model.send() : model.discardDraft()).finally(() => (leaving.current = false));
  });
  return (
    <section
      ref={ref}
      role="dialog"
      aria-label="New comment"
      data-following={following || undefined}
      className={cn("fixed z-[26]", ON_THE_SLIDE, following && "pointer-events-none", docked && "inset-x-3 bottom-3", !docked && !following && !place && "opacity-0")}
      style={docked ? undefined : { width: BUBBLE_WIDTH, ...(following ? {} : { left: place?.x ?? 0, top: place?.y ?? 0 }) }}
    >
      <Composer
        text={draft?.text ?? ""}
        onText={(t) => edit((x) => ({ ...x, text: t }))}
        uploads={draft?.uploads ?? []}
        onUploads={(u) => edit((x) => ({ ...x, uploads: u }))}
        upload={model.upload}
        uploadUrl={model.uploadUrl}
        onSend={() => void model.send()}
        sendLabel="Send"
        placeholder={following ? "Type a comment, or drag a box" : "What should change here?"}
        floating
      />
    </section>
  );
}
