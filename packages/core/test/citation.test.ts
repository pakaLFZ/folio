import { describe, expect, it } from "vitest";
import { doiAddress, doiIn, parseMarkup, referenceMarkup, referenceText, shortJournal, type CslRecord } from "../src/index.js";

const alf: CslRecord = {
  "container-title": "Science Advances", "container-title-short": "Sci. Adv.", volume: "8", "article-number": "eade1473",
  author: [{ family: "Evans" }, { family: "Mullangi" }, { family: "Deng" }], issued: { "date-parts": [[2022, 11, 4]] },
};

describe("the DOI a pasted text names", () => {
  it("is read from a bare DOI, doi:, a doi.org address and an arXiv id or address", () => {
    for (const text of ["10.1126/sciadv.ade1473", " doi: 10.1126/SCIADV.ade1473 ", "https://doi.org/10.1126/sciadv.ade1473", "http://dx.doi.org/10.1126/sciadv.ade1473."]) expect(doiIn(text)).toBe("10.1126/sciadv.ade1473");
    for (const text of ["arXiv:2312.07852", "https://arxiv.org/abs/2312.07852v2", "https://arxiv.org/pdf/2312.07852.pdf"]) expect(doiIn(text)).toBe("10.48550/arxiv.2312.07852");
  });
  it("is null for words around a DOI, a number or any other address", () => {
    for (const text of ["see 10.1126/sciadv.ade1473", "10.5", "2312.07852", "https://example.org/10.1126/x", ""]) expect(doiIn(text)).toBeNull();
  });
  it("keeps an address a slide's link can hold, brackets and all", () => {
    const doi = doiIn("10.1016/0010-4655(95)00041-D")!;
    expect(doiAddress(doi)).toBe("https://doi.org/10.1016/0010-4655%2895%2900041-d");
    expect(doiIn(doiAddress(doi))).toBe(doi);
    expect(parseMarkup(referenceMarkup(alf, doi)).every((run) => run.link === doiAddress(doi))).toBe(true);
  });
});

describe("a paper's short reference", () => {
  it("is author, journal, volume, page or article number, year", () => {
    expect(referenceText(alf, "10.1126/sciadv.ade1473")).toBe("Evans et al., Sci. Adv. 8, eade1473 (2022)");
  });
  it("shortens a journal the record gives only in full, and keeps the first page of a range", () => {
    const paper = { "container-title": "The Journal of Chemical Physics", volume: 108, page: "1964-1977", author: [{ family: "Peters" }, { family: "Trout" }], issued: { "date-parts": [[2006]] } };
    expect(referenceText(paper, "10.1063/1.1")).toBe("Peters & Trout, J. Chem. Phys. 108, 1964 (2006)");
  });
  it("names an arXiv preprint by its number and a book by its title", () => {
    expect(referenceText({ author: [{ family: "Leo" }, { family: "Crusoe" }, { family: "R" }], "container-title": "arXiv", issued: { "date-parts": [[2023]] } }, "10.48550/arxiv.2312.07852")).toBe("Leo et al., arXiv:2312.07852 (2023)");
    expect(referenceText({ type: "book", title: "Understanding Molecular Simulation", publisher: "Elsevier", author: [{ family: "Frenkel" }, { family: "Smit" }], issued: { "date-parts": [["2002"]] } }, "10.1016/b978")).toBe("Frenkel & Smit, Understanding Molecular Simulation, Elsevier (2002)");
  });
  it("leaves out what the record does not hold, down to the DOI alone", () => {
    expect(referenceText({ "container-title": "Nature", author: [{ literal: "The Collaboration" }] }, "10.1038/x")).toBe("The Collaboration, Nature");
    expect(referenceText({}, "10.1038/x")).toBe("10.1038/x");
  });
  it("shortens journal names word by word and leaves one word whole", () => {
    const names = { "Chemistry of Materials": "Chem. Mater.", "Computer Physics Communications": "Comput. Phys. Commun.", "Proceedings of the National Academy of Sciences": "Proc. Natl. Acad. Sci.", "Physical Review B": "Phys. Rev. B", "Nature Communications": "Nat. Commun.", Nature: "Nature", "npj Computational Materials": "npj Comput. Mater." };
    for (const [full, short] of Object.entries(names)) expect(shortJournal(full)).toBe(short);
  });
});
