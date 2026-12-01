import { describe, expect, it } from "vitest";
import { inboxEventAffects } from "../src/inbox/inboxEvents";

const event = (type: string, deck: string) => ({ type, deck });

describe("inbox reload decision", () => {
  it("re-fetches on a comment, draft, read-state change or resync for the scoped deck", () => {
    for (const type of ["comment", "draft", "read", "resync"]) {
      expect(inboxEventAffects(event(type, "aaaaaaaa"), "aaaaaaaa")).toBe(true);
    }
  });

  it("ignores other event kinds", () => {
    expect(inboxEventAffects(event("slide", "aaaaaaaa"), "aaaaaaaa")).toBe(false);
    expect(inboxEventAffects(event("deck.changed", "aaaaaaaa"), "aaaaaaaa")).toBe(false);
    expect(inboxEventAffects(event("reading", "aaaaaaaa"), "aaaaaaaa")).toBe(false);
  });

  it("ignores a relevant event from another deck in single deck mode", () => {
    for (const type of ["comment", "draft", "resync"]) {
      expect(inboxEventAffects(event(type, "bbbbbbbb"), "aaaaaaaa")).toBe(false);
    }
  });

  it("accepts any deck when not scoped (deck list mode)", () => {
    expect(inboxEventAffects(event("comment", "aaaaaaaa"), null)).toBe(true);
    expect(inboxEventAffects(event("comment", "bbbbbbbb"), null)).toBe(true);
  });

  it("still ignores a non-event when not scoped", () => {
    expect(inboxEventAffects(event("slide", "aaaaaaaa"), null)).toBe(false);
  });
});