import { describe, expect, it } from "vitest";
import {
  missingChromium, missingComment, missingDeck, missingLayout, missingPack, missingPackWorkspace, missingSlide,
} from "../src/refusals.js";

describe("refusals name what is missing and the fix", () => {
  it("missingDeck names the reference, the decks folder and the create command", () => {
    const message = missingDeck("talk", "/root/decks");
    expect(message).toContain("no deck at talk");
    expect(message).toContain("/root/decks");
    expect(message).toContain("folio init-deck");
  });

  it("missingPack names the pack, the folder, what is installed and the import command", () => {
    const message = missingPack("nus-icl@2", "/root/templates", ["plain"]);
    expect(message).toContain("nus-icl@2");
    expect(message).toContain("/root/templates");
    expect(message).toContain("plain");
    expect(message).toContain("folio pack import");
  });

  it("missingLayout names the layout, the pack and every layout there is", () => {
    const message = missingLayout("title-x", "nus-icl", ["title", "blank"]);
    expect(message).toContain("title-x");
    expect(message).toContain("nus-icl");
    expect(message).toContain("title, blank");
    expect(message).toContain("folio layouts");
  });

  it("missingSlide names the slide, the deck and every slide it has", () => {
    const message = missingSlide("talk", "s009", ["s001", "s002"]);
    expect(message).toContain("s009");
    expect(message).toContain("talk");
    expect(message).toContain("s001, s002");
    expect(message).toContain("folio slide list talk");
  });

  it("missingComment names the id, the workspace and how to list comments", () => {
    const message = missingComment("c001", "/root");
    expect(message).toContain("c001");
    expect(message).toContain("/root");
    expect(message).toContain("list_comments");
  });

  it("missingChromium names the install command", () => {
    expect(missingChromium()).toContain("pnpm add -w playwright@1.62.1");
    expect(missingChromium()).toContain("playwright install chromium");
  });

  it("missingPackWorkspace names the into argument and the init-deck fix", () => {
    const message = missingPackWorkspace();
    expect(message).toContain("no folio workspace");
    expect(message).toContain("into");
    expect(message).toContain("folio init-deck");
  });

  it("no refusal is a stack trace", () => {
    for (const message of [missingDeck("x", "/d"), missingPack("p", "/t", []), missingLayout("l", "p", []), missingSlide("d", "s", []), missingComment("c", "/r"), missingChromium(), missingPackWorkspace()]) {
      expect(message).not.toMatch(/\n {2}at |Error:|\.ts:\d+/);
    }
  });
});
