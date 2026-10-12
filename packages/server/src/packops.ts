/**
 * One write to a pack folder, as `folio pack merge` and `folio pack edit` make
 * it: the result is validated in memory, the workspace's decks are checked
 * against it, the version follows the rule of `packchange.ts`, and only then
 * are files copied, `pack.json` edited in place and decks re-pinned.
 */
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { hookSlotProblems, loadPack, namesRemoved, parsePackRef, slideBreaks, type HookDef, type Pack, type SlideRef } from "@folio/core";
import type { DeckStore } from "./deckstore.js";
import { atomicWrite, dayOf } from "./fsutil.js";
import { editJsonText, newJsonText, type PackEdit } from "./packfile.js";
import { loadPackDir } from "./workspace.js";

export interface PackHandle {
  dir: string;
  text: string;
  raw: Record<string, any>;
  /** The loaded pack, or null when the folder does not load now. */
  pack: Pack | null;
  hooks: Record<string, HookDef & { dir: string }>;
}

export interface PackChange {
  edits: PackEdit[];
  /** Files or folders to copy in, `to` relative to the pack folder. */
  copies?: { from: string; to: string }[];
  /** Files to write, `to` relative to the pack folder. */
  writes?: { to: string; content: string }[];
  /** Hooks the change brings in, by their new names. */
  hooks?: Record<string, HookDef>;
  /** Layouts moved out of pack.json into `.archive/<day>/layouts/`. */
  archive?: { name: string; value: unknown }[];
  /** One line per change, for the command's output. */
  lines: string[];
}

/**
 * Find a pack folder by name under `templates/`, or by path.
 *
 * @throws naming the pack folders there are, when there is no such pack.
 */
export function packDirOf(templatesDir: string, ref: string): string {
  const byName = join(templatesDir, ref);
  if (/^[a-z0-9][a-z0-9-]*$/.test(ref) && existsSync(join(byName, "pack.json"))) return byName;
  const byPath = isAbsolute(ref) ? ref : resolve(ref);
  if (existsSync(join(byPath, "pack.json"))) return byPath;
  throw new Error(`no pack "${ref}": give a pack name under ${templatesDir} or a folder holding pack.json (folio pack import <file.pptx> --name ${ref} makes one)`);
}

/** Open a pack folder for a change. */
export function openPack(dir: string): PackHandle {
  const text = readFileSync(join(dir, "pack.json"), "utf8");
  const loaded = loadPackDir(dir);
  return { dir, text, raw: JSON.parse(text), pack: loaded.ok ? loaded.loaded.pack : null, hooks: loaded.ok ? loaded.loaded.hooks : {} };
}

/** Every slide of the decks that render on this pack now. */
export function slidesUsing(pack: Pack, decks: DeckStore[]): { decks: DeckStore[]; slides: SlideRef[] } {
  const users = decks.filter((d) => {
    const ref = parsePackRef(d.deck.template);
    return ref.name === pack.name && (ref.version === null || ref.version === pack.version);
  });
  const slides = users.flatMap((d) => d.slideIds().flatMap((id) => {
    const spec = d.readSlide(id)?.spec;
    return spec ? [{ deck: d.dir, slide: id, spec }] : [];
  }));
  return { decks: users, slides };
}

/** Validate the new pack.json text as `folio pack check` would, with the hooks it will have. */
function validated(text: string, hooks: Record<string, Pick<HookDef, "output">>): Pack {
  const result = loadPack(JSON.parse(text));
  const problems = result.ok ? hookSlotProblems(result.pack, hooks) : result.problems;
  if (!result.ok || problems.length) throw new Error(`refused: the result would not be a valid pack:\n  ${problems.join("\n  ")}`);
  return result.pack;
}

/** The new text with its version set by the rule, and the names that bumped it. */
function versioned(handle: PackHandle, text: string, hooksAfter: string[]): { text: string; removed: string[] } {
  if (!handle.pack) return { text, removed: [] };
  const after = loadPack(JSON.parse(text));
  if (!after.ok) return { text, removed: [] };
  const removed = namesRemoved(handle.pack, after.pack, Object.keys(handle.hooks), hooksAfter);
  if (!removed.length) return { text, removed };
  return { text: editJsonText(text, [{ op: "set", path: ["version"], value: handle.pack.version + 1 }]), removed };
}

