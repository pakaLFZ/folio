import { afterEach, describe, expect, it, vi } from "vitest";
import { renderedLines, widestRect } from "../src/slide/measure";

describe("widestRect (Safari wrapped-text rect, WebKit bug 296765)", () => {
  it("returns the widest non-empty rect, skipping a stray zero-width rect first", () => {
    const rects = [
      { width: 0, bottom: 498.88 },
      { width: 46.22, bottom: 594.88 },
    ];
    expect(widestRect(rects)).toBe(rects[1]);
  });

  it("returns undefined for an empty list", () => {
    expect(widestRect([])).toBeUndefined();
  });

  it("returns undefined when every rect is empty", () => {
    expect(widestRect([{ width: 0 }, { width: 0 }])).toBeUndefined();
  });

  it("keeps the widest when several rects are non-empty", () => {
    const rects = [{ width: 10 }, { width: 46 }, { width: 3 }];
    expect(widestRect(rects)).toBe(rects[1]);
  });
});

describe("renderedLines skips Safari's stray zero-width range rect (WebKit bug 296765)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("puts a wrapped word on its real line, not the stray zero-width line", () => {
    // A text node holds two words that wrap onto two lines. Safari's
    // getClientRects() for the wrapped second word returns a bogus zero-width
    // rect on line 1 before its real rect on line 2; taking the first rect
    // would glue it to "first", taking the widest keeps it on its own line.
    const textNode = { textContent: "first second" };
    let startOffset = 0;
    const range = {
      setStart: (_node: unknown, offset: number) => {
        startOffset = offset;
      },
      setEnd: () => {},
      getClientRects: () =>
        startOffset === 0
          ? [{ width: 50, bottom: 10 }] // "first" on line 1
          : [
              { width: 0, bottom: 10 }, // "second": stray zero-width rect, line 1
              { width: 50, bottom: 100 }, // "second": real rect, line 2
            ],
    };
    const walker = {
      nextNode: vi.fn().mockReturnValueOnce(textNode).mockReturnValue(null),
    };
    const text = {
      getBoundingClientRect: () => ({ height: 200 }),
      offsetHeight: 200,
    };

    vi.stubGlobal("document", {
      createRange: () => range,
      createTreeWalker: () => walker,
    });
    vi.stubGlobal("NodeFilter", { SHOW_TEXT: 4 });

    // pitchPx 40 and height 200 give half = (40 * 200) / (2 * 200) = 20, so
    // bottoms 10 and 100 are different lines but 10 and 10 are the same.
    expect(renderedLines(text as unknown as HTMLElement, 40)).toEqual(["first", "second"]);
  });
});
