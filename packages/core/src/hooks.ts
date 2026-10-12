/**
 * Plot hooks, pure part: the cache key of a figure, input validation against
 * the hook's JSON Schema, the expected output size, and the warnings of a run.
 */
import { Ajv, type ValidateFunction } from "ajv";
import { hashParts } from "./ids.js";
import { makeWarning, type FolioLocation, type FolioWarning } from "./warnings.js";

/** What identifies a hook's code: name, declared version and a hash of its files. */
export interface HookStamp {
  name: string;
  version: number;
  scriptHash: string;
}

/** The record of one hook run, as written to the hook log. */
export interface RunRecord {
  key: string;
  hook: string;
  stamp: string;
  deck: string;
  slide: string;
  slot: string;
  inputs: unknown;
  status: "ok" | "schema" | "exit" | "timeout" | "signal" | "size" | "runtime" | "requirement" | "cancelled" | "error";
  exit: number | null;
  seconds: number;
  stderrTail: string;
  warnings: { warning: string; field?: string }[];
  issues?: { jsonPath: string; reason: string }[];
  size?: { w: number; h: number; ew: number; eh: number };
  detail?: string;
  at: string;
}

/**
 * Canonical JSON: object keys sorted at every level, so equal inputs hash equal.
 *
 * @param value - any JSON value.
 * @returns the canonical text.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * The text form of a stamp.
 *
 * @returns `name@version:scriptHash`.
 */
export function stampOf(stamp: HookStamp): string {
  return `${stamp.name}@${stamp.version}:${stamp.scriptHash}`;
}

/**
 * The cache key of a hooked figure.
 *
 * @param inputs - the slot's hook inputs.
 * @param box - the slot box size in pt and the output dpi.
 * @param stamp - the hook's stamp.
 * @returns 16 hex digits; equal inputs, box and code never run twice.
 */
export function hookCacheKey(inputs: unknown, box: { w: number; h: number; dpi: number }, stamp: HookStamp): string {
  return hashParts([canonicalJson(inputs), String(box.w), String(box.h), String(box.dpi), stampOf(stamp)]);
}

/**
 * The pixel size a figure must have.
 *
 * @param box - width and height in pt, and dpi.
 * @returns width and height in pixels, rounded.
 */
export function expectedPixels(box: { w: number; h: number; dpi: number }): { w: number; h: number } {
  return { w: Math.round((box.w * box.dpi) / 72), h: Math.round((box.h * box.dpi) / 72) };
}

const ajv = new Ajv({ allErrors: true, strict: false });
const compiled = new Map<string, ValidateFunction>();

/**
 * Validate hook inputs against the hook's schema.
 *
 * @param schema - the `inputs` JSON Schema from `hook.json`.
 * @param inputs - what the slide gives.
 * @returns one issue per failure, with the JSON Pointer of the bad key; empty
 *   when the inputs are valid.
 */
export function validateHookInputs(schema: object, inputs: unknown): { jsonPath: string; reason: string }[] {
  const id = JSON.stringify(schema);
  let validate = compiled.get(id);
  if (!validate) {
    validate = ajv.compile(schema);
    compiled.set(id, validate);
  }
  if (validate(inputs)) return [];
  return (validate.errors ?? []).map((e) => {
    const extra = e.keyword === "additionalProperties" ? `/${(e.params as { additionalProperty: string }).additionalProperty}` : e.keyword === "required" ? `/${(e.params as { missingProperty: string }).missingProperty}` : "";
    return { jsonPath: `${e.instancePath}${extra}` || "/", reason: e.message ?? e.keyword };
  });
}

/**
 * The warnings a hook run leaves on its slot.
 *
 * @param record - the run record.
 * @param location - deck, slide and slot.
 * @param at - the time (ISO).
 * @returns HOOK-001 per schema issue, HOOK-002/003 for a failed or timed-out
 *   run, HOOK-004 per printed warning, HOOK-005 for a wrong size, HOOK-006 for
 *   a missing runtime and HOOK-009 for an unmet requirement.
 */
export function hookWarnings(record: RunRecord, location: FolioLocation, at: string): FolioWarning[] {
  const hook = record.hook;
  const out: FolioWarning[] = [];
  const add = (code: string, args: Record<string, string | number>, subject = hook) => out.push(makeWarning(code, location, args, { at, subject }));
  if (record.status === "schema") for (const i of record.issues ?? []) add("FOLIO-HOOK-001", { jsonPath: i.jsonPath, reason: i.reason }, i.jsonPath);
  if (record.status === "exit" || record.status === "error") add("FOLIO-HOOK-002", { hook, exit: record.exit ?? "none" });
  if (record.status === "timeout" || record.status === "signal") add("FOLIO-HOOK-003", { hook, seconds: Math.round(record.seconds) });
  if (record.status === "runtime") add("FOLIO-HOOK-006", { runtime: record.detail ?? "?" });
  if (record.status === "requirement") add("FOLIO-HOOK-009", { hook, requirement: record.detail ?? "?", runtime: "python" });
  if (record.status === "size" && record.size) add("FOLIO-HOOK-005", { w: record.size.w, h: record.size.h, ew: record.size.ew, eh: record.size.eh });
  record.warnings.forEach((w, i) => add("FOLIO-HOOK-004", { hook, text: w.field ? `${w.warning} (${w.field})` : w.warning }, `${hook}#${i}:${w.field ?? ""}`));
  const failed = out.find((w) => w.code === "FOLIO-HOOK-002");
  if (failed && record.stderrTail) failed.related = [{ location, message: record.stderrTail.slice(-600) }];
  return out;
}

/**
 * Read the pixel size of a PNG from its header.
 *
 * @param bytes - the file content.
 * @returns width and height, or null when the bytes are not a PNG.
 */
export function pngSize(bytes: Uint8Array): { w: number; h: number } | null {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { w: view.getUint32(16), h: view.getUint32(20) };
}
