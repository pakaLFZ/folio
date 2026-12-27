import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Give this run its own temp root so concurrent runs cannot see each other's leaks.
 *
 * A folder (e.g. `/tmp/folio-run-XXXX`) is created before any worker starts, and `TMPDIR`/`TEMP`/
 * `TMP` point at it, so `os.tmpdir()` in every worker and every spawned CLI child resolves into
 * the run root rather than the shared `/tmp`. The returned teardown fails the run listing any
 * `folio-*` mkdtemp folder left inside the run root, then removes the run root itself.
 *
 * It stands in `/tmp`, not in macOS's long `$TMPDIR`: a Unix socket's path holds at most 103 characters there.
 */
export default function globalSetup(): () => void {
  const runRoot = mkdtempSync(join(process.platform === "win32" ? tmpdir() : "/tmp", "folio-run-"));
  process.env.TMPDIR = runRoot;
  process.env.TEMP = runRoot;
  process.env.TMP = runRoot;

  return () => {
    let leftover: string[] = [];
    try {
      // Only folio's own mkdtemp folders are the leak; the run root also catches tsx's transform
      // cache and Python's tempfile scratch, which are tool-internal and out of scope here.
      leftover = readdirSync(runRoot).filter((name) => name.startsWith("folio-"));
    } catch {
      // The run root is already gone; nothing was left behind to report or remove.
      return;
    }
    if (leftover.length > 0) process.exitCode = 1;
    rmSync(runRoot, { recursive: true, force: true });
    if (leftover.length > 0) {
      throw new Error(`leftover folio-* temp folders inside ${runRoot} (${leftover.length}):\n  ${leftover.join("\n  ")}`);
    }
  };
}
