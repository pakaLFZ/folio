/**
 * Running one hook in spawn mode. The hook is a child process in its own
 * process group, in a temporary folder, at lower priority; a timeout or a
 * cancellation kills the whole group. Its output is checked (exists, decodes,
 * has the box size) and only then renamed into the cache, so a half-written
 * figure never replaces the last good one.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { execa } from "execa";
import { expectedPixels, pngSize, type HookDef, type Job, type RunRecord } from "@folio/core";
import type { DeckStore } from "../deckstore.js";
import { atomicWrite, formatJson } from "../fsutil.js";
import { hookEnv } from "./runtime.js";
import { figurePath, hooksDir } from "./state.js";

export type LoadedHook = HookDef & { dir: string };

export interface RunOptions {
  store: DeckStore;
  job: Job;
  hook: LoadedHook;
  exe: string | null;
  signal: AbortSignal;
  memoryMb: number | null;
}

/**
 * The request object a hook reads on stdin.
 *
 * @returns inputs, box in pt, dpi, output path and format, and the deck folder.
 */
export function hookRequest(job: Job, hook: HookDef, out: string, deckDir: string) {
  return { inputs: job.inputs, box: { w: job.box.w, h: job.box.h }, dpi: hook.dpi, out, format: hook.outputs, deck_dir: deckDir };
}

/**
 * The command line of a spawn-mode hook.
 *
 * @returns the program and its arguments, under `nice` and, when a memory cap
 *   is set and `prlimit` exists, under `prlimit --as`.
 */
function commandLine(hook: LoadedHook, exe: string | null, memoryMb: number | null): string[] {
  const [script, ...rest] = hook.command;
  const target = exe ? [exe, join(hook.dir, script!), ...rest] : [join(hook.dir, script!), ...rest];
  const limited = memoryMb && existsSync("/usr/bin/prlimit") ? ["/usr/bin/prlimit", `--as=${memoryMb * 1024 * 1024}`, "--", ...target] : target;
  return existsSync("/usr/bin/nice") ? ["/usr/bin/nice", "-n", "10", ...limited] : limited;
}

/**
 * Check a written figure against the box.
 *
 * @returns null when it is right, else the size problem or a reason.
 */
export function verifyOutput(path: string, job: Job, hook: HookDef): { size?: RunRecord["size"]; reason?: string } | null {
  if (!existsSync(path)) return { reason: "the hook wrote no figure" };
  const bytes = readFileSync(path);
  const want = expectedPixels({ ...job.box, dpi: hook.dpi });
  if (hook.outputs === "png") {
    const got = pngSize(bytes);
    if (!got) return { reason: "the figure is not a PNG" };
    return Math.abs(got.w - want.w) <= 1 && Math.abs(got.h - want.h) <= 1 ? null : { size: { w: got.w, h: got.h, ew: want.w, eh: want.h } };
  }
  const head = bytes.subarray(0, 2048).toString("utf8");
  const w = Number(/width="([\d.]+)pt"/.exec(head)?.[1]);
  const h = Number(/height="([\d.]+)pt"/.exec(head)?.[1]);
  if (!w || !h) return { reason: "the SVG has no width and height in pt" };
  return Math.abs(w - job.box.w) <= 0.5 && Math.abs(h - job.box.h) <= 0.5 ? null : { size: { w, h, ew: job.box.w, eh: job.box.h } };
}

/**
 * Parse the JSON warning lines a hook printed.
 *
 * @returns the warnings; other lines are ignored.
 */
export function parseWarnings(stdout: string): RunRecord["warnings"] {
  const out: RunRecord["warnings"] = [];
  for (const line of stdout.split("\n")) {
    try {
      const v = JSON.parse(line);
      if (v && typeof v.warning === "string") out.push({ warning: v.warning, ...(v.field ? { field: String(v.field) } : {}) });
    } catch {
      /* not a warning line */
    }
  }
  return out;
}

/**
 * Move a verified figure into the cache with its metadata.
 *
 * @returns the cache path.
 */
export function storeFigure(store: DeckStore, job: Job, hook: HookDef, from: string): string {
  const to = figurePath(store, job.key, hook.outputs);
  renameSync(from, to);
  atomicWrite(join(hooksDir(store), `${job.key}.json`), formatJson({ key: job.key, hook: job.hook, stamp: job.stamp, inputs: job.inputs, box: job.box, at: new Date().toISOString() }));
  return to;
}

/**
 * Run one job in a fresh process.
 *
 * @param o - deck, job, hook, interpreter, cancellation signal, memory cap.
 * @returns the run record; on success the figure is already in the cache.
 */
export async function runSpawn(o: RunOptions): Promise<RunRecord> {
  const started = Date.now();
  const tmp = join(hooksDir(o.store), "tmp", `${o.job.key}-${randomBytes(4).toString("hex")}`);
  mkdirSync(tmp, { recursive: true });
  const out = join(tmp, `figure.${o.hook.outputs}`);
  const [program, ...args] = commandLine(o.hook, o.exe, o.memoryMb);
  const child = execa(program!, args, { input: JSON.stringify(hookRequest(o.job, o.hook, out, o.store.dir)), cwd: tmp, env: hookEnv(), detached: true, reject: false, stripFinalNewline: false });
  let ended: "timeout" | "cancelled" | null = null;
  const killGroup = (why: "timeout" | "cancelled") => {
    ended ??= why;
    try {
      process.kill(-child.pid!, "SIGKILL");
    } catch {
      /* already gone */
    }
  };
  const timer = setTimeout(() => killGroup("timeout"), o.hook.timeout * 1000);
  o.signal.addEventListener("abort", () => killGroup("cancelled"), { once: true });
  const result = await child;
  clearTimeout(timer);
  const base = { key: o.job.key, hook: o.job.hook, stamp: o.job.stamp, deck: o.job.deck, slide: o.job.slide, slot: o.job.slot, inputs: o.job.inputs, exit: result.exitCode ?? null, seconds: (Date.now() - started) / 1000, stderrTail: String(result.stderr ?? "").slice(-2000), warnings: parseWarnings(String(result.stdout ?? "")), at: new Date().toISOString() };
  try {
    if (ended) return { ...base, status: ended === "timeout" ? "timeout" : "cancelled" };
    if (result.signal) return { ...base, status: "signal", detail: result.signal };
    if (result.exitCode !== 0) return { ...base, status: "exit" };
    const problem = verifyOutput(out, o.job, o.hook);
    if (problem) return { ...base, status: problem.size ? "size" : "error", ...(problem.size ? { size: problem.size } : { detail: problem.reason }) };
    storeFigure(o.store, o.job, o.hook, out);
    return { ...base, status: "ok" };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
