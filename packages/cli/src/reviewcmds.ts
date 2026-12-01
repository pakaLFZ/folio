/**
 * `folio review add|list`: an agent's reviews of a deck, comments whose first
 * message is the agent's, citing pages as `@s012` (`spec/comments/reviews.md`).
 * A review is written through the running server when there is one, so its
 * screenshots are taken there; without one it is written here and its
 * screenshots wait for `folio comment reshoot`.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { commentTurn, parseCites, type Box, type FolioComment } from "@folio/core";
import { createReview, findWorkspace, FolioApp, listReviews, loadConfig, type DeckStore } from "@folio/server";
import { openDeck } from "./deckcmds.js";
import { findServer } from "./queuecmds.js";
import { attachServices } from "./services.js";

const USAGE = 'usage: folio review add <deck> --worker W [--slide sNNN] [--region x,y,w,h] "text with @s012 cites" | - (stdin) | folio review list <deck> [--json] [--all]';

/**
 * Read `--region x,y,w,h`.
 *
 * @returns the box, or null when not given; throws on anything else.
 */
export function parseRegion(value: string | undefined): Box | null {
  if (!value) return null;
  const n = value.split(",").map((v) => Number(v.trim()));
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v)) || n[2]! <= 0 || n[3]! <= 0) throw new Error(`--region ${value}: give x,y,w,h in canvas units, w and h above 0`);
  return n as Box;
}

/** The deck, its workspace app and the deck as that app holds it. */
function openReviewDeck(deck: string | undefined): { app: FolioApp; store: DeckStore } {
  if (!deck) throw new Error(USAGE);
  const { store } = openDeck(deck);
  const app = new FolioApp(loadConfig(findWorkspace(store.dir)));
  return { app, store: app.workspace.findDeck(store.dir)! };
}

/** A review's pages in one line: `p. 2 (s002), p. 5 (s005)`. */
function pagesLine(store: DeckStore, c: FolioComment): string {
  const order = store.slideIds();
  const cites = parseCites(c.thread[0]?.text ?? "", order).cites;
  const anchor = `on ${c.slide} (p. ${order.indexOf(c.slide) + 1})`;
  return cites.length ? `${anchor}, cites ${cites.map((x) => `p. ${x.page} (${x.slide})`).join(", ")}` : anchor;
}

/**
 * Send the review to the running server, or write it here.
 *
 * @returns the stored review; throws with the server's or the service's refusal.
 */
async function writeReview(app: FolioApp, store: DeckStore, body: { text: string; slide: string | null; region: Box | null }, worker: string): Promise<FolioComment> {
  const base = await findServer(app);
  if (!base) return createReview(attachServices(app, false).comments, store, body, worker);
  const res = await fetch(`${base}/${store.token}/reviews`, { method: "POST", headers: { "content-type": "application/json", "x-folio-worker": worker }, body: JSON.stringify(body) });
  const reply = (await res.json()) as FolioComment & { detail?: string };
  if (!res.ok) throw new Error(String(reply.detail ?? res.status));
  return reply;
}

/** `folio review add <deck> --worker W [--slide S] [--region x,y,w,h] "text" | -` */
async function addCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { worker: { type: "string" }, slide: { type: "string" }, region: { type: "string" } } });
  const words = positionals.slice(1);
  const text = (words.length === 1 && words[0] === "-" ? readFileSync(0, "utf8") : words.join(" ")).trim();
  if (!text) throw new Error(USAGE);
  const region = parseRegion(values.region);
  const { app, store } = openReviewDeck(positionals[0]);
  try {
    const c = await writeReview(app, store, { text, slide: values.slide ?? null, region }, values.worker ?? "agent");
    process.stdout.write(`${c.id} review by ${c.thread[0]?.author} ${pagesLine(store, c)}; the user's turn (Your turn on the board)\n`);
  } finally {
    await app.close();
  }
  return 0;
}

/** `folio review list <deck> [--json] [--all]`: the deck's reviews grouped by agent. */
async function listCommand(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { json: { type: "boolean" }, all: { type: "boolean" } } });
  const { app, store } = openReviewDeck(positionals[0]);
  try {
    const user = attachServices(app, false).comments.user;
    const order = store.slideIds();
    const reviews = listReviews(store, !!values.all).map((c) => ({ ...c, page: order.indexOf(c.slide) + 1, cites: parseCites(c.thread[0]?.text ?? "", order).cites, turn: commentTurn(c.thread, user) }));
    if (values.json) {
      process.stdout.write(`${JSON.stringify({ deck: store.token, reviews })}\n`);
      return 0;
    }
    if (!reviews.length) process.stdout.write("no reviews\n");
    const agents = [...new Set(reviews.map((r) => r.thread[0]?.author ?? "agent"))];
    for (const agent of agents) {
      const mine = reviews.filter((r) => (r.thread[0]?.author ?? "agent") === agent);
      process.stdout.write(`${agent} (${mine.length})\n`);
      for (const r of mine) process.stdout.write(`  ${r.id}  ${pagesLine(store, r)}  ${r.status}  ${r.turn}'s turn, ${r.thread.length} messages\n    ${(r.thread[0]?.text ?? "").replace(/\s+/g, " ").slice(0, 160)}\n`);
    }
  } finally {
    await app.close();
  }
  return 0;
}

/** `folio review add|list ...` */
export async function reviewCommand(args: string[]): Promise<number> {
  if (args[0] === "add") return addCommand(args.slice(1));
  if (args[0] === "list") return listCommand(args.slice(1));
  throw new Error(USAGE);
}
