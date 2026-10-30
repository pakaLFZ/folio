import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  loadPack, makeSlideSpec, normalizeLinkTarget, parseLinkTarget, parseMarkup, plainText, resolveOverrides, serializeMarkup, slideContentWarnings, type Pack,
} from "../src/index.js";

const AT = "2026-10-30T00:00:00.000Z";
const packJson = JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8"));
const loaded = loadPack(packJson);
if (!loaded.ok) throw new Error(loaded.problems.join("\n"));
const pack: Pack = loaded.pack;
const where = { deck: "d", slide: "s001" };

describe("link targets", () => {
  it("parses a slide id and a URL, and nothing else", () => {
    expect(parseLinkTarget("#s012")).toEqual({ kind: "slide", id: "s012" });
    expect(parseLinkTarget("https://example.com/a")).toEqual({ kind: "url", href: "https://example.com/a" });
    expect(parseLinkTarget("http://example.com")).toEqual({ kind: "url", href: "http://example.com" });
    expect(parseLinkTarget("#x")).toBeNull();
    expect(parseLinkTarget("s012")).toBeNull();
    expect(parseLinkTarget("ftp://example.com")).toBeNull();
    expect(parseLinkTarget("")).toBeNull();
  });
  it("normalizes a --to value: s012 and #s012 both become #s012, a URL stays", () => {
    expect(normalizeLinkTarget("s012")).toBe("#s012");
    expect(normalizeLinkTarget("#s012")).toBe("#s012");
    expect(normalizeLinkTarget("https://example.com")).toBe("https://example.com");
    expect(normalizeLinkTarget("not a link")).toBeNull();
  });
});

describe("inline link markup", () => {
  it("parses [text](#s012) and [text](https://...) into linked runs", () => {
    const runs = parseMarkup("See [the results](#s012) and [the web](https://example.com).");
    expect(runs.filter((r) => r.link)).toEqual([
      expect.objectContaining({ text: "the results", link: "#s012" }),
      expect.objectContaining({ text: "the web", link: "https://example.com" }),
    ]);
  });
  it("round-trips a plain slide link and a URL link", () => {
    for (const s of ["Go to [results](#s012).", "Open [the site](https://example.com).", "[**bold**](https://example.com)", "[x_{2}](#s003)"]) {
      expect(serializeMarkup(parseMarkup(s))).toBe(s);
    }
  });
  it("keeps the link's own formatting inside the link text", () => {
    expect(parseMarkup("[**bold**](https://example.com)")[0]).toMatchObject({ text: "bold", bold: true, link: "https://example.com" });
  });
  it("splits a link with a subscript into runs that share the link", () => {
    const runs = parseMarkup("[x_{2}](#s003)");
    expect(runs.map((r) => [r.text, r.link])).toEqual([["x", "#s003"], ["2", "#s003"]]);
    expect(runs[1]).toMatchObject({ script: "sub" });
  });
  it("keeps a styled span laid over a link round-tripping", () => {
    const source = "[[color=magenta|[text](#s012)]]";
    const runs = parseMarkup(source);
    expect(runs[0]).toMatchObject({ text: "text", color: "magenta", link: "#s012" });
    expect(serializeMarkup(runs)).toBe(source);
  });
  it("strips link syntax in plainText", () => {
    expect(plainText("See [results](#s012).")).toBe("See results.");
    expect(plainText("[the site](https://example.com)")).toBe("the site");
  });
  it("leaves a literal bracket that does not start a link alone", () => {
    expect(parseMarkup("a [b] c")).toEqual([expect.objectContaining({ text: "a [b] c" })]);
    expect(serializeMarkup(parseMarkup("a [b] c"))).toBe("a [b] c");
  });
  it("keeps $...$ math and a link separate in one slot", () => {
    const runs = parseMarkup("See [results](#s012) and $x + y$.");
    expect(runs.find((r) => r.link)).toMatchObject({ text: "results", link: "#s012" });
    expect(runs.find((r) => r.math)).toMatchObject({ text: "x + y", math: "inline" });
    expect(serializeMarkup(runs)).toBe("See [results](#s012) and $x + y$.");
  });
  it("keeps math before a link and round-trips", () => {
    expect(serializeMarkup(parseMarkup("$x + y$ then [results](#s012)"))).toBe("$x + y$ then [results](#s012)");
  });
  it("allows math inside a link's text", () => {
    const runs = parseMarkup("[$x + y$](#s012)");
    expect(runs[0]).toMatchObject({ text: "x + y", math: "inline", link: "#s012" });
    expect(serializeMarkup(runs)).toBe("[$x + y$](#s012)");
  });
});

describe("whole-slot link", () => {
  it("validates and resolves an override link, and refuses a non-target", () => {
    const ok = resolveOverrides(pack, "note-figure", { slots: { note: { link: "#s002" } } });
    expect(ok.layout?.slots.note?.link).toBe("#s002");
    expect(ok.problems).toEqual([]);
    const url = resolveOverrides(pack, "note-figure", { slots: { note: { link: "https://example.com" } } });
    expect(url.layout?.slots.note?.link).toBe("https://example.com");
    const bad = resolveOverrides(pack, "note-figure", { slots: { note: { link: "not a link" } } });
    expect(bad.problems.map((p) => p.message).join("\n")).toMatch(/a link must be "#sNNN"/);
  });
});

describe("check finding", () => {
  it("reports a link to a slide not in the deck, and stays quiet when it exists", () => {
    const spec = makeSlideSpec("note-figure", { note: "See [results](#s002)." });
    const warnings = slideContentWarnings(where, spec, pack, AT, {}, ["s001"]);
    expect(warnings.map((w) => w.code)).toContain("FOLIO-LNK-001");
    expect(warnings.find((w) => w.code === "FOLIO-LNK-001")!.args).toEqual({ slot: "note", target: "s002" });
    expect(slideContentWarnings(where, spec, pack, AT, {}, ["s001", "s002"]).map((w) => w.code)).not.toContain("FOLIO-LNK-001");
  });
  it("reports a whole-slot link to a missing slide", () => {
    const spec = makeSlideSpec("note-figure", { note: "Results", overrides: { slots: { note: { link: "#s009" } } } });
    const warnings = slideContentWarnings(where, spec, pack, AT, {}, ["s001"]);
    const link = warnings.find((w) => w.code === "FOLIO-LNK-001");
    expect(link?.args).toEqual({ slot: "note", target: "s009" });
  });
  it("does not report a URL link", () => {
    const spec = makeSlideSpec("note-figure", { note: "See [the web](https://example.com)." });
    expect(slideContentWarnings(where, spec, pack, AT, {}, ["s001"]).map((w) => w.code)).not.toContain("FOLIO-LNK-001");
  });
});
