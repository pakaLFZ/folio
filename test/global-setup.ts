import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";

/**
 * Snapshot the folio-* folders that exist before the run, and return a teardown that fails the run
 * if any new folio-* folder is left behind in /tmp (or TMPDIR) after all tests.
 */
export default function globalSetup(): () => void {
  const tmp = process.env.TMPDIR || tmpdir();
  const before = new Set(readdirSync(tmp).filter((name) => name.startsWith("folio-")));
  return () => {
    const leftover = readdirSync(tmp).filter((name) => name.startsWith("folio-") && !before.has(name));
    if (leftover.length > 0) {
      process.exitCode = 1;
      throw new Error(`leftover folio-* temp folders (${leftover.length}):\n  ${leftover.join("\n  ")}`);
    }
  };
}
