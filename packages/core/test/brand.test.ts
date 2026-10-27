import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { brandTheme, brandWriteProblem, cssColor, defaultBrandTheme, fontFamilyOf, formatBrandProblem, loadPack, logoDecoration, resolveBrand, themedPack, type BrandedPack, type Pack } from "../src/index.js";

const nusIcl = JSON.parse(readFileSync(new URL("../../../templates/nus-icl/pack.json", import.meta.url), "utf8"));

function load(json: unknown): Pack {
  const r = loadPack(structuredClone(json));
  if (!r.ok) throw new Error(r.problems.join("\n"));
  return r.pack;
}

const pack = load(nusIcl);

/** nus-icl with a brand logo, so `logo: true` decorations and logo overrides can be tested. */
function packWithLogo(): Pack {
  const json = structuredClone(nusIcl);
  json.brand = { logo: { image: "images/mark.svg", wordmark: "DENG GROUP", style: "wordmark", backgrounds: ["plain"] } };
  return load(json);
}

const problemsOf = (pack: Pack, raw: unknown) => resolveBrand(pack, raw).problems.map(formatBrandProblem);

describe("resolveBrand with no override", () => {
  it("gives the pack's own colours, an empty font remap and the pack's logo", () => {
    const { theme, problems } = resolveBrand(pack, undefined);
    expect(problems).toEqual([]);
    expect(theme).toEqual(defaultBrandTheme(pack));
    expect(theme!.colors.magenta).toBe("#C71585");
    expect(theme!.fonts).toEqual({});
    expect(theme!.logo).toBeNull();
  });

  it("keeps a pack with no brand and a deck with no brand loading as today", () => {
    expect(load(nusIcl).brand).toEqual({ logo: null });
    expect(themedPack(pack, undefined).colors).toEqual(pack.colors);
  });
});

describe("font remap", () => {
  it("remaps among the pack's shipped families", () => {
    const { theme, problems } = resolveBrand(pack, { fonts: { Roboto: "Liberation Sans" } });
    expect(problems).toEqual([]);
    expect(theme!.fonts).toEqual({ Roboto: "Liberation Sans" });
  });

  it("accepts a generic CSS family as the target", () => {
    const { theme, problems } = resolveBrand(pack, { fonts: { Roboto: "sans-serif" } });
    expect(problems).toEqual([]);
    expect(theme!.fonts.Roboto).toBe("sans-serif");
  });

  it("refuses a key that is not a shipped family, naming the pack's families", () => {
    const problems = problemsOf(pack, { fonts: { display: "Liberation Sans" } });
    expect(problems).toEqual([expect.stringContaining('brand.fonts.display: "display" is not a font family of pack nus-icl (known: Liberation Sans, Roboto, Liberation Mono)')]);
  });

  it("refuses a value that is neither a shipped family nor a generic family", () => {
    const problems = problemsOf(pack, { fonts: { Roboto: "Comic Sans" } });
    expect(problems).toEqual([expect.stringContaining('brand.fonts.Roboto: "Comic Sans" is not a font family of pack nus-icl or a generic CSS family')]);
  });
});

describe("colour remap", () => {
  it("merges a hex over the pack's colour, deck winning", () => {
    const { theme, problems } = resolveBrand(pack, { colors: { magenta: "#003366" } });
    expect(problems).toEqual([]);
    expect(theme!.colors.magenta).toBe("#003366");
    expect(theme!.colors.green).toBe("#006400");
  });

  it("refuses a colour the pack does not name", () => {
    const problems = problemsOf(pack, { colors: { navy: "#003366" } });
    expect(problems).toEqual([expect.stringContaining('brand.colors.navy: "navy" is not a colour of pack nus-icl (known: magenta, red, orange, green, smoke, rose)')]);
  });

  it("refuses a value that is not a hex", () => {
    const problems = problemsOf(pack, { colors: { magenta: "navy" } });
    expect(problems).toEqual([expect.stringContaining('brand.colors.magenta: "navy" is not a hex colour; write "#cc0000"')]);
  });
});

