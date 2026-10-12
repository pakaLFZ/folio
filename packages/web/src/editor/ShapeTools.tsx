/**
 * Insert shape: the top row's group of shape tools in Edit, and the keys that
 * act on shapes. S, O, L and Shift+L pick a tool; V or Escape drops it. With a
 * shape selected, Delete removes it and the arrow keys nudge it (Shift: 10
 * pt) instead of archiving or changing the slide. Keys act only outside a text
 * slot, an input or a menu, as the comment tool keys do.
 */
import { Circle, Minus, MoveRight, Square } from "lucide-react";
import { useEffect } from "react";
import { Segmented } from "../ui/segmented";
import type { DeckState, DeckStore } from "./deckState";
import { deleteOps, moved, placeOps, propsOf, shapesOf, type ShapeKind } from "./shapeModel";
import { writeShape } from "./shapeWrites";

/** Each tool's key, as its tooltip names it. */
export const SHAPE_KEYS: Record<ShapeKind, string> = { rect: "S", ellipse: "O", line: "L", arrow: "Shift+L" };

const NUDGES: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Whether a key press belongs to text entry or an open menu. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName) || !!target.closest('[role="menu"],[role="dialog"]');
}

/** The tool a key asks for: a kind, null to drop the tool, undefined when the key is not a tool key. */
function toolOf(e: KeyboardEvent): ShapeKind | null | undefined {
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined;
  const key = e.key.toLowerCase();
  if (key === "l") return e.shiftKey ? "arrow" : "line";
  if (e.shiftKey) return undefined;
  return ({ s: "rect", o: "ellipse", v: null } as Record<string, ShapeKind | null>)[key];
}

/** Act on the selected shape: delete or nudge. Returns whether the key was taken. */
function actOnShape(store: DeckStore, e: KeyboardEvent): boolean {
  const s = store.get();
  const spec = s.current ? s.slides[s.current]?.spec : null;
  const name = s.selectedSlot;
  if (!spec || !s.current || !name || !shapesOf(propsOf(spec)).some((x) => x.name === name) || e.ctrlKey || e.metaKey || e.altKey) return false;
  const id = s.current;
  if (e.key === "Delete" || e.key === "Backspace") {
    void writeShape(store, id, name, (now) => deleteOps(now, name));
    store.set((x) => ({ ...x, selectedSlot: null }));
    return true;
  }
  const step = NUDGES[e.key];
  if (!step) return false;
  const by = e.shiftKey ? 10 : 1;
  void writeShape(store, id, name, (now) => {
    const shape = shapesOf(propsOf(now)).find((x) => x.name === name);
    return shape ? placeOps(now, moved(shape, step[0] * by, step[1] * by)) : [];
  });
  return true;
}

/** Handle one key press for shapes; returns whether it was taken. */
function onShapeKey(store: DeckStore, e: KeyboardEvent): boolean {
  const s = store.get();
  if (s.mode !== "edit" || e.defaultPrevented || typingIn(e.target)) return false;
  if (e.key === "Escape") {
    if (s.shapeTool) return store.set((x) => ({ ...x, shapeTool: null })), true;
    const selected = s.current && s.selectedSlot && s.slides[s.current]?.spec ? shapesOf(propsOf(s.slides[s.current]!.spec!)).some((x) => x.name === s.selectedSlot) : false;
    return selected ? (store.set((x) => ({ ...x, selectedSlot: null })), true) : false;
  }
  const tool = toolOf(e);
  if (tool !== undefined) {
    store.set((x) => ({ ...x, shapeTool: tool }));
    return tool !== null;
  }
  return actOnShape(store, e);
}

/**
 * Bind the shape keys, on the document's capture phase so they come before
 * the slide keys (Delete archives, arrows change slide) bound on the window.
 */
export function useShapeKeys(store: DeckStore): void {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!onShapeKey(store, e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    document.addEventListener("keydown", on, true);
    return () => document.removeEventListener("keydown", on, true);
  }, [store]);
}

/** The Insert shape group, shown in Edit. */
export function ShapeTools({ store, state }: { store: DeckStore; state: DeckState }) {
  useEffect(() => store.set((s) => (s.mode !== "edit" && s.shapeTool ? { ...s, shapeTool: null } : s)), [state.mode, store]);
  if (state.mode !== "edit") return null;
  return (
    <Segmented<ShapeKind | "">
      label="Insert shape"
      className="ml-[var(--gutter)]"
      itemClassName="size-[var(--corner-hit)] flex-none rounded-chip px-0"
      value={state.shapeTool ?? ""}
      onChange={(tool) => store.set((s) => ({ ...s, shapeTool: tool || null }))}
      options={[
        { value: "rect", label: <Square />, name: "Rectangle", title: `Rectangle: drag on the slide; Shift for a square (${SHAPE_KEYS.rect})` },
        { value: "ellipse", label: <Circle />, name: "Ellipse", title: `Ellipse: drag on the slide; Shift for a circle (${SHAPE_KEYS.ellipse})` },
        { value: "arrow", label: <MoveRight />, name: "Arrow", title: `Arrow: drag from tail to head; Shift snaps to 45 degrees (${SHAPE_KEYS.arrow})` },
        { value: "line", label: <Minus />, name: "Line", title: `Line: drag; Shift snaps to 45 degrees (${SHAPE_KEYS.line})` },
      ]}
    />
  );
}