/** Refuse when a slide of the workspace would stop rendering. */
function refuseBreaks(handle: PackHandle, after: Pack, slides: SlideRef[], hooksAfter: string[]): void {
  if (!handle.pack) return;
  const breaks = slideBreaks(handle.pack, after, slides, Object.keys(handle.hooks), hooksAfter);
  if (!breaks.length) return;
  const lines = breaks.map((b) => `${b.deck}/${b.slide}: ${b.reason}`);
  throw new Error(`refused: slides in this workspace would stop rendering:\n  ${lines.join("\n  ")}\nMove those slides to another layout first (folio patch), or keep the name (rename only what no slide uses).`);
}

/** Copy files in, archive layouts and write the new pack.json. */
function writeFiles(handle: PackHandle, change: PackChange, text: string, at: Date): void {
  for (const { from, to } of change.copies ?? []) {
    mkdirSync(dirname(join(handle.dir, to)), { recursive: true });
    cpSync(from, join(handle.dir, to), { recursive: true, filter: (src) => !/__pycache__/.test(src) });
  }
  for (const { to, content } of change.writes ?? []) atomicWrite(join(handle.dir, to), content);
  for (const { name, value } of change.archive ?? []) {
    let file = join(handle.dir, ".archive", dayOf(at), "layouts", `${name}.json`);
    if (existsSync(file)) file = file.replace(/\.json$/, `-${at.getTime()}.json`);
    atomicWrite(file, newJsonText(value));
  }
  atomicWrite(join(handle.dir, "pack.json"), text);
}

/** Re-pin decks that were on the old version; name the ones left on another. */
function repin(decks: DeckStore[], name: string, from: number, to: number): string[] {
  const lines: string[] = [];
  for (const deck of decks) {
    const ref = parsePackRef(deck.deck.template);
    if (ref.name !== name || ref.version === null) continue;
    if (ref.version !== from) {
      lines.push(`left ${deck.dir} on ${deck.deck.template}: it was not on version ${from}`);
      continue;
    }
    const file = join(deck.dir, "deck.json");
    atomicWrite(file, editJsonText(readFileSync(file, "utf8"), [{ op: "set", path: ["template"], value: `${name}@${to}` }]));
    lines.push(`re-pinned ${deck.dir} to ${name}@${to}`);
  }
  return lines;
}

/**
 * Validate, check and write one change to a pack.
 *
 * @param handle - the pack as opened before the change.
 * @param change - the edits and files.
 * @param decks - every deck of the workspace.
 * @returns the lines to print: each change, the version, each re-pinned deck.
 * @throws refusing, with every problem, when the result is invalid or breaks a slide.
 */
export function applyPackChange(handle: PackHandle, change: PackChange, decks: DeckStore[], at = new Date()): string[] {
  const hooksAfter = { ...handle.hooks, ...change.hooks };
  const edited = editJsonText(handle.text, change.edits);
  const { text, removed } = versioned(handle, edited, Object.keys(hooksAfter));
  const after = validated(text, hooksAfter);
  const users = handle.pack ? slidesUsing(handle.pack, decks) : { decks: [], slides: [] };
  refuseBreaks(handle, after, users.slides, Object.keys(hooksAfter));
  writeFiles(handle, change, text, at);
  const before = handle.pack?.version ?? after.version;
  const gone = removed.filter((n) => n.startsWith("layout:")).map((n) => n.slice("layout:".length));
  const named = removed.filter((n) => !(n.startsWith("slot:") && gone.includes(n.slice("slot:".length).split("/")[0]!)));
  const version = removed.length
    ? [`version ${before} -> ${after.version}: removed ${named.join(", ")}`, ...repin(decks, after.name, before, after.version)]
    : [`version ${after.version} kept: nothing a slide names was removed`];
  return [...change.lines, ...version];
}
