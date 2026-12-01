// Review checks (spec/comments/reviews.md) against its own copy of decks/example (slides s001, s002):
// a review written by the CLI shows in Review mode on another slide, its cite chips move the editor,
// the user's reply lands in its thread, the Comments tab in Edit leaves it out, and the board's
// Reviews switch shows it alone in Your turn, its chat linking cites to Review mode.
import { chromium } from "playwright";
import { serve, until } from "./lib/server.mjs";
const server = await serve({ decks: ["example"] });
const { base, cli } = server;
const token = server.token("example");
const results = [];
const check = (name, ok, seen) => (results.push(ok), console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${seen}`));
const get = (path) => fetch(`${base}/${path}`).then((r) => r.json());
const post = (path, body) => fetch(`${base}/${path}`, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());

const added = cli(["review", "add", "decks/example", "--worker", "w1", "Compare @s002 with @s001: the claim repeats."]);
const rid = added.split(" ")[0];
check("folio review add anchors on the first cite and names the pages", /review by w1 on s002 \(p\. 2\), cites p\. 2 \(s002\), p\. 1 \(s001\)/.test(added), added.trim());
let refused = "";
try {
  cli(["review", "add", "decks/example", "--worker", "w1", "See @s042"]);
} catch (error) {
  refused = String(error.stderr ?? error.message);
}
check("an unknown cite is refused by name", refused.includes("unknown slide cites: @s042"), refused.trim().split("\n").at(-1));
const comment = await post(`${token}/comments`, { slide: "s001", region: null, marks: [], text: "A plain comment on s001." });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${base}/${token}/?slide=s001&mode=review`, { waitUntil: "load" });
const card = page.locator(`li[data-review="${rid}"]`);
const shown = await card.waitFor({ timeout: 10000 }).then(() => true, () => false);
const reviewOn = await page.locator('[data-chrome="mode"]').getByRole("radio", { name: "Review" }).getAttribute("aria-checked");
const group = await page.getByRole("region", { name: "Reviews by w1" }).locator("h3").innerText().catch(() => "");
check("?mode=review opens Review with the review listed on another slide, grouped by agent", shown && reviewOn === "true" && /w1\s*1/.test(group) && !(await card.getAttribute("aria-current")), `shown ${shown}, Review checked ${reviewOn}, group ${JSON.stringify(group)}`);
const chips = await card.locator("[data-cite]").evaluateAll((els) => els.map((e) => `${e.dataset.cite}:${e.textContent}`));
check("cites are page chips", chips.join(",") === "s002:p. 2,s001:p. 1", chips.join(","));
const editable = await page.locator("main .folio-slide [contenteditable=true]").count();
check("the canvas is read-only in Review", editable === 0, `${editable} editable text boxes`);

await card.locator('[data-cite="s002"]').click();
const onCited = await until(() => new URL(page.url()).searchParams.get("slide") === "s002", 5000);
const marked = await until(async () => (await card.getAttribute("aria-current")) === "true", 3000);
check("pressing a cite chip moves the editor to the cited slide, and marks the card anchored there", !!onCited && !!marked && new URL(page.url()).searchParams.get("mode") === "review", page.url());
await card.locator('[data-cite="s001"]').click();
await until(() => new URL(page.url()).searchParams.get("slide") === "s001", 5000);
await card.click({ position: { x: 6, y: 40 } });
const field = card.locator("textarea");
const opened = await field.waitFor({ timeout: 5000 }).then(() => true, () => false);
check("pressing the card moves to its anchor slide and opens its chat", opened && new URL(page.url()).searchParams.get("slide") === "s002", `input ${opened}, ${page.url()}`);
await field.fill("Agreed, cut it from @s001.");
await field.press("Enter");
const replied = await until(async () => (await get(`${token}/comments/${rid}`)).thread.at(-1)?.text === "Agreed, cut it from @s001.", 5000);
const after = await get("api/inbox?view=board");
const row = after.rows.find((r) => r.id === rid);
check("the user's reply lands in the review's thread and hands the turn to its agent", !!replied && row?.view === "progress" && row?.turn === "agent", `replied ${!!replied}, view ${row?.view}, turn ${row?.turn}`);

