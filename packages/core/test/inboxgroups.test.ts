import { describe, expect, it } from "vitest";
import { pageGroups } from "../src/inbox.js";

const row = (id: string, slide: string, page: number | null, deck = "d1", deckTitle = "Deck") => ({ id, deck, deckTitle, slide, page });

describe("pageGroups", () => {
  it("puts one slide's cards together, in page order, keeping each group's card order", () => {
    const groups = pageGroups([row("a", "s009", 9), row("b", "s002", 2), row("c", "s009", 9), row("d", "s002", 2)]);
    expect(groups.map((g) => [g.page, g.rows.map((r) => r.id).join("")])).toEqual([[2, "bd"], [9, "ac"]]);
  });
  it("puts a slide no longer in the deck last, by id", () => {
    const groups = pageGroups([row("a", "s100", null), row("b", "s050", null), row("c", "s003", 3)]);
    expect(groups.map((g) => g.slide)).toEqual(["s003", "s050", "s100"]);
  });
  it("keeps decks apart, ordered by title", () => {
    const groups = pageGroups([row("a", "s001", 1, "zz", "Second"), row("b", "s001", 1, "aa", "First"), row("c", "s002", 2, "zz", "Second")]);
    expect(groups.map((g) => `${g.deckTitle}:${g.page}`)).toEqual(["First:1", "Second:1", "Second:2"]);
  });
  it("returns nothing for no cards", () => {
    expect(pageGroups([])).toEqual([]);
  });
});