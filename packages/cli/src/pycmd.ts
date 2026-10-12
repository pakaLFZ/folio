/**
 * `folio py <script.py> [args]`: run a script with the workspace's Python
 * runtime and folio's own Python folder on PYTHONPATH, as hooks run, so
 * `import folio_hook` works without installing it.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { findWorkspace, hookEnv, loadConfig } from "@folio/server";

/** `folio py <script.py> [args]`: exits with the script's exit code. */
export async function pyCommand(args: string[]): Promise<number> {
  if (!args[0]) throw new Error("usage: folio py <script.py> [args]: runs the script with the workspace's [runtimes] python and folio_hook importable");
  const config = loadConfig(findWorkspace("."));
  const python = config.runtimes.python;
  if (!python || !existsSync(python)) throw new Error(`no Python runtime: set python = "/path/to/python" under [runtimes] in ${config.root}/folio.local.toml`);
  const done = spawnSync(python, args, { stdio: "inherit", env: hookEnv() });
  if (done.error) throw done.error;
  return done.status ?? 1;
}
