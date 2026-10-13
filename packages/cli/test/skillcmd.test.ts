import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { installSkill, lineDiff, SHIPPED_SKILL, skillDir, skillHint } from "../src/skillcmd.js";

const temp = () => mkdtempSync(join(tmpdir(), "folio-skill-"));

describe("folio skill", () => {
  it("ships a skill named folio that arms the watch", () => {
    const text = readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8");
    expect(text).toMatch(/^---\nname: folio\ndescription: /);
    expect(text).toContain("folio watch --deck");
    expect(text.split("\n").length).toBeLessThan(130);
  });
  it("installs into the workspace or the home, then reports it unchanged", () => {
    const ws = temp();
    const home = temp();
    expect(skillHint(ws, home)).toMatch(/folio skill install/);
    expect(installSkill(skillDir("project", ws, home), false).status).toBe("installed");
    expect(readFileSync(join(ws, ".claude/skills/folio/SKILL.md"), "utf8")).toBe(readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8"));
    expect(installSkill(skillDir("project", ws, home), false).status).toBe("unchanged");
    expect(skillHint(ws, home)).toBeNull();
    expect(installSkill(skillDir("user", ws, home), false).dir).toBe(join(home, ".claude/skills/folio"));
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
  it("diffs by line", () => {
    expect(lineDiff("a\nb", "a\nb")).toEqual([]);
    expect(lineDiff("a\nx", "a\nb")).toEqual(["- 2: x", "+ 2: b"]);
  });
});