describe("logo override", () => {
  it("lays a partial logo over the pack's and marks a deck image as deck-relative", () => {
    const p = packWithLogo();
    const { theme, problems } = resolveBrand(p, { logo: { image: "brand/logo.svg", wordmark: "MY LAB" } });
    expect(problems).toEqual([]);
    expect(theme!.logo).toEqual({ image: "brand/logo.svg", wordmark: "MY LAB", style: "wordmark", backgrounds: ["plain"] });
    expect(theme!.logoImageFromDeck).toBe(true);
  });

  it("leaves the pack's image pack-relative when the deck does not touch it", () => {
    const p = packWithLogo();
    const { theme } = resolveBrand(p, { logo: { wordmark: "MY LAB" } });
    expect(theme!.logoImageFromDeck).toBe(false);
    expect(theme!.logo!.image).toBe("images/mark.svg");
  });

  it("refuses a logo whose style is not a role", () => {
    const p = packWithLogo();
    const problems = problemsOf(p, { logo: { style: "wordmark2" } });
    expect(problems).toEqual([expect.stringContaining('brand.logo.style: "wordmark2" is not a role of the pack')]);
  });

  it("refuses a logo whose backgrounds name nothing in the theme", () => {
    const p = packWithLogo();
    const problems = problemsOf(p, { logo: { backgrounds: ["navy"] } });
    expect(problems).toEqual([expect.stringContaining('brand.logo.backgrounds: "navy" is not one of the theme\'s backgrounds')]);
  });

  it("refuses a logo with both image and wordmark null", () => {
    const problems = problemsOf(pack, { logo: { image: null, wordmark: null } });
    expect(problems).toEqual([expect.stringContaining('brand.logo: a brand logo needs at least one of "image" or "wordmark"')]);
  });

  it("refuses an unknown brand key naming the three tokens", () => {
    const problems = problemsOf(pack, { foo: 1 });
    expect(problems).toEqual([expect.stringContaining('brand.foo: unknown key "foo"; a brand holds only "fonts", "colors" and "logo"')]);
  });
});

describe("themedPack and resolution", () => {
  it("remaps a role's font through the merged theme", () => {
    const themed = themedPack(pack, { fonts: { Roboto: "Liberation Sans" } });
    expect(themed.brandFonts).toEqual({ Roboto: "Liberation Sans" });
    expect(fontFamilyOf(themed, { font: "Roboto" })).toBe('"Liberation Sans", Arial, Helvetica, sans-serif');
  });

  it("resolves a merged colour through cssColor", () => {
    const themed = themedPack(pack, { colors: { magenta: "#003366" } });
    expect(cssColor("magenta", themed.colors, "#111111")).toBe("#003366");
  });

  it("keeps geometry untouched: layouts and boxes are the same object values", () => {
    const themed = themedPack(pack, { colors: { magenta: "#003366" } });
    expect(themed.layouts).toEqual(pack.layouts);
    expect(themed.roles.body!.size).toBe(pack.roles.body!.size);
  });

  it("resolves a logo: true decoration to the merged logo, and an ordinary decoration to itself", () => {
    const p = packWithLogo();
    const themed = themedPack(p, { logo: { wordmark: "MY LAB" } }) as BrandedPack;
    expect(logoDecoration(themed, { logo: true, box: [10, 10, 100, 20] } as never)).toMatchObject({ image: "images/mark.svg", text: "MY LAB", style: "wordmark", imageFromDeck: false });
    expect(logoDecoration(themed, { image: "images/x.svg", text: null, style: null, box: [10, 10, 100, 20] } as never)).toMatchObject({ image: "images/x.svg", text: null, style: null, imageFromDeck: false });
  });
});

describe("brandWriteProblem", () => {
  it("is null for a valid brand", () => {
    expect(brandWriteProblem(pack, { colors: { magenta: "#003366" }, fonts: { Roboto: "Liberation Sans" } })).toBeNull();
  });
  it("lists every problem for an invalid brand", () => {
    const reason = brandWriteProblem(pack, { colors: { navy: "#003366" }, fonts: { display: "Liberation Sans" } });
    expect(reason).toContain("brand.colors.navy:");
    expect(reason).toContain("brand.fonts.display:");
  });
});

describe("pack schema accepts the brand tokens", () => {
  it("accepts a pack with a brand logo", () => {
    const json = structuredClone(nusIcl);
    json.brand = { logo: { wordmark: "DENG GROUP", style: "wordmark" } };
    const r = loadPack(json);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pack.brand.logo!.wordmark).toBe("DENG GROUP");
  });

  it("accepts a decoration with logo: true when the pack has a logo", () => {
    const json = structuredClone(nusIcl);
    json.brand = { logo: { wordmark: "DENG GROUP", style: "wordmark" } };
    json.layouts.title.decorations = [{ logo: true, box: [26, 15, 305, 38] }];
    const r = loadPack(json);
    expect(r.ok).toBe(true);
  });

  it("refuses a decoration with logo: true when the pack has no logo", () => {
    const json = structuredClone(nusIcl);
    json.layouts.title.decorations = [{ logo: true, box: [26, 15, 305, 38] }];
    const r = loadPack(json);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toContain("layouts.title.decorations.0.logo: this decoration names the brand logo, but the pack declares no brand.logo");
  });
});
