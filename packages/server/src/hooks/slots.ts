/**
 * Which slots are hooked, with what key: read from the slides and the pack's
 * hooks. Also the warnings a hooked slot carries, from its stored state.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  hashParts, hookCacheKey, resolveAliases, hookWarnings, makeWarning, slideRoot, stampOf, validateHookInputs,
  type FolioWarning, type HookSlot, type SlideSpec,
} from "@folio/core";
import type { DeckStore } from "../deckstore.js";
import type { LoadedPack } from "../workspace.js";
import type { LoadedHook } from "./runner.js";
import { readSlideState } from "./state.js";

export type FoundSlot =
  | { kind: "ok"; slot: HookSlot; hook: LoadedHook }
  | { kind: "invalid"; slot: string; hook: string; issues: { jsonPath: string; reason: string }[] }
  | { kind: "unknown"; slot: string; hook: string };

/**
 * A hash of every file in a hook folder, so editing the script makes a new stamp.
 *
 * @param dir - the hook folder.
 * @returns 16 hex digits over relative paths and contents, skipping caches.
 */
export function scriptHash(dir: string): string {
  const parts: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name === "__pycache__" || name.startsWith(".")) continue;
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else parts.push(relative(dir, full), readFileSync(full, "utf8"));
    }
  };
  walk(dir);
  return hashParts(parts);
}

const stampCache = new Map<string, { mtime: number; hash: string }>();

/**
 * The stamp of a hook, cached until a file in its folder changes.
 *
 * @returns `name@version:hash`.
 */
export function hookStamp(hook: LoadedHook): { text: string; hash: string } {
  const mtime = Math.max(...readdirSync(hook.dir).map((n) => statSync(join(hook.dir, n)).mtimeMs));
  let cached = stampCache.get(hook.dir);
  if (!cached || cached.mtime !== mtime) {
    cached = { mtime, hash: scriptHash(hook.dir) };
    stampCache.set(hook.dir, cached);
  }
  return { text: stampOf({ name: hook.name, version: hook.version, scriptHash: cached.hash }), hash: cached.hash };
}

/**
 * Every hooked figure slot of a slide.
 *
 * @param store - the deck.
 * @param slide - the slide id.
 * @param spec - the slide spec.
 * @param pack - the deck's pack with its hooks.
 * @returns each hooked slot: ready to run, invalid inputs, or an unknown hook.
 */
export function hookedSlots(store: DeckStore, slide: string, spec: SlideSpec | null, pack: LoadedPack | undefined): FoundSlot[] {
  const root = spec ? slideRoot(spec) : null;
  const layout = root && pack ? pack.pack.layouts[root.layout] : undefined;
  if (!root || !layout || !pack) return [];
  const props = resolveAliases(root.props, layout.aliases);
  const out: FoundSlot[] = [];
  for (const [name, decl] of Object.entries(layout.slots)) {
    const value = props[name] as { hook?: string; inputs?: unknown } | undefined;
    if (decl.role !== "figure" || !value || typeof value !== "object" || !value.hook) continue;
    const hook = pack.hooks[value.hook];
    if (!hook) {
      out.push({ kind: "unknown", slot: name, hook: value.hook });
      continue;
    }
    const issues = validateHookInputs(hook.inputs, value.inputs ?? {});
    if (issues.length) {
      out.push({ kind: "invalid", slot: name, hook: hook.name, issues });
      continue;
    }
    const stamp = hookStamp(hook);
    const box = { w: decl.box[2], h: decl.box[3], dpi: hook.dpi };
    const key = hookCacheKey(value.inputs ?? {}, box, { name: hook.name, version: hook.version, scriptHash: stamp.hash });
    out.push({ kind: "ok", hook, slot: { deck: store.token, slide, slot: name, hook: hook.name, stamp: stamp.text, key, inputs: value.inputs ?? {}, box } });
  }
  return out;
}

/**
 * The warnings of a slide's hooked slots.
 *
 * @param store - the deck.
 * @param slide - the slide id.
 * @param found - the slide's hooked slots.
 * @param packName - for HOOK-010.
 * @param at - the time (ISO).
 * @returns schema, run, paused, stale and waiting warnings.
 */
export function hookSlotWarnings(store: DeckStore, slide: string, found: FoundSlot[], packName: string, at: string): FolioWarning[] {
  const states = readSlideState(store, slide);
  const out: FolioWarning[] = [];
  for (const f of found) {
    const location = { deck: store.token, slide, slot: f.slot as string };
    if (f.kind === "unknown") out.push(makeWarning("FOLIO-HOOK-010", location, { hook: f.hook, pack: packName }, { at, subject: f.hook }));
    if (f.kind === "invalid") for (const i of f.issues) out.push(makeWarning("FOLIO-HOOK-001", location, { jsonPath: i.jsonPath, reason: i.reason }, { at, subject: i.jsonPath }));
    if (f.kind !== "ok") continue;
    const state = states[f.slot.slot];
    if (!state || state.key !== f.slot.key) continue;
    if (state.record && state.record.status !== "cancelled") out.push(...hookWarnings(state.record, location, at));
    if (state.phase === "paused") out.push(makeWarning("FOLIO-HOOK-007", location, { hook: f.slot.hook, failures: 3 }, { at, subject: f.slot.hook }));
    if (state.phase === "stale") out.push(makeWarning("FOLIO-HOOK-008", location, { hook: f.slot.hook, version: f.slot.stamp.split("@")[1] ?? "" }, { at, subject: f.slot.hook }));
    if ((state.phase === "waiting" || state.phase === "drawing") && !state.goodKey) out.push(makeWarning("FOLIO-HOOK-011", location, { hook: f.slot.hook }, { at, subject: f.slot.hook }));
  }
  return out;
}
