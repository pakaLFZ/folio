import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { toPosix } from "../src/posixpath.js";

/** A Windows interpreter path: backslashes that a TOML basic string must never see raw. */
const WIN = "C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python312\\python.exe";
const POSIX = "C:/Users/me/AppData/Local/Programs/Python/Python312/python.exe";

describe("a runtime path written into folio.local.toml", () => {
  it("round-trips a Windows path through toPosix and smol-toml's parser", () => {
    const text = `[runtimes]\npython = "${toPosix(WIN)}"\n`;
    expect(text).toContain(`python = "${POSIX}"`);
    const parsed = parse(text) as { runtimes: { python: string } };
    expect(parsed.runtimes.python).toBe(POSIX);
  });

  it("fails on a raw backslash path in a basic string, as on Windows", () => {
    expect(() => parse(`[runtimes]\npython = "${WIN}"\n`)).toThrow(/non-hex character in unicode escape/);
  });
});
