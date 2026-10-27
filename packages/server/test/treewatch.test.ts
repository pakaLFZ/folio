import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { reconcileStamps, stampOf } from "../src/treewatch.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function dir() {
  const root = mkdtempSync(join(tmpdir(), "folio-treewatch-"));
  roots.push(root);
  return root;
}

describe("stampOf", () => {
  it("is null for a folder, undefined when missing, and mtime:size for a file", () => {
    const root = dir();
    mkdirSync(join(root, "sub"));
    writeFileSync(join(root, "fig.png"), "x");
    expect(stampOf(join(root, "sub"))).toBe(null);
    expect(stampOf(join(root, "gone"))).toBe(undefined);
    expect(stampOf(join(root, "fig.png"))).toMatch(/^\d+\.?\d*:\d+$/);
  });
});

describe("reconcileStamps", () => {
  it("reports a figure overwritten in place whose change event was dropped", async () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "one");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    await sleep(5);
    writeFileSync(file, "two");
    const reported: string[] = [];
    const forgotten: string[] = [];
    reconcileStamps(known, (p) => reported.push(p), (p) => forgotten.push(p));
    expect(reported).toEqual([file]);
    expect(forgotten).toEqual([]);
    expect(known.get(file)).toBe(stampOf(file));
  });

  it("reports each changed file once and nothing on a second pass", async () => {
    const root = dir();
    const a = join(root, "a.png");
    const b = join(root, "b.png");
    writeFileSync(a, "one");
    writeFileSync(b, "one");
    const known: Map<string, string | null> = new Map([[a, stampOf(a)!], [b, stampOf(b)!]]);
    await sleep(5);
    writeFileSync(a, "two");
    writeFileSync(b, "two");
    const reported: string[] = [];
    reconcileStamps(known, (p) => reported.push(p), () => {});
    reconcileStamps(known, (p) => reported.push(p), () => {});
    expect(reported.sort()).toEqual([a, b].sort());
  });

  it("forgets a file deleted while its event was dropped", () => {
    const root = dir();
    const file = join(root, "fig.png");
    writeFileSync(file, "x");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!]]);
    rmSync(file);
    const forgotten: string[] = [];
    reconcileStamps(known, () => {}, (p) => (known.delete(p), forgotten.push(p)));
    expect(forgotten).toEqual([file]);
    expect(known.has(file)).toBe(false);
  });

  it("skips folders and files whose stamp has not moved", () => {
    const root = dir();
    mkdirSync(join(root, "sub"));
    const file = join(root, "fig.png");
    writeFileSync(file, "x");
    const known: Map<string, string | null> = new Map([[file, stampOf(file)!], [join(root, "sub"), null]]);
    const reported: string[] = [];
    const forgotten: string[] = [];
    reconcileStamps(known, (p) => reported.push(p), (p) => forgotten.push(p));
    expect(reported).toEqual([]);
    expect(forgotten).toEqual([]);
    expect(known.size).toBe(2);
  });
});
