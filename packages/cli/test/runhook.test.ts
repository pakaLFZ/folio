import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { findPython } from "@folio/server";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

const BIN = fileURLToPath(new URL("../bin/folio.mjs", import.meta.url));
const python = process.env.FOLIO_PYTHON ?? findPython()?.exe;

/** A hook that writes a solid PNG of exactly the box size, with no third-party package. */
const DRAW = `import json, struct, sys, zlib
r = json.load(sys.stdin)
w, h = round(r["box"]["w"] * r["dpi"] / 72), round(r["box"]["h"] * r["dpi"] / 72)
row = b"\\x00" + bytes([r["inputs"].get("n", 1) * 40 % 256, 90, 160]) * w
chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
open(r["out"], "wb").write(b"\\x89PNG\\r\\n\\x1a\\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(row * h)) + chunk(b"IEND", b""))
`;

function folio(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env } });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A workspace with one pack, one figure hook and one deck whose slide draws with it. */
function workspaceDir(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-runhook-"));
  roots.push(root);
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  writeFileSync(join(root, "folio.local.toml"), `[runtimes]\npython = '${python}'\n`);
  const hook = join(root, "templates/p/hooks/png");
  mkdirSync(hook, { recursive: true });
  writeFileSync(
    join(root, "templates/p/pack.json"),
    JSON.stringify({
      name: "p", version: 1, canvas: { w: 400, h: 300, unit: "pt" }, roles: { body: { size: 10, lineHeight: 1.2 } }, backgrounds: { plain: { fill: "#fff", ink: "#000" } },
      layouts: { one: { background: "plain", description: "", slots: { note: { role: "body", box: [0, 0, 400, 40] }, "fig:a": { role: "figure", box: [0, 50, 144, 72] } } } },
    }),
  );
  writeFileSync(join(hook, "hook.json"), JSON.stringify({ name: "png", runtime: "python", command: ["draw.py"], dpi: 72, inputs: { type: "object", properties: { n: { type: "number" } } } }));
  writeFileSync(join(hook, "draw.py"), DRAW);
  const deck = join(root, "decks/d");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: "abcdef0123456789", title: "d", template: "p@1", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify({ root: "s", elements: { s: { type: "one", props: { note: "n", "fig:a": { hook: "png", inputs: { n: 2 } } }, children: [] } } }));
  return root;
}

describe.skipIf(!python)("folio run-hook writes the slot state", () => {
  it("trace sees the figure and deck export carries its cache", () => {
    const root = workspaceDir();
    const run = folio(root, ["run-hook", "decks/d/s001/fig:a"]);
    expect(run.status, run.stderr).toBe(0);

    const stateFile = join(root, "decks/d/.folio/hooks/slots/s001.json");
    expect(existsSync(stateFile)).toBe(true);
    const state = JSON.parse(readFileSync(stateFile, "utf8")) as Record<string, { phase: string; goodKey: string }>;
    expect(state["fig:a"]).toMatchObject({ phase: "ok" });
    expect(state["fig:a"]!.goodKey).toMatch(/^[0-9a-f]+$/);

    const trace = folio(root, ["trace", "decks/d/s001", "fig:a", "--json"]);
    expect(trace.status, trace.stderr).toBe(0);
    expect((JSON.parse(trace.stdout) as { state: string }).state).toBe("traced");

    const out = join(root, "d.folio.zip");
    const exported = folio(root, ["deck", "export", "decks/d", "--out", out]);
    expect(exported.status, exported.stderr).toBe(0);
    expect(exported.stdout).not.toContain("no cached output");
    expect(exported.stdout).not.toContain("missing from the deck's cache");
    const names = Object.keys(unzipSync(readFileSync(out)));
    expect(names.some((p) => p === "decks/d/.folio/hooks/slots/s001.json")).toBe(true);
    expect(names.some((p) => /^decks\/d\/\.folio\/hooks\/[0-9a-f]+\.png$/.test(p))).toBe(true);
  }, 60_000);

  it("deck export says so when the cache is missing", () => {
    const root = workspaceDir();
    const out = join(root, "d.folio.zip");
    const exported = folio(root, ["deck", "export", "decks/d", "--out", out]);
    expect(exported.status, exported.stderr).toBe(0);
    expect(exported.stdout).toContain("no cached output (no hook slot state)");
  }, 60_000);
});
