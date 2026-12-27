import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { COMMANDS, usage } from "../src/commands.js";
import { installSkill, lineDiff, quickstartCommand, SHIPPED_SKILL, SKILL_FIRST, skillCommand, skillDir, skillFiles, skillHint, skillText } from "../src/skillcmd.js";

const temp = () => {
  const root = mkdtempSync(join(tmpdir(), "folio-skill-"));
  roots.push(root);
  return root;
};

describe("folio skill", () => {
  it("ships a skill named folio-deck that arms the watch", () => {
    const text = readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8");
    expect(text).toMatch(/^---\nname: folio-deck\ndescription: /);
    expect(text).toContain("folio watch --deck");
    expect(text.split("\n").length).toBeLessThan(160);
  });
  it("has a long comment assigned for later, not acknowledged by a reply", () => {
    const steps = readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8").split("## 2. On each line")[1]!.split("## 3.")[0]!;
    expect(steps).toContain("folio comment assign <cid>");
    expect(steps).toMatch(/assign it to yourself \(step 2\) and reply when it is done/);
    expect(steps).not.toMatch(/seen, will do/);
  });
  it("opens with Starting a deck: quickstart and the five things agents get wrong", () => {
    const text = readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8");
    const start = text.slice(text.indexOf("## Starting a deck"), text.indexOf("## 1. First"));
    expect(text.indexOf("## Starting a deck")).toBeLessThan(text.indexOf("## 1. First"));
    for (const point of ["folio quickstart", "folio.toml", "fig/", "[runtimes] python", "FOLIO-HOOK-006", "--props", "write_source", "FOLIO-DAT-001"]) expect(start).toContain(point);
  });
  it("quickstart prints each command of the walk-through in order", async () => {
    const out: string[] = [];
    const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    expect(await quickstartCommand()).toBe(0);
    spy.mockRestore();
    const text = out.join("");
    expect(text.split("\n").length).toBeLessThan(80);
    const steps = ["[runtimes]", "folio init-deck decks/talk --template lectern@1", "folio watch --deck decks/talk", "folio layouts decks/talk",
      "folio new decks/talk --template title --worker me --props -", "decks/talk/fig/", "--template note-figure", "folio box decks/talk",
      "--template plot-table", '"columns"', "folio shot decks/talk --sheet", "folio check decks/talk", "folio pptx decks/talk --out"];
    const at = steps.map((s) => text.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it("installs into the workspace or the home, then reports it unchanged", () => {
    const ws = temp();
    const home = temp();
    expect(skillHint(ws, home)).toMatch(/folio skill install/);
    expect(installSkill(skillDir("project", ws, home), false).status).toBe("installed");
    expect(readFileSync(join(ws, ".claude/skills/folio-deck/SKILL.md"), "utf8")).toBe(readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8"));
    expect(readFileSync(join(ws, ".claude/skills/folio-deck/references/quickstart.md"), "utf8")).toBe(readFileSync(join(SHIPPED_SKILL, "references/quickstart.md"), "utf8"));
    expect(installSkill(skillDir("project", ws, home), false).status).toBe("unchanged");
    expect(skillHint(ws, home)).toBeNull();
    expect(installSkill(skillDir("user", ws, home), false).dir).toBe(join(home, ".claude/skills/folio-deck"));
    expect(skillHint(temp(), home)).toBeNull();
  });
  it("refuses a changed copy naming the diff, and replaces it with force", () => {
    const dir = skillDir("project", temp(), temp());
    installSkill(dir, false);
    const file = join(dir, "SKILL.md");
    writeFileSync(file, readFileSync(file, "utf8").replace("## 1. First: arm the watch", "## 1. My own heading"));
    const refused = installSkill(dir, false);
    expect(refused.status).toBe("refused");
    expect(refused.diff).toContain("SKILL.md:");
    expect(refused.diff.some((l) => l.startsWith("- ") && l.includes("My own heading"))).toBe(true);
    expect(refused.diff.some((l) => l.startsWith("+ ") && l.includes("arm the watch"))).toBe(true);
    expect(readFileSync(file, "utf8")).toContain("My own heading");
    expect(installSkill(dir, true).status).toBe("replaced");
    expect(readFileSync(file, "utf8")).not.toContain("My own heading");
  });
  it("links only reference files it ships", () => {
    const text = readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8");
    const linked = [...text.matchAll(/\]\((references\/[^)]+)\)/g)].map((m) => m[1]!);
    expect(linked.length).toBeGreaterThan(0);
    expect(linked.filter((f) => !skillFiles(SHIPPED_SKILL).includes(f))).toEqual([]);
  });
  it("prints the start, at most 8 KB, naming every topic, and says where to begin in the usage", async () => {
    const out: string[] = [];
    const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    expect(await skillCommand([])).toBe(0);
    spy.mockRestore();
    const start = out.join("");
    expect(start).toBe(skillText());
    expect(start.startsWith("# folio\n")).toBe(true);
    expect(Buffer.byteLength(start)).toBeLessThanOrEqual(8192);
    expect(start).not.toContain("](references/");
    const listed = [...start.matchAll(/^- `folio skill ([a-z-]+)`: /gm)].map((m) => `references/${m[1]}.md`);
    expect(listed.sort()).toEqual(skillFiles(SHIPPED_SKILL).filter((f) => f.startsWith("references/")).sort());
    expect(usage().split("\n").slice(0, 3)).toContain(SKILL_FIRST);
  });
  it("prints each topic in full, and everything with all", async () => {
    const all = skillText("all");
    expect(all.startsWith(skillText())).toBe(true);
    for (const topic of ["quickstart", "comments", "figures", "packs", "setup", "cli"]) {
      const out: string[] = [];
      const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
      expect(await skillCommand([topic])).toBe(0);
      spy.mockRestore();
      expect(out.join("")).toBe(skillText(topic));
      expect(skillText(topic).length).toBeGreaterThan(1000);
      expect(all).toContain(skillText(topic));
    }
    expect(() => skillText("nope")).toThrow(/quickstart, comments, figures, packs, setup, cli/);
  });
  it("names only commands folio has, and every command of the earlier skill", () => {
    const all = skillText("all");
    const named = [...all.matchAll(/`folio ([a-z][a-z-]*)/g)].map((m) => m[1]!);
    expect(named.filter((name) => !COMMANDS[name])).toEqual([]);
    const earlier = ["ack", "answers", "ask", "box", "check", "codes", "comment", "comments", "deck", "doctor", "hook", "inbox", "init-deck", "layouts", "new", "open", "override", "pack", "patch", "pdf", "pptx", "prompt", "py", "queue", "quickstart", "redo", "restart", "review", "run-hook", "serve", "shape", "shot", "show", "skill", "slide", "status", "stop", "trace", "undo", "viewing", "vocab", "watch"];
    expect(earlier.filter((name) => !all.includes(`folio ${name}`))).toEqual([]);
  });
  it("diffs by line", () => {
    expect(lineDiff("a\nb", "a\nb")).toEqual([]);
    expect(lineDiff("a\nx", "a\nb")).toEqual(["- 2: x", "+ 2: b"]);
  });
});
