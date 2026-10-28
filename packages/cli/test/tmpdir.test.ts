import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";

describe("the run's own temp root", () => {
  it("points os.tmpdir() at the folio-run- folder created in global setup", () => {
    expect(tmpdir()).toContain("folio-run-");
    expect(process.env.TMPDIR).toBe(tmpdir());
  });

  it("is inherited by spawned children", () => {
    const child = spawnSync(process.execPath, ["-e", "process.stdout.write(require('os').tmpdir())"], { encoding: "utf8" });
    expect(child.status).toBe(0);
    expect(child.stdout.trim()).toContain("folio-run-");
  });
});
