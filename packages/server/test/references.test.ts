import { describe, expect, it } from "vitest";
import { referenceOf } from "../src/references.js";

const record = { "container-title": "Science Advances", "container-title-short": "Sci. Adv.", volume: "8", "article-number": "eade1473", author: [{ family: "Evans" }, { family: "B" }, { family: "C" }], issued: { "date-parts": [[2022]] } };

describe("looking a paper up", () => {
  it("answers the text and the markup linked to the DOI, and asks for a paper once", async () => {
    let asked = 0;
    const fetchOnce = async () => ((asked += 1), record);
    const [a, b] = await Promise.all([referenceOf("10.1000/once", fetchOnce), referenceOf("https://doi.org/10.1000/ONCE", fetchOnce)]);
    expect(a).toEqual({ doi: "10.1000/once", text: "Evans et al., Sci. Adv. 8, eade1473 (2022)", markup: "[Evans et al., Sci. Adv. 8, eade1473 (2022)](https://doi.org/10.1000/once)" });
    expect(b).toEqual(a);
    expect(asked).toBe(1);
  });
  it("tries again after a failure", async () => {
    await expect(referenceOf("10.1000/again", async () => Promise.reject(new Error("offline")))).rejects.toThrow("offline");
    await expect(referenceOf("10.1000/again", async () => record)).resolves.toMatchObject({ doi: "10.1000/again" });
  });
  it("refuses words that are no DOI, naming the forms it takes", async () => {
    await expect(referenceOf("Evans 2022")).rejects.toThrow(/10\.xxxx/);
  });
});
