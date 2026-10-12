/**
 * Build the environment a slide renders with, from the deck state.
 */
import type { Pack } from "@folio/core";
import { textSlots } from "@folio/core";
import { at } from "../boot";
import type { FigureState, SlideEnv, SlideMode } from "../slide/env";
import type { DeckState, DeckStore } from "./deckState";

export type FigureResolver = (slideId: string, slot: string, value: unknown) => FigureState;

/**
 * Resolve a static figure path to a URL under the deck.
 *
 * @param token - the deck token.
 * @param value - the slot value.
 * @returns the figure state for a path, or `none` for an empty slot.
 */
export function staticFigure(token: string, value: unknown): FigureState {
  if (typeof value === "string" && value) return { url: at(`${token}/files/${value.split("/").map(encodeURIComponent).join("/")}`), state: "ok" };
  return { url: null, state: "none" };
}

/**
 * The line limit of each text slot of a slide's layout.
 *
 * @returns limits by slot name; empty when the layout is unknown.
 */
export function limitsOf(pack: Pack, layout: string | null): Record<string, number> {
  const l = layout ? pack.layouts[layout] : undefined;
  return l ? Object.fromEntries(textSlots(pack, l).map((t) => [t.name, t.lineLimit])) : {};
}

/**
 * The environment for one slide in one mode.
 *
 * @param store - the deck store, for callbacks.
 * @param state - the current deck state.
 * @param pack - the deck's pack.
 * @param id - the slide id.
 * @param mode - how the slide is shown.
 * @param figure - resolves figure slots (static files and hooks).
 * @returns the environment object.
 */
export function slideEnv(store: DeckStore, state: DeckState, pack: Pack, id: string, mode: SlideMode, figure: FigureResolver): SlideEnv {
  const record = state.slides[id];
  const layout = record?.spec ? (record.spec.elements[record.spec.root]?.type ?? null) : null;
  return {
    pack,
    slideId: id,
    mode,
    overflow: state.overflow[id] ?? {},
    limits: limitsOf(pack, layout),
    selectedSlot: mode === "edit" || mode === "view" || mode === "comment" ? state.selectedSlot : null,
    figure: (slot, value) => figure(id, slot, value),
    onSlotMeasured: mode === "thumb" ? undefined : (m) => store.measured(id, m),
    onCommit: (slot, value) => void store.commit(id, slot, value === "" ? null : value),
    onSelectSlot: (slot) => store.set((s) => ({ ...s, selectedSlot: slot })),
    onEditing: (slot) => slot && store.beginEdit(id, slot),
  };
}
