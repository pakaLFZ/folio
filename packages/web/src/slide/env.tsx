/**
 * What a rendered slide needs besides its props: the pack, how it is being
 * shown, and the callbacks for measurement and edits. json-render passes only
 * props to a component, so this travels by React context.
 */
import { createContext, useContext } from "react";
import type { MeasuredSlot, Pack } from "@folio/core";

export type SlideMode = "view" | "edit" | "print" | "thumb";

export interface FigureState {
  url: string | null;
  state: "ok" | "drawing" | "failed" | "paused" | "stale" | "missing" | "none";
  message?: string;
}

export interface SlideEnv {
  pack: Pack;
  slideId: string;
  mode: SlideMode;
  /** The canvas scale on screen; chrome drawn inside the slide divides by it to keep its size. */
  scale?: number;
  overflow: Record<string, MeasuredSlot>;
  limits: Record<string, number>;
  selectedSlot: string | null;
  figure: (slot: string, value: unknown) => FigureState;
  /** The URL of a deck-relative file, such as a table's `.table.json`; absent where no deck is open. */
  fileUrl?: (path: string) => string;
  onSlotMeasured?: (m: MeasuredSlot) => void;
  onCommit?: (slot: string, value: string) => void;
  onSelectSlot?: (slot: string | null) => void;
  onEditing?: (slot: string | null) => void;
}

export const SlideEnvContext = createContext<SlideEnv | null>(null);

/**
 * Read the slide environment.
 *
 * @returns the nearest environment; throws outside a `SlideView`.
 */
export function useSlideEnv(): SlideEnv {
  const env = useContext(SlideEnvContext);
  if (!env) throw new Error("slide component rendered outside SlideView");
  return env;
}
