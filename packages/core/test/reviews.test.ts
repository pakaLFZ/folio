import { describe, expect, it } from "vitest";
import { citeParts, citePartsByPage, filterInbox, inboxIndex, isReview, parseCites, reviewAnchor, unknownCitesMessage, type FolioComment } from "../src/index.js";

const order = ["s001", "s002", "s010", "s012"];

describe("parseCites", () => {
  it("resolves @ids to page numbers in deck order, once each, in the order first cited", () => {
    expect(parseCites("See @s012 and @s002, then @s012 again.", order)).toEqual({ cites: [{ slide: "s012", page: 4 }, { slide: "s002", page: 2 }], unknown: [] });
  });
  it("reports slide-shaped ids the deck does not hold, once each", () => {
    expect(parseCites("@s099 and @s099 and @s001", order)).toEqual({ cites: [{ slide: "s001", page: 1 }], unknown: ["s099"] });
  });
  it("ignores e-mail addresses, other @words and a trailing dash", () => {
    expect(parseCites("mail a@s001.org or ask @agent; (@s010-)", order)).toEqual({ cites: [{ slide: "s010", page: 3 }], unknown: [] });
  });
  it("cites at the start of the text and after punctuation or a newline", () => {
    expect(parseCites("@s001\n(@s002)", order).cites.map((c) => c.page)).toEqual([1, 2]);
  });
  it("cites any slide id the deck holds, not only s-numbers", () => {
    expect(parseCites("on @intro", ["intro"]).cites).toEqual([{ slide: "intro", page: 1 }]);
  });
});

describe("citeParts", () => {
  it("splits a text into plain parts and cites that join back to it", () => {
    const text = "Compare @s002 with @s099 and @s010.";
    const parts = citeParts(text, order);
    expect(parts).toEqual([
      { text: "Compare " },
      { cite: { slide: "s002", page: 2 }, raw: "@s002" },
      { text: " with @s099 and " },
      { cite: { slide: "s010", page: 3 }, raw: "@s010" },
      { text: "." },
    ]);
    expect(parts.map((p) => ("text" in p ? p.text : p.raw)).join("")).toBe(text);
  });
  it("splits by a page table as the board does, leaving ids not in it as text", () => {
    expect(citePartsByPage("on @s010 and @s001", { s010: 3 })).toEqual([{ text: "on " }, { cite: { slide: "s010", page: 3 }, raw: "@s010" }, { text: " and @s001" }]);
    expect(citePartsByPage("@toString @s1", {})).toEqual([{ text: "@toString @s1" }]);
  });
  it("gives one plain part for a text without cites, and none for an empty one", () => {
    expect(citeParts("no cites", order)).toEqual([{ text: "no cites" }]);
    expect(citeParts("", order)).toEqual([]);
  });
});

describe("reviewAnchor and the refusal", () => {
  it("anchors on the slide asked for, else the first cite, else the first slide", () => {
    expect(reviewAnchor("@s010 @s002", order, "s001")).toBe("s001");
    expect(reviewAnchor("@s010 @s002", order)).toBe("s010");
    expect(reviewAnchor("no cites", order)).toBe("s001");
    expect(reviewAnchor("no cites", [])).toBeNull();
  });
  it("names the unknown cites and the deck's range", () => {
    expect(unknownCitesMessage(["s099", "s100"], order)).toBe("unknown slide cites: @s099, @s100 (the deck has s001..s012)");
    expect(unknownCitesMessage(["s2"], [])).toBe("unknown slide cites: @s2 (the deck has no slides)");
  });
});

describe("reviews on the board", () => {
  const at = "2026-12-01T10:00:00.000Z";
  const comment = (id: string, kind?: "review"): FolioComment => ({
    id, ...(kind ? { kind } : {}), deck: "tok", slide: "s002", slideRev: "r", region: [0, 0, 960, 540], marks: [], components: [], shots: null,
    thread: [{ author: kind ? "w1" : "user", at, text: kind ? "Merge @s010 into @s012" : "fix" }], status: "open", assignee: kind ? "w1" : null,
    followers: kind ? ["w1", "user"] : ["user"], createdAt: at, updatedAt: at,
  });
  const rows = inboxIndex([comment("c1"), comment("r1", "review")].map((c) => ({ comment: c, deckTitle: "Talk", orphaned: null, order })), {});
  it("puts a review in the user's turn with its kind and cites", () => {
    const review = rows.find((r) => r.id === "r1")!;
    expect([review.view, review.turn, review.kind, review.unread, review.following]).toEqual(["review", "user", "review", 1, true]);
    expect(review.cites).toEqual([{ slide: "s010", page: 3 }, { slide: "s012", page: 4 }]);
    const replied = { ...comment("r2", "review"), thread: [...comment("r2", "review").thread, { author: "user", at, text: "and @s001?" }] };
    expect(inboxIndex([{ comment: replied, deckTitle: "Talk", orphaned: null, order }], {})[0]!.cites).toEqual([{ slide: "s010", page: 3 }, { slide: "s012", page: 4 }, { slide: "s001", page: 1 }]);
    expect(rows.find((r) => r.id === "c1")!.kind).toBeUndefined();
  });
  it("filters by kind: comment, review or all", () => {
    expect(filterInbox(rows, { kind: "review" }).map((r) => r.id)).toEqual(["r1"]);
    expect(filterInbox(rows, { kind: "comment" }).map((r) => r.id)).toEqual(["c1"]);
    expect(filterInbox(rows, { kind: "all" })).toHaveLength(2);
  });
  it("tells a review from a comment", () => {
    expect([isReview(comment("r", "review")), isReview(comment("c"))]).toEqual([true, false]);
  });
});