await page.locator('[data-chrome="mode"]').getByRole("radio", { name: "Edit" }).click();
await page.goto(`${base}/${token}/?slide=s001&comment=${comment.id}`, { waitUntil: "load" });
await page.locator(`li[data-comment="${comment.id}"]`).waitFor({ timeout: 10000 }).catch(() => {});
const inTab = await page.locator(`li[data-comment="${rid}"]`).count();
const mine = await page.locator(`li[data-comment="${comment.id}"]`).count();
check("the Comments tab in Edit lists the comment and leaves the review out", inTab === 0 && mine === 1, `review cards ${inTab}, comment cards ${mine}, mode ${new URL(page.url()).searchParams.get("mode")}`);

await page.goto(`${base}/inbox`, { waitUntil: "load" });
await page.locator(`li[data-card="${rid}"]`).waitFor({ timeout: 10000 });
await page.getByRole("radio", { name: "Reviews" }).click();
const kindInUrl = await until(() => new URL(page.url()).searchParams.get("kind") === "review", 3000);
await until(async () => (await page.locator(`li[data-card="${comment.id}"]`).count()) === 0, 5000);
const reviewCard = page.locator(`li[data-card="${rid}"]`);
const column = await reviewCard.evaluate((el) => el.closest("section")?.getAttribute("aria-label")).catch(() => null);
const others = await page.locator(`li[data-card="${comment.id}"]`).count();
const tag = await reviewCard.innerText().catch(() => "");
const inline = await reviewCard.locator('[data-cite="s001"]').evaluateAll((els) => els.map((e) => `${e.textContent}|${e.closest("[class*=line-clamp]") ? "inline" : "apart"}`));
check("the board's Reviews switch shows the review alone", !!kindInUrl && others === 0 && column === "In progress", `kind in URL ${!!kindInUrl}, comment cards ${others}, column ${column}`);
check("a review card draws its cites inline as page chips, names no one twice, and has no chips line or assignee chip", inline.join() === "p. 1|inline" && !/@s00\d|review by/.test(tag) && /review ·/.test(tag) && (tag.match(/\bw1\b/g) ?? []).length <= 1, `kind in URL ${!!kindInUrl}, comment cards ${others}, column ${column}, text ${JSON.stringify(tag.replace(/\s+/g, " "))}`);
const yourTurn = await page.locator('section[aria-label="Your turn"]').count();
const oldName = await page.locator('section[aria-label="Review"]').count();
check("the column formerly Review is Your turn", yourTurn === 1 && oldName === 0, `Your turn ${yourTurn}, Review ${oldName}`);
await reviewCard.locator("a").first().click();
const link = page.locator('aside[aria-label="Comment chat"] a[data-cite="s001"]').first();
const href = await link.waitFor({ timeout: 5000 }).then(() => link.getAttribute("href"), () => null);
check("the board's chat links a cite to the slide in Review mode", href === `/${token}/?slide=s001&mode=review`, String(href));
await page.goto(`${base}/inbox?kind=comment`, { waitUntil: "load" });
await page.locator(`li[data-card="${comment.id}"]`).waitFor({ timeout: 10000 }).catch(() => {});
const commentsOnly = (await page.locator(`li[data-card="${rid}"]`).count()) === 0 && (await page.locator(`li[data-card="${comment.id}"]`).count()) === 1;
check("kind=comment in the address shows comments only", commentsOnly, page.url());
await page.goto(`${base}/inbox?kind=review`, { waitUntil: "load" });
await page.locator(`li[data-card="${rid}"] [data-cite="s001"]`).click();
const jumped = await until(() => { const u = new URL(page.url()); return u.pathname === `/${token}/` && u.searchParams.get("slide") === "s001" && u.searchParams.get("mode") === "review"; }, 8000);
const reviewMode = jumped ? await page.locator('[data-chrome="mode"]').getByRole("radio", { name: "Review" }).getAttribute("aria-checked").catch(() => null) : null;
check("a chip on a board card opens the cited slide in Review mode", !!jumped && reviewMode === "true", `${page.url()}, Review checked ${reviewMode}`);

await browser.close();
await server.stop();
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
