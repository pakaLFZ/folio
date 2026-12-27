/**
 * `folio skill [TOPIC | all] | show | install [--project | --user] [--force]`: the agent skill
 * folio ships (`skills/folio-deck/`, `SKILL.md` and `references/`), which tells
 * every agent how to install folio, write a deck and keep a watch on the
 * user's comments. Install copies the folder to the workspace's
 * `.claude/skills/folio-deck/` or the user's `~/.claude/skills/folio-deck/`, and never
 * overwrites a copy that differs without `--force`. `folio quickstart` prints
 * the worked example shipped with it (`skills/folio-deck/references/quickstart.md`).
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { relative } from "@folio/server";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { findWorkspace } from "@folio/server";

export const SHIPPED_SKILL = fileURLToPath(new URL("../../../skills/folio-deck/", import.meta.url));
export const QUICKSTART = join(SHIPPED_SKILL, "references", "quickstart.md");
const SKILL_PATH = join(".claude", "skills", "folio-deck");

export type SkillScope = "project" | "user";

export interface SkillInstall {
  status: "installed" | "unchanged" | "replaced" | "refused";
  dir: string;
  /** Lines that differ, `- ` installed and `+ ` shipped, per file. */
  diff: string[];
}

/** Where the skill goes for a scope. */
export function skillDir(scope: SkillScope, workspace: string, home = homedir()): string {
  return join(scope === "user" ? home : workspace, SKILL_PATH);
}

/**
 * The lines of `installed` not in `shipped` (`-`) and of `shipped` not in `installed` (`+`).
 *
 * @returns the lines, empty when the texts are equal.
 */
export function lineDiff(installed: string, shipped: string): string[] {
  const a = installed.split("\n");
  const b = shipped.split("\n");
  const inB = new Set(b);
  const inA = new Set(a);
  return [
    ...a.flatMap((line, i) => (inB.has(line) ? [] : [`- ${i + 1}: ${line}`])),
    ...b.flatMap((line, i) => (inA.has(line) ? [] : [`+ ${i + 1}: ${line}`])),
  ];
}

/** Every file under `dir`, as `/`-joined paths relative to it. */
export function skillFiles(dir: string, under = ""): string[] {
  return readdirSync(join(dir, under), { withFileTypes: true }).flatMap((e) => {
    const path = under ? `${under}/${e.name}` : e.name;
    return e.isDirectory() ? skillFiles(dir, path) : [path];
  });
}

/**
 * Copy the shipped skill into `dir`.
 *
 * @param force - replace a copy that differs.
 * @returns what happened, and the differing lines when refused or replaced.
 */
export function installSkill(dir: string, force: boolean, from = SHIPPED_SKILL): SkillInstall {
  const files = skillFiles(from);
  const diff = files.flatMap((f) => {
    const there = join(dir, f);
    if (!existsSync(there)) return [];
    const lines = lineDiff(readFileSync(there, "utf8"), readFileSync(join(from, f), "utf8"));
    return lines.length ? [`${f}:`, ...lines] : [];
  });
  const fresh = !files.some((f) => existsSync(join(dir, f)));
  const complete = files.every((f) => existsSync(join(dir, f)));
  if (diff.length && !force) return { status: "refused", dir, diff };
  if (!diff.length && complete) return { status: "unchanged", dir, diff };
  for (const f of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    copyFileSync(join(from, f), join(dir, f));
  }
  return { status: fresh ? "installed" : "replaced", dir, diff };
}

/**
 * The hint `init-deck` and `serve` print when no agent here would find the skill.
 *
 * @returns the line, or null when the workspace or the home holds it.
 */
export function skillHint(workspace: string, home = homedir()): string | null {
  const found = (["project", "user"] as const).some((s) => existsSync(join(skillDir(s, workspace, home), "SKILL.md")));
  return found ? null : 'agents: run "folio skill" first, and keep a watch on the user\'s comments (folio skill install keeps the skill as files)';
}

export const SKILL_FIRST = 'Agents: run "folio skill" first';

/** What `folio skill [topic | all]` prints: `SKILL.md` without its front matter, a file of `references/`, or both; links to the files read as the commands that print them. */
export function skillText(asked = "", from = SHIPPED_SKILL): string {
  const read = (file: string) => {
    const text = readFileSync(join(from, file), "utf8").replaceAll("\r\n", "\n");
    return text.replace(/^---\n[\s\S]*?\n---\n+/, "").replace(/\[references\/([a-z-]+)\.md\]\(references\/\1\.md\)/g, "`folio skill $1`");
  };
  const topics = [...read("SKILL.md").matchAll(/^- `folio skill ([a-z-]+)`: /gm)].map((found) => found[1]!);
  if (!asked) return read("SKILL.md");
  if (asked === "all") return [read("SKILL.md"), ...topics.map((topic) => read(`references/${topic}.md`))].join("\n");
  if (!topics.includes(asked)) throw new Error(`the skill has no topic ${asked}; folio skill takes ${topics.join(", ")}, all, show or install`);
  return read(`references/${asked}.md`);
}

const TOPIC_OF: Record<string, string> = {
  comment: "comments", comments: "comments", watch: "comments", inbox: "comments", review: "comments", ask: "comments", answers: "comments", vocab: "comments",
  hook: "figures", "run-hook": "figures", trace: "figures", box: "figures", py: "figures", queue: "figures",
  pack: "packs", brand: "packs", override: "packs",
  "init-deck": "setup", serve: "setup", doctor: "setup",
  new: "cli", patch: "cli", show: "cli", slide: "cli", shape: "cli", block: "cli", text: "cli", shot: "cli",
};

/** The line that says which topic explains `folio <name>`, or nothing: under a refusal, and under a comment shown. */
export function guideLine(name: string): string {
  const topic = TOPIC_OF[name];
  return topic ? `guide: folio skill ${topic}\n` : "";
}

/** `folio skill [TOPIC | all] | show | install [path] [--project | --user] [--force]` */
export async function skillCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { project: { type: "boolean" }, user: { type: "boolean" }, force: { type: "boolean" } } });
  const [verb, path] = positionals;
  if (verb === "show") return (process.stdout.write(readFileSync(join(SHIPPED_SKILL, "SKILL.md"), "utf8")), 0);
  if (verb !== "install") return (process.stdout.write(skillText(verb)), 0);
  if (values.project && values.user) throw new Error("usage: folio skill [TOPIC | all] | show | install [path] [--project | --user] [--force]");
  const scope: SkillScope = values.user ? "user" : "project";
  const result = installSkill(skillDir(scope, findWorkspace(path ?? ".")), !!values.force);
  const where = relative(process.cwd(), result.dir) || result.dir;
  if (result.status === "refused") {
    process.stderr.write(`folio skill: ${where} holds a changed copy; nothing written. It differs from the shipped skill in:\n${result.diff.map((l) => `  ${l}`).join("\n")}\nReplace it with: folio skill install${scope === "user" ? " --user" : ""} --force\n`);
    return 2;
  }
  const said = { installed: "installed the folio skill in", unchanged: "the folio skill is already installed, unchanged, in", replaced: "replaced the changed folio skill in" }[result.status];
  process.stdout.write(`${said} ${result.dir}\n`);
  return 0;
}

/** `folio quickstart`: a worked example from an empty workspace to a pptx. */
export async function quickstartCommand(): Promise<number> {
  process.stdout.write(readFileSync(QUICKSTART, "utf8"));
  return 0;
}
