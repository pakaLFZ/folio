// Slot tops are read from offsetTop, a whole CSS pixel (0.75 pt), so positions are compared within one pixel.
// Browser check for per-slide overrides and turning them into a template, on its own copy of decks/example
// (slide s002 is note-figure with a note past its line limit):
// a box override set through the HTTP API moves the note in the page, and the overflow warning recomputes with
// the overridden box's line limit; the Slide tab lists "1 override" and its "Reset to template" clears it;
// an invalid override is refused naming its path; "Save as new template..." adds a layout that the template
// manager shows at once, moves the slide onto it with its overrides gone and the note where the override put
// it, and keeps pack.json in CRLF; "Apply to template..." says how many slides change and writes the layout.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { settle } from "./lib/page.mjs";
import { start, until, workspace } from "./lib/server.mjs";

const root = workspace({ decks: ["example"] });
const server = await start(root);
const token = server.token("example");
const results = [];
const check = (name, ok, detail) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`));
const api = async (path, body) => {
  const res = await fetch(`${server.base}/${token}/${path}`, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  return { status: res.status, body: await res.json() };
};
const slideFile = () => JSON.parse(readFileSync(join(server.deckDir("example"), "slides/s002.json"), "utf8"));
const packFile = () => readFileSync(join(root, "templates/nus-icl/pack.json"), "utf8");
const noteLimit = async () => (await api("warnings")).body.warnings.find((w) => w.code === "FOLIO-OVF-001" && w.location.slot === "note")?.args.limit ?? null;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${server.base}/${token}/?slide=s002`, { waitUntil: "load" });
const panel = page.locator('aside[aria-label="Deck panel"]');
const ONE_PX = 0.75;
const at = (top, y) => top !== null && Math.abs(top - y) <= ONE_PX;
const noteTop = () => page.evaluate(() => {
  const note = document.querySelector('main [data-slot="note"]');
  return note ? Math.round((note.offsetTop / (4 / 3)) * 10) / 10 : null;
});
const templateTop = await until(noteTop);
const templateLimit = await until(noteLimit);
check("the template's note overflows", templateLimit !== null, `top ${templateTop} pt, limit ${templateLimit}`);

const BOX = [25.7, 200, 439.6, 120];
const set = await api("slides/s002/overrides", { set: { "slots.note.box": BOX } });
check("a box override is accepted", set.status === 200 && set.body.entries.length === 1, `${set.status} ${JSON.stringify(set.body.entries)}`);
const moved = await until(async () => at(await noteTop(), BOX[1]));
check("the note moves to the overridden box in the page", !!moved, `top ${templateTop} -> ${await noteTop()} pt`);
const newLimit = await until(async () => {
  const limit = await noteLimit();
  return limit !== null && limit < templateLimit ? limit : null;
});
check("the overflow warning recomputes with the overridden box's limit", newLimit !== null, `limit ${templateLimit} -> ${newLimit}`);

const section = panel.locator("section[data-overrides]");
await section.waitFor();
const heading = await section.locator("h3").innerText();
check("the Slide tab lists the override", heading === "1 override" && (await section.locator('[data-override="slots.note.box"]').count()) === 1, heading);
await section.getByRole("button", { name: "Reset slots.note.box to template" }).click();
const back = await until(async () => at(await noteTop(), templateTop));
const cleared = slideFile().elements.s.props.overrides === undefined;
check("Reset to template clears it and the note returns", !!back && cleared && (await section.count()) === 0, `top ${await noteTop()} pt, overrides prop ${cleared ? "gone" : "kept"}`);

const bad = await api("slides/s002/overrides", { set: { "slots.note.box": [25.7, 200, -1, 120] } });
check("an invalid override is refused by path", bad.status === 422 && /overrides\.slots\.note\.box\.2: /.test(bad.body.detail) && slideFile().elements.s.props.overrides === undefined, `${bad.status} ${bad.body.detail}`);

await api("slides/s002/overrides", { set: { "slots.note.box": BOX } });
await section.waitFor();
await section.getByRole("button", { name: "Save as new template..." }).click();
await page.locator("[data-promote-name]").fill("note-figure-low");
await page.getByRole("button", { name: "Save layout" }).click();
const card = await until(async () => (await panel.getByRole("button", { name: "Insert note-figure-low slide" }).count()) === 1, 8000);
const promoted = slideFile().elements.s;
check("Save as new template adds a layout the template manager shows at once", !!card, `card ${card ? "shown" : "missing"}`);
check("the slide uses it, without overrides, and the note stays put", promoted.type === "note-figure-low" && promoted.props.overrides === undefined && !!(await until(async () => at(await noteTop(), BOX[1]))), `${promoted.type}, top ${await noteTop()} pt`);
check("pack.json keeps its CRLF line endings", !/[^\r]\n/.test(packFile()) && packFile().includes('"note-figure-low"'), "CRLF throughout");

await api("slides/s002/overrides", { set: { "slots.note.box": [25.7, 220, 439.6, 120] } });
await section.waitFor();
await section.getByRole("button", { name: "Apply to template..." }).click();
const count = await until(async () => page.locator("[data-apply-count]").getAttribute("data-apply-count"));
check("Apply to template says how many slides change", count === "1" && (await page.getByText(/changes on 1 slide in this workspace/).count()) === 1, `count ${count}`);
await page.getByRole("button", { name: "Apply to 1 slide" }).click();
const applied = await until(() => JSON.parse(packFile()).layouts["note-figure-low"].slots.note.box[1] === 220 && slideFile().elements.s.props.overrides === undefined);
await settle(page);
check("the layout takes the override and the slide's overrides are gone", !!applied && at(await noteTop(), 220), `box y ${JSON.parse(packFile()).layouts["note-figure-low"].slots.note.box[1]}, top ${await noteTop()} pt`);

await browser.close();
await server.stop();
process.exit(results.every(Boolean) ? 0 : 1);
