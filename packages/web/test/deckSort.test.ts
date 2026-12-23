import { describe, expect, it } from "vitest";
import type { DeckRow } from "../src/landing/DeckRows";
import { parseSort, sortDecks, sortFolders } from "../src/landing/deckSort";

const day = (n: number) => `2026-12-${String(n).padStart(2, "0")}T00:00:00.000Z`;
const deck = (title: string, edited: number, created: number, opened: number | null, folder: string | null = null): DeckRow => ({ token: title, title, editedAt: day(edited), createdAt: day(created), openedAt: opened === null ? null : day(opened), archived: false, folder });
const decks = [deck("Talk 10", 9, 1, 3), deck("talk 2", 5, 4, null), deck("Alpha", 7, 2, 8)];
const titles = (by: "edited" | "opened" | "created" | "name", reverse = false) => sortDecks(decks, { by, reverse }).map((d) => d.title);

describe("sortDecks", () => {
  it("ranks each date newest first, or oldest first when reversed", () => {
    expect(titles("edited")).toEqual(["Talk 10", "Alpha", "talk 2"]);
    expect(titles("edited", true)).toEqual(["talk 2", "Alpha", "Talk 10"]);
    expect(titles("created")).toEqual(["talk 2", "Alpha", "Talk 10"]);
  });
  it("keeps a deck never opened last in both directions", () => {
    expect(titles("opened")).toEqual(["Alpha", "Talk 10", "talk 2"]);
    expect(titles("opened", true)).toEqual(["Talk 10", "Alpha", "talk 2"]);
  });
  it("orders names ignoring case, numbers by value", () => {
    expect(titles("name")).toEqual(["Alpha", "talk 2", "Talk 10"]);
    expect(titles("name", true)).toEqual(["Talk 10", "talk 2", "Alpha"]);
  });
});

describe("sortFolders", () => {
  const inside = [deck("A", 2, 2, null, "old"), deck("B", 9, 1, null, "new"), deck("C", 1, 8, 5, "old")];
  it("dates a folder by the newest of its decks and puts an empty one last", () => {
    expect(sortFolders(["empty", "old", "new"], inside, { by: "edited", reverse: false })).toEqual(["new", "old", "empty"]);
    expect(sortFolders(["empty", "old", "new"], inside, { by: "created", reverse: false })).toEqual(["old", "new", "empty"]);
    expect(sortFolders(["empty", "old", "new"], inside, { by: "edited", reverse: true })).toEqual(["old", "new", "empty"]);
  });
  it("orders folders by name both ways", () => {
    expect(sortFolders(["b", "A", "c"], [], { by: "name", reverse: true })).toEqual(["c", "b", "A"]);
  });
});

describe("parseSort", () => {
  it("reads a kept choice and the two words older versions kept", () => {
    expect(parseSort('{"by":"opened","reverse":true}')).toEqual({ by: "opened", reverse: true });
    expect(parseSort("name")).toEqual({ by: "name", reverse: false });
    expect(parseSort("edited")).toEqual({ by: "edited", reverse: false });
  });
  it("falls back to last edited, newest first", () => {
    for (const raw of [null, "{", '{"by":"size"}', "7"]) expect(parseSort(raw)).toEqual({ by: "edited", reverse: false });
  });
});
