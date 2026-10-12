/**
 * Runtimes: a pack names an interpreter by name ("python"); the workspace
 * config maps the name to a path, so packs carry no machine's paths.
 */
import { existsSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execa } from "execa";
import type { HookDef } from "@folio/core";

/** folio's own Python folder, put on PYTHONPATH so `import folio_hook` works without installing. */
export const FOLIO_PYTHON = join(dirname(fileURLToPath(import.meta.url)), "../../../../python");

/**
 * The interpreter for a hook.
 *
 * @param hook - the hook definition.
 * @param runtimes - the workspace's runtime table.
 * @returns the interpreter path, null when the hook needs none, or an error
 *   naming the setting to add.
 */
export function resolveRuntime(hook: HookDef, runtimes: Record<string, string>): { ok: true; exe: string | null } | { ok: false; runtime: string } {
  if (!hook.runtime) return { ok: true, exe: null };
  const exe = runtimes[hook.runtime];
  return exe && existsSync(exe) ? { ok: true, exe } : { ok: false, runtime: hook.runtime };
}

/**
 * The environment a hook runs with.
 *
 * @returns the parent environment with folio's Python folder on PYTHONPATH, a
 *   non-interactive matplotlib backend, and `SOURCE_DATE_EPOCH=0` so a figure's
 *   bytes do not depend on when it was drawn.
 */
export function hookEnv(): NodeJS.ProcessEnv {
  const path = [FOLIO_PYTHON, process.env.PYTHONPATH].filter(Boolean).join(delimiter);
  return { ...process.env, PYTHONPATH: path, MPLBACKEND: "Agg", PYTHONDONTWRITEBYTECODE: "1", SOURCE_DATE_EPOCH: "0" };
}

const checked = new Map<string, string | null>();

/**
 * Check a hook's `requires` once per interpreter, by importing each module.
 *
 * @param exe - the interpreter.
 * @param requires - requirement strings such as `matplotlib>=3.8`.
 * @returns the first requirement that cannot be imported, or null.
 */
export async function unmetRequirement(exe: string, requires: string[]): Promise<string | null> {
  for (const req of requires) {
    const module = req.split(/[<>=!~ \[]/)[0]!.replace(/-/g, "_");
    const id = `${exe}\u001f${module}`;
    if (!checked.has(id)) {
      const result = await execa(exe, ["-c", `import ${module}`], { reject: false, timeout: 30_000, env: hookEnv() });
      checked.set(id, result.exitCode === 0 ? null : req);
    }
    if (checked.get(id)) return req;
  }
  return null;
}
