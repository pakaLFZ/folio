import { describe, expect, it } from "vitest";
import { TOOLS, toolList, toolNames } from "../src/tools.js";

const CLI_VERB: Record<string, string> = {
  list_decks: "deck list",
  list_slides: "folio slide list",
  read_slide: "folio show",
  new_slide: "folio new",
  patch_slide: "folio patch",
  check: "folio check",
  fits: "folio fits",
  shot: "folio shot",
  list_comments: "folio comments",
  read_comment: "folio comment show",
  reply_comment: "folio comment reply",
};

describe("tool table", () => {
  it("mirrors every required CLI verb one-to-one", () => {
    expect(toolNames()).toEqual(Object.keys(CLI_VERB));
  });

  it("gives every tool a name, a description naming its verb, and an input schema", () => {
    for (const tool of TOOLS) {
      expect(tool.name).toBeTruthy();
      expect(tool.description).toContain(CLI_VERB[tool.name]);
      expect(tool.inputSchema).toMatchObject({ type: "object", properties: expect.any(Object), required: expect.any(Array) });
    }
  });

  it("declares the required arguments only", () => {
    const byName = Object.fromEntries(TOOLS.map((t) => [t.name, t.inputSchema.required as string[]]));
    expect(byName.new_slide).toEqual(["deck", "layout"]);
    expect(byName.patch_slide).toEqual(["deck", "slide", "ops"]);
    expect(byName.read_slide).toEqual(["deck", "slide"]);
    expect(byName.reply_comment).toEqual(["comment", "text"]);
    expect(byName.list_decks).toEqual([]);
  });

  it("lists the same tools through toolList", () => {
    expect(toolList().tools).toEqual(TOOLS);
  });
});
