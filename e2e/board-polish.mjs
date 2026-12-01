// Board polish checks (spec/comments/board.md, 2026-12-01) against its own copies of the example decks:
// empty columns collapse to a rail that still takes a drop, page numbers, Mark all read, Group cards by page.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { serve, until } from "./lib/server.mjs";
import { settle } from "./lib/page.mjs";
const server = await serve();
const { base, cli } = server;
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const post = (path, body) => fetch(`${base}/${path}`, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
const a = server.token("example");
const order = JSON.parse(readFileSync(join(server.deckDir("example"), "deck.json"), "utf8")).order;
const pageOf = (slide) => order.indexOf(slide) + 1;
const inbox = () => fetch(`${base}/api/inbox?view=all&scope=${a}`).then((r) => r.json());
const make = (slide, text, x) => post(`${a}/comments`, { slide, region: [x, 110, 300, 100], marks: [], text });
const onTwo = await make("s002", "Polish: on the second page.", 25);
const onOne = await make("s001", "Polish: on the first page.", 340);
const alsoTwo = await make("s002", "Polish: second page again.", 655);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
const card = (id) => page.locator(`ul:not([data-drag-overlay]) > li[data-card="${id}"]`);
const column = (title) => page.locator(`section[aria-label="${title}"]`);
const widthOf = (title) => column(title).evaluate((el) => el.getBoundingClientRect().width);
await page.goto(`${base}/inbox?from=${a}`, { waitUntil: "load" });
await card(alsoTwo.id).waitFor();
await settle(page);

// 1. Empty columns collapse to a rail; columns with cards keep their floor.
const layout = await page.locator("main > section").evaluateAll((els) => els.map((e) => ({ title: e.getAttribute("aria-label"), width: e.getBoundingClientRect().width, count: Number(e.querySelector("h2 .num").textContent), clear: !!e.querySelector("header button"), rail: e.dataset.collapsed === "true" })));
const empty = layout.filter((c) => c.count === 0);
const full = layout.filter((c) => c.count > 0);
check("an empty column is a rail of at most 48 px without Clear all, a column with cards keeps 280 px", empty.length > 0 && empty.every((c) => c.width <= 48 && c.rail && !c.clear) && full.every((c) => c.width >= 279 && !c.rail), layout.map((c) => `${c.title} ${c.count}: ${Math.round(c.width)}`).join(", "));
const heldRail = await column("Held").locator("ul").boundingBox();
const box = await card(onOne.id).boundingBox();
await page.mouse.move(box.x + 30, box.y + 20);
await page.mouse.down();
await page.mouse.move(box.x + 38, box.y + 36, { steps: 6 });
await page.mouse.move(heldRail.x + heldRail.width / 2, heldRail.y + 60, { steps: 16 });
await settle(page);
const opened = { width: await widthOf("Held"), zone: await column("Held").locator("ul").getAttribute("data-drop"), rail: await column("Held").getAttribute("data-collapsed") };
await page.mouse.up();
await until(async () => (await fetch(`${base}/${a}/comments/${onOne.id}`).then((r) => r.json())).status === "held");
await column("Held").locator(`li[data-card="${onOne.id}"]`).waitFor({ timeout: 5000 }).catch(() => {});
const heldAfter = await widthOf("Held");
check("dragging over the Held rail opens it as a drop target, and the drop holds the card", opened.width >= 279 && opened.zone === "over" && opened.rail === null && heldAfter >= 279, `over: ${Math.round(opened.width)} px, zone ${opened.zone}; after drop ${Math.round(heldAfter)} px`);
const phone = await browser.newPage({ viewport: { width: 390, height: 800 } });
await phone.goto(`${base}/inbox?from=${a}`, { waitUntil: "load" });
await phone.locator(`li[data-card="${alsoTwo.id}"]`).first().waitFor();
const phoneEmpty = await phone.locator("main > section").evaluateAll((els) => els.filter((e) => e.querySelector("h2 .num").textContent === "0").map((e) => ({ width: e.getBoundingClientRect().width, line: e.querySelector("ul > li:not([data-card])")?.offsetHeight ?? 0 })));
check("on a phone an empty column keeps 280 px and its empty-state line", phoneEmpty.length > 0 && phoneEmpty.every((c) => Math.abs(c.width - 280) <= 1 && c.line > 0), JSON.stringify(phoneEmpty));
await phone.close();

// 1b. In a wide column the preview is the whole screenshot at its own ratio, capped at 160 px, never cropped.
await until(async () => (await fetch(`${base}/${a}/comments/${onTwo.id}`).then((r) => r.json())).shots, 20000);
await page.reload({ waitUntil: "load" });
const preview = card(onTwo.id).locator("img[data-preview]");
await preview.waitFor();
await page.waitForFunction((id) => document.querySelector(`li[data-card="${id}"] img[data-preview]`)?.naturalWidth > 0, onTwo.id, { timeout: 10000 }).catch(() => {});
const pic = await card(onTwo.id).evaluate((li) => {
  const img = li.querySelector("img[data-preview]");
  const r = img.getBoundingClientRect(), link = li.querySelector("a").getBoundingClientRect(), msg = li.querySelector("a > span.line-clamp-3").getBoundingClientRect();
  return { natural: img.naturalWidth / img.naturalHeight, shown: r.width / r.height, height: r.height, width: r.width, fit: getComputedStyle(img).objectFit, left: r.left - msg.left, card: link.width, msg: msg.width };
});
check("a wide column shows the whole preview at its own ratio, at most 160 px high, left-aligned with the text", Math.abs(pic.shown / pic.natural - 1) < 0.03 && pic.height <= 160.5 && pic.height > 20 && pic.width <= pic.card && Math.abs(pic.left) <= 1 && pic.fit === "contain", JSON.stringify(pic));
check("the message's measure is capped while the card stays full width", pic.card > pic.msg + 100 && pic.msg < 600, `card ${Math.round(pic.card)} px, message ${Math.round(pic.msg)} px`);

// 2. Page numbers on cards, in the chat header and in the API.
const rowTwo = (await inbox()).rows.find((r) => r.id === onTwo.id);
const cardLine = await card(onTwo.id).locator("a > span").nth(1).innerText();
check("a card names its page then its slide id, and the row carries the page", rowTwo.page === pageOf("s002") && cardLine.includes(`p. ${pageOf("s002")} · s002`), `row page ${rowTwo.page}; line "${cardLine.replace(/\n/g, " ")}"`);

// 3. Read state: opening a chat drops the count live; Mark all read clears the rest.
cli(["comment", "reply", onTwo.id, "Done on page two.", "--worker", "w1"]);
cli(["comment", "reply", alsoTwo.id, "Also done.", "--worker", "w1"]);
const unreadText = () => page.getByText(/^\d+ unread$/).textContent();
await until(async () => parseInt(await unreadText()) === 2, 10000);
const before = parseInt(await unreadText());
await card(onTwo.id).locator("a").first().click();
const header = await page.locator('aside[aria-label="Comment chat"] header p').innerText();
check("the chat panel header names the page and the slide id", header.includes(`p. ${pageOf("s002")} · s002`), header);
const dropped = await until(async () => parseInt(await unreadText()) === before - 1, 5000).then(() => true, () => false);
check("opening a chat drops the header's unread count without a reload", dropped, `${before} -> ${await unreadText()}`);
await page.keyboard.press("Escape");
const markButton = page.getByRole("button", { name: "Mark all read" });
const shownBefore = await markButton.isVisible();
await markButton.click();
await until(async () => parseInt(await unreadText()) === 0, 5000).catch(() => {});
const after = { text: await unreadText(), api: (await inbox()).unread, button: await markButton.count() };
check("Mark all read shows while N > 0, takes N to 0 and hides itself", shownBefore && parseInt(after.text) === 0 && after.api === 0 && after.button === 0, JSON.stringify(after));

// 4. Group cards by page: off by default; on, page headers in page order in every column but Queue.
await post("api/inbox/move", { deck: a, id: onTwo.id, column: "done" });
await post("api/inbox/move", { deck: a, id: onOne.id, column: "done" });
const q1 = await make("s002", "Polish: queue first.", 25);
const q2 = await make("s001", "Polish: queue second.", 340);
await card(q2.id).waitFor();
await page.locator('button[aria-label="Board settings"]').click();
const groupSwitch = page.getByRole("switch", { name: "Group cards by page" });
const defaultOff = (await groupSwitch.getAttribute("aria-checked")) === "false";
await groupSwitch.click();
await page.keyboard.press("Escape");
await column("Done").locator("[data-page-group]").first().waitFor({ timeout: 5000 }).catch(() => {});
const rowsById = new Map((await inbox()).rows.map((r) => [r.id, r]));
/** A column's list as drawn: page headers and the cards under each. */
const drawn = (title) => column(title).locator("ul > li").evaluateAll((els) => els.map((e) => (e.dataset.pageGroup ? { group: e.dataset.pageGroup } : e.dataset.card ? { card: e.dataset.card } : null)).filter(Boolean));
const grouped = async (title) => {
  const items = await drawn(title);
  let slide = null;
  const pages = [];
  for (const it of items) {
    if (it.group) (slide = it.group), pages.push(rowsById.get(items.find((x) => x.card && rowsById.get(x.card)?.slide === it.group)?.card)?.page ?? 1e9);
    else if (rowsById.get(it.card) && rowsById.get(it.card).slide !== slide) return { ok: false, items };
  }
  return { ok: pages.length > 0 && pages.every((p, i) => i === 0 || pages[i - 1] <= p), items };
};
const done = await grouped("Done");
const queueItems = await drawn("Queue");
const queueApi = (await inbox()).rows.filter((r) => r.view === "queue").map((r) => r.id);
check("Group cards by page is off by default; on, Done shows page headers in page order", defaultOff && done.ok && new URL(page.url()).searchParams.get("group") === "page", `default off ${defaultOff}; Done ${JSON.stringify(done.items)}; url ${page.url()}`);
check("the Queue ignores grouping and keeps its rank order", queueItems.every((x) => x.card) && queueItems.map((x) => x.card).join() === queueApi.join(), `${queueItems.map((x) => x.card ?? "header").join(", ")} vs ${queueApi.join(", ")}`);
await page.goto(`${base}/inbox?from=${a}`, { waitUntil: "load" });
await column("Done").locator("[data-page-group]").first().waitFor({ timeout: 5000 }).catch(() => {});
const keptHeaders = await column("Done").locator("[data-page-group]").count();
await page.reload({ waitUntil: "load" });
await column("Done").locator("[data-page-group]").first().waitFor({ timeout: 5000 }).catch(() => {});
const reloaded = { path: new URL(page.url()).pathname, headers: await column("Done").locator("[data-page-group]").count() };
check("the grouping choice survives a fresh visit, and a reload stays on the board", keptHeaders > 0 && reloaded.path === "/inbox" && reloaded.headers > 0, `headers on a fresh visit ${keptHeaders}; after reload ${JSON.stringify(reloaded)}`);
await page.screenshot({ path: join(server.root, "board-polish.png") });
await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);