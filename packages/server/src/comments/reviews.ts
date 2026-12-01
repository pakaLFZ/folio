/**
 * Reviews: comments an agent writes first (`kind: "review"`), citing pages
 * as `@s012` (`spec/comments/reviews.md`). Writing one checks every cite
 * against the deck order, anchors it on the slide asked for, else the first
 * cited slide, else the first slide, and stores it through the comment
 * service, so a review is a comment in every other respect.
 */
import { parseCites, reviewAnchor, unknownCitesMessage, type Box, type FolioComment } from "@folio/core";
import type { FolioApp } from "../app.js";
import type { DeckStore } from "../deckstore.js";
import { readBody, sendJson, sendProblem, type Router } from "../httpkit.js";
import { deckOr404, workerOf } from "../routes-deck.js";
import type { CommentService } from "./service.js";
import { listComments } from "./store.js";

/** What an agent sends to write a review. */
export interface ReviewInput {
  text: string;
  slide?: string | null;
  region?: Box | null;
}

/** A refused review: empty text, a user author, an unknown cite or slide. */
export class ReviewRefused extends Error {}

/**
 * Write a review.
 *
 * @param comments - the comment service that stores it.
 * @param store - the deck.
 * @param input - the text, and the anchor slide and region when given.
 * @param worker - the agent writing it; the user cannot.
 * @returns the stored review; throws `ReviewRefused` naming what is wrong.
 */
export function createReview(comments: CommentService, store: DeckStore, input: ReviewInput, worker: string): FolioComment {
  const text = (input.text ?? "").trim();
  if (!text) throw new ReviewRefused("a review needs text");
  if (worker === comments.user) throw new ReviewRefused("a review is written by an agent: name it with --worker (the x-folio-worker header)");
  const order = store.slideIds();
  const { unknown } = parseCites(text, order);
  if (unknown.length) throw new ReviewRefused(unknownCitesMessage(unknown, order));
  if (input.slide && !order.includes(input.slide)) throw new ReviewRefused(unknownCitesMessage([input.slide], order).replace("unknown slide cites", "no such slide"));
  const slide = reviewAnchor(text, order, input.slide);
  if (!slide) throw new ReviewRefused("the deck has no slides to review");
  return comments.create(store, { slide, region: input.region ?? null, marks: [], text, kind: "review" }, worker);
}

/**
 * A deck's reviews, the open ones or all.
 *
 * @returns reviews oldest first.
 */
export function listReviews(store: DeckStore, all = false): FolioComment[] {
  return listComments(store, all)
    .filter((c) => c.kind === "review" && (all || c.status !== "resolved"))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * `POST /<deck>/reviews {text, slide?, region?}` as the `x-folio-worker`, and
 * `GET /<deck>/reviews[?all]`.
 */
export function reviewRoutes(router: Router, app: FolioApp, comments: CommentService): void {
  router.on("GET", "/:deck/reviews", (_req, res, p, url) => {
    const store = deckOr404(app, res, p.deck!);
    if (store) sendJson(res, 200, { deck: store.token, order: store.slideIds(), reviews: listReviews(store, url.searchParams.has("all")) });
  });
  router.on("POST", "/:deck/reviews", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const body = await readBody<ReviewInput>(req);
    try {
      sendJson(res, 201, createReview(comments, store, body ?? { text: "" }, workerOf(req)));
    } catch (error) {
      sendProblem(res, 422, "Review refused", (error as Error).message);
    }
  });
}
