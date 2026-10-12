// Questionnaires (spec/comments/questions.md) against an isolated copy of decks/example: an agent asks through
// the CLI and the API, the board and the editor show it, the form renders all four kinds, Submit waits for the
// required answers, and `folio answers` (and `--wait`, started before the submit) returns them.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { serve, until } from "./lib/server.mjs";

const server = await serve({ decks: ["example"] });
const { base, cli, root } = server;
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const token = server.token("example");
const questionnaire = {
  title: "Which framing for the results slide?",
  intro: "Two framings fit the data; only you know the audience.",
  slide: "s002",
  questions: [
    { id: "framing", prompt: "Lead with", kind: "single", options: ["Mechanism", "Numbers"], other: true, required: true },
    { id: "keep", prompt: "Keep which panels", kind: "multi", options: ["a", "b", "c"], min: 1, max: 2, required: true },
    { id: "label", prompt: "Axis label", kind: "text", placeholder: "e.g. Energy / eV" },
    { id: "notes", prompt: "Anything else", kind: "long" },
  ],
};

const refused = (() => {
  try {
    cli(["ask", "decks/example", "--worker", "w1"], JSON.stringify({ title: "x", questions: [{ id: "a", prompt: "p", kind: "single", options: ["A"] }] }));
    return "";
  } catch (error) {
    return String(error.stderr);
  }
})();
check("a bad questionnaire is refused with the field and the fix", /questions\[0\]\.options: a single question needs at least two options/.test(refused), refused.trim());

const file = join(root, "q.json");
writeFileSync(file, JSON.stringify(questionnaire));
const id = cli(["ask", "decks/example", "--file", file, "--worker", "w1"]).trim();
check("folio ask prints the id", /^q[0-9a-z]+$/.test(id), id);
const viaApi = await (await fetch(`${base}/${token}/questions`, { method: "POST", headers: { "x-folio-worker": "w2" }, body: JSON.stringify({ title: "Is fig:a final?", questions: [{ id: "final", prompt: "Final?", kind: "single", options: ["Yes", "No"] }] }) })).json();
check("the API posts too", viaApi.status === "open" && viaApi.asker === "w2", `${viaApi.id} ${viaApi.status}`);
const open = JSON.parse(cli(["answers", "decks/example", id]));
check("folio answers prints null answers while open", open.status === "open" && open.answers === null, JSON.stringify(open).slice(0, 80));

const waiting = server.cliAsync(["answers", "decks/example", id, "--wait", "--timeout", "60"]);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));

await page.goto(`${base}/inbox?from=${token}`, { waitUntil: "load" });
const column = page.locator('section[aria-label="Questions"]');
await column.locator(`[data-question-card="${id}"]`).waitFor({ timeout: 5000 }).catch(() => {});
check("the board's Questions column lists both", (await column.locator("[data-question-card]").count()) === 2, `${await column.locator("[data-question-card]").count()} cards`);

await page.goto(`${base}/${token}/?question=${id}`, { waitUntil: "load" });
const form = page.locator(`form[aria-label="${questionnaire.title}"]`);
await form.waitFor({ timeout: 5000 }).catch(() => {});
const kinds = await form.locator("fieldset[data-kind]").evaluateAll((els) => els.map((e) => e.dataset.kind));
check("the form renders all four kinds", JSON.stringify(kinds) === JSON.stringify(["single", "multi", "text", "long"]), kinds.join(","));
const badge = await page.locator('a[aria-label^="Inbox"]').getAttribute("aria-label");
check("the inbox badge names the open questions", /2 questions/.test(badge ?? ""), badge);
check("the rail marks the asked slide", (await page.locator('[data-rail-slide="s002"] [data-asked]').count()) === 1, "s002 marked");

const submit = form.getByRole("button", { name: "Submit" });
const disabledAtFirst = await submit.isDisabled();
const note = await form.locator("[data-missing]").innerText().catch(() => "");
await form.getByRole("radio", { name: "Numbers" }).click();
const stillDisabled = await submit.isDisabled();
await form.getByRole("checkbox", { name: "a" }).click();
await form.getByLabel("Axis label").fill("Energy / eV");
check("Submit stays disabled until every required answer is in", disabledAtFirst && stillDisabled && !(await submit.isDisabled()), `note "${note}"`);

await page.reload({ waitUntil: "load" });
await form.waitFor();
const kept = await form.getByLabel("Axis label").inputValue();
check("a draft survives leaving and coming back", kept === "Energy / eV" && (await form.getByRole("radio", { name: "Numbers" }).getAttribute("aria-checked")) === "true", `kept "${kept}"`);

await form.getByRole("button", { name: "Submit" }).click();
const waited = await Promise.race([waiting, new Promise((r) => setTimeout(() => r(null), 15000))]);
const got = waited ? JSON.parse(waited) : null;
check("folio answers --wait resolves on submit", got?.status === "answered" && got.answers.values.framing === "Numbers", JSON.stringify(got?.answers?.values ?? null));
const now = JSON.parse(cli(["answers", id]));
check("folio answers returns the answers", JSON.stringify(now.answers.values) === JSON.stringify({ framing: "Numbers", keep: ["a"], label: "Energy / eV" }) && now.answers.by === "user", JSON.stringify(now.answers.values));

await page.getByRole("button", { name: "Edit answers" }).click();
await page.getByRole("radio", { name: "Mechanism" }).click();
await page.getByRole("button", { name: "Submit changes" }).click();
const round2 = await until(() => JSON.parse(cli(["answers", id])).answers?.round === 2, 5000);
check("Edit answers sends round 2", !!round2, `round 2 ${!!round2}`);

cli(["ask", "--withdraw", viaApi.id, "--worker", "w2"]);
await page.goto(`${base}/${token}/?question=${viaApi.id}`, { waitUntil: "load" });
check("a withdrawn questionnaire shows as withdrawn", await page.getByText("Withdrawn by w2").waitFor({ timeout: 5000 }).then(() => true, () => false), viaApi.id);

await browser.close();
await server.stop();
const failed = results.filter((ok) => !ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
