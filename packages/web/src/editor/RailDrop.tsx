/**
 * Dragging slides in the rail. The dragged thumbnails dim in place; a
 * horizontal insertion line, 2 px in ink with end caps, marks the gap the
 * pointer is nearest, and that gap is where the slides land. A drag of
 * several slides carries a small "N slides" stack instead of the browser's
 * picture of one thumbnail. Near the rail's top and bottom edges the list
 * scrolls.
 */
import { useRef, useState, type DragEvent, type RefObject } from "react";
import { api } from "../api";
import type { DeckState, DeckStore } from "./deckState";
import { landingOf, selectedIds } from "./railSelection";
import { slidesLabel } from "./slideCommands";

const EDGE = 48;
const MAX_SCROLL_STEP = 18;

interface Line {
  gap: number;
  top: number;
  left: number;
  width: number;
}

/** The gap nearest a pointer height: 0 above the first slide, n after the last. */
function gapAt(buttons: HTMLElement[], y: number): number {
  const i = buttons.findIndex((b) => {
    const r = b.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });
  return i < 0 ? buttons.length : i;
}

/** Where the line for a gap sits, in the list's scrolled coordinates. */
function lineAt(list: HTMLElement, buttons: HTMLElement[], gap: number): Line {
  const box = list.getBoundingClientRect();
  const previous = gap > 0 ? buttons[gap - 1]!.getBoundingClientRect() : null;
  const next = gap < buttons.length ? buttons[gap]!.getBoundingClientRect() : null;
  const edge = previous && next ? (previous.bottom + next.top) / 2 : next ? next.top : previous!.bottom;
  const thumb = (buttons[Math.min(gap, buttons.length - 1)]!.querySelector("[data-thumb]") ?? buttons[0]!).getBoundingClientRect();
  return { gap, top: edge - box.top + list.scrollTop, left: thumb.left - box.left, width: thumb.width };
}

/** Scroll the list when the pointer is near its top or bottom edge. */
function autoScroll(list: HTMLElement, y: number): void {
  const box = list.getBoundingClientRect();
  const into = y < box.top + EDGE ? -(box.top + EDGE - y) : y > box.bottom - EDGE ? y - (box.bottom - EDGE) : 0;
  if (into) list.scrollTop += Math.sign(into) * Math.ceil((Math.min(Math.abs(into), EDGE) / EDGE) * MAX_SCROLL_STEP);
}

/** A small lifted stack naming how many slides are being dragged, used as the drag image. */
function stackImage(e: DragEvent, count: number): void {
  const chip = document.createElement("div");
  chip.className = "fixed -top-[200px] left-0 flex items-center gap-2 rounded-control border border-line-strong bg-raised py-1.5 pl-2 pr-2.5 text-[12px] text-ink";
  chip.innerHTML = '<span class="relative block h-[18px] w-6"><span class="absolute left-1 top-0 block h-3.5 w-5 rounded-[2px] border border-line-strong bg-paper"></span><span class="absolute left-0 top-1 block h-3.5 w-5 rounded-[2px] border border-ink bg-paper"></span></span>';
  chip.append(slidesLabel(count));
  document.body.append(chip);
  e.dataTransfer.setDragImage(chip, 14, 14);
  setTimeout(() => chip.remove(), 0);
}

/**
 * The rail's drag state and handlers.
 *
 * @param list - the scrolling list that holds the thumbnails.
 * @returns the dragged ids, the line to draw, and handlers for the
 *   thumbnails (`start`, `end`) and the list (`listProps`).
 */
export function useRailDrop(store: DeckStore, state: DeckState, list: RefObject<HTMLDivElement | null>) {
  const [dragging, setDragging] = useState<string[]>([]);
  const [line, setLine] = useState<Line | null>(null);
  const moving = useRef<string[]>([]);
  const buttons = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-rail-slide]") ?? [])];
  const end = () => (setDragging([]), setLine(null), (moving.current = []));
  const start = (e: DragEvent, id: string) => {
    const chosen = selectedIds(state);
    const ids = chosen.includes(id) ? chosen : [id];
    e.dataTransfer.setData("text/folio-slides", JSON.stringify(ids));
    e.dataTransfer.effectAllowed = "move";
    if (ids.length > 1) stackImage(e, ids.length);
    moving.current = ids;
    setDragging(ids);
  };
  const over = (e: DragEvent) => {
    if (!moving.current.length || !list.current) return;
    e.preventDefault();
    autoScroll(list.current, e.clientY);
    const all = buttons();
    const gap = gapAt(all, e.clientY);
    setLine(all.length && landingOf(state, gap, moving.current) !== undefined ? lineAt(list.current, all, gap) : null);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    const ids = moving.current;
    const before = ids.length ? landingOf(state, gapAt(buttons(), e.clientY), ids) : undefined;
    end();
    if (before !== undefined) void api.move(state.token, ids, before).catch((error: Error) => store.notify(`Move failed: ${error.message}`, "error"));
  };
  const leave = (e: DragEvent) => !list.current?.contains(e.relatedTarget as Node | null) && setLine(null);
  const scroll = () => {
    if (!list.current || !line) return;
    const all = buttons();
    if (all.length) setLine(lineAt(list.current, all, Math.min(line.gap, all.length)));
  };
  return { dragging, line, start, end, listProps: { onDragOver: over, onDrop: drop, onDragLeave: leave, onScroll: scroll } };
}

/** The insertion line: 2 px of ink across the thumbnail width, with short end caps. */
export function DropLine({ line }: { line: Line | null }) {
  if (!line) return null;
  return (
    <div aria-hidden data-drop-line className="pointer-events-none absolute z-[1] h-0.5 -translate-y-1/2 bg-ink" style={{ top: line.top, left: line.left, width: line.width }}>
      <span className="absolute -top-[3px] left-0 block h-2 w-0.5 bg-ink" />
      <span className="absolute -top-[3px] right-0 block h-2 w-0.5 bg-ink" />
    </div>
  );
}
