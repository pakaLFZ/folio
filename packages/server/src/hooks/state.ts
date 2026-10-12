/**
 * Hook files of a deck: cached figures `.folio/hooks/<key>.png` with a
 * `<key>.json` beside each, one slot-state file per slide, and the per-date
 * hook log. Only the serving process writes slot state, one file per slide.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { RunRecord } from "@folio/core";
import type { DeckStore } from "../deckstore.js";
import { appendJsonl, atomicWrite, dayOf, formatJson, readJson } from "../fsutil.js";

export type SlotPhase = "ok" | "waiting" | "drawing" | "failed" | "paused" | "stale" | "invalid";

export interface SlotState {
  key: string;
  hook: string;
  stamp: string;
  goodKey: string | null;
  goodStamp: string | null;
  phase: SlotPhase;
  record: RunRecord | null;
  at: string;
}

export type SlideHookState = Record<string, SlotState>;

/** Folder of a deck's hook files. */
export function hooksDir(store: DeckStore): string {
  return join(store.stateDir, "hooks");
}

/**
 * Path of a cached figure.
 *
 * @param key - the cache key.
 * @param ext - `png` or `svg`.
 */
export function figurePath(store: DeckStore, key: string, ext = "png"): string {
  return join(hooksDir(store), `${key}.${ext}`);
}

/**
 * Whether a figure for a key is in the cache.
 *
 * @returns the extension found, or null.
 */
export function cachedExt(store: DeckStore, key: string): string | null {
  for (const ext of ["png", "svg"]) if (existsSync(figurePath(store, key, ext))) return ext;
  return null;
}

/** Read the hook state of one slide. */
export function readSlideState(store: DeckStore, slide: string): SlideHookState {
  return readJson<SlideHookState>(join(hooksDir(store), "slots", `${slide}.json`), {});
}

/**
 * Write the hook state of one slot of a slide.
 *
 * @param store - the deck.
 * @param slide - the slide id.
 * @param slot - the slot name.
 * @param state - the new state, or null to drop the slot (no longer hooked).
 * @returns the whole slide state after the write.
 */
export function writeSlotState(store: DeckStore, slide: string, slot: string, state: SlotState | null): SlideHookState {
  const all = readSlideState(store, slide);
  if (state) all[slot] = state;
  else delete all[slot];
  atomicWrite(join(hooksDir(store), "slots", `${slide}.json`), formatJson(all));
  return all;
}

/**
 * Every slide's hook state in a deck.
 *
 * @returns slot states by slide id.
 */
export function deckHookState(store: DeckStore): Record<string, SlideHookState> {
  const dir = join(hooksDir(store), "slots");
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), readJson<SlideHookState>(join(dir, f), {})]));
}

/**
 * Append a record to the deck's hook log.
 *
 * @param record - a run record or a queue state change.
 */
export function logHook(store: DeckStore, record: Record<string, unknown>): void {
  appendJsonl(join(hooksDir(store), "log", `${dayOf()}.jsonl`), { at: new Date().toISOString(), ...record });
}
