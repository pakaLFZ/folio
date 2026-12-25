/**
 * References for slides (spec/slides/references.md), pure part: the paper a pasted text names, and one paper's CSL-JSON record as the short reference a slide carries, `Evans et al., Sci. Adv. 8, eade1473 (2022)`, linked to its DOI.
 */

/** The CSL-JSON fields a reference reads (https://citationstyles.org); everything may be missing. */
export interface CslRecord {
  type?: string;
  title?: unknown;
  author?: { family?: string; given?: string; literal?: string; name?: string }[];
  editor?: CslRecord["author"];
  "container-title"?: unknown;
  "container-title-short"?: unknown;
  volume?: string | number;
  page?: string;
  "article-number"?: string;
  number?: string | number;
  publisher?: string;
  issued?: { "date-parts"?: (number | string | null)[][] };
  DOI?: string;
}

const DOI = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/\S+)$/i;
const ARXIV = /^(?:arxiv:\s*|https?:\/\/arxiv\.org\/(?:abs|pdf)\/)(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?$/i;

/**
 * The DOI a text names, when the text is that and nothing else: a bare DOI, `doi:...`, a doi.org address, or an arXiv id or address (arXiv registers a DOI for every paper).
 *
 * @returns the DOI in lower case, or null.
 */
export function doiIn(text: string): string | null {
  const words = text.trim();
  const arxiv = ARXIV.exec(words);
  if (arxiv) return `10.48550/arxiv.${arxiv[1]}`;
  const doi = DOI.exec(words)?.[1]?.replace(/[.,;]+$/, "");
  return doi ? decodeDoi(doi).toLowerCase() : null;
}

function decodeDoi(doi: string): string {
  try {
    return decodeURIComponent(doi);
  } catch {
    return doi;
  }
}

/** A DOI's address, with the characters a slide's link target may not hold written as percent codes. */
export function doiAddress(doi: string): string {
  return `https://doi.org/${encodeURI(doi).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/[#?[\]]/g, (c) => encodeURIComponent(c))}`;
}

/** Title words as ISO 4 shortens them; a word not listed stays whole. */
const ABBREVIATIONS: Record<string, string> = Object.fromEntries(
  `Academy Acad.|Accounts Acc.|Acta Acta|Advanced Adv.|Advances Adv.|American Am.|Analysis Anal.|Analytical Anal.|Angewandte Angew.|Annals Ann.|Annual Annu.|Applications Appl.|Applied Appl.|Archives Arch.|Artificial Artif.|Astronomical Astron.|Astrophysical Astrophys.|Atmospheric Atmos.|Atomic At.|Biochemical Biochem.|Biochemistry Biochem.|Bioinformatics Bioinform.|Biological Biol.|Biology Biol.|Biomedical Biomed.|Biophysical Biophys.|Biophysics Biophys.|Biotechnology Biotechnol.|British Br.|Bulletin Bull.|Canadian Can.|Catalysis Catal.|Chemical Chem.|Chemie Chem.|Chemistry Chem.|Clinical Clin.|Colloid Colloid|Communications Commun.|Computation Comput.|Computational Comput.|Computer Comput.|Computers Comput.|Computing Comput.|Condensed Condens.|Conference Conf.|Crystal Cryst.|Crystallographica Crystallogr.|Crystallography Crystallogr.|Current Curr.|Data Data|Design Des.|Discovery Discov.|Discussions Discuss.|Ecology Ecol.|Edition Ed.|Electrochemical Electrochem.|Electrochimica Electrochim.|Electronic Electron.|Electronics Electron.|Energy Energy|Engineering Eng.|Environment Environ.|Environmental Environ.|European Eur.|Experimental Exp.|Frontiers Front.|Functional Funct.|General Gen.|Genetics Genet.|Geophysical Geophys.|Global Glob.|Industrial Ind.|Information Inf.|Inorganic Inorg.|Intelligence Intell.|Interfaces Interfaces|International Int.|Journal J.|Laboratory Lab.|Language Lang.|Learning Learn.|Letters Lett.|Machine Mach.|Macromolecular Macromol.|Magazine Mag.|Material Mater.|Materials Mater.|Mathematical Math.|Mathematics Math.|Mechanical Mech.|Mechanics Mech.|Medical Med.|Medicinal Med.|Medicine Med.|Metallurgical Metall.|Methods Methods|Microbiology Microbiol.|Modelling Model.|Modeling Model.|Modern Mod.|Molecular Mol.|National Natl.|Natural Nat.|Nature Nat.|Neural Neural|Neuroscience Neurosci.|Nuclear Nucl.|Nucleic Nucleic|Optical Opt.|Optics Opt.|Organic Org.|Pharmaceutical Pharm.|Pharmacology Pharmacol.|Philosophical Philos.|Physical Phys.|Physics Phys.|Physiology Physiol.|Polymer Polym.|Proceedings Proc.|Processing Process.|Progress Prog.|Psychology Psychol.|Quantum Quantum|Quarterly Q.|Rare Rare|Reports Rep.|Research Res.|Review Rev.|Reviews Rev.|Royal R.|Science Sci.|Sciences Sci.|Scientific Sci.|Separation Sep.|Series Ser.|Society Soc.|Solid Solid|Special Spec.|State State|Statistical Stat.|Statistics Stat.|Structural Struct.|Structure Struct.|Studies Stud.|Surface Surf.|Sustainable Sustain.|Symposium Symp.|Systems Syst.|Technical Tech.|Technology Technol.|Theoretical Theor.|Theory Theory|Thermal Therm.|Today Today|Topics Top.|Transactions Trans.|Trends Trends|University Univ.|World World`
    .split("|")
    .map((pair) => pair.split(" ") as [string, string]),
);
const DROPPED = new Set(["a", "an", "and", "at", "by", "der", "die", "das", "for", "from", "in", "of", "on", "the", "to", "und", "&"]);

const plain = (value: unknown): string => {
  const text = Array.isArray(value) ? value[0] : value;
  return typeof text === "string" ? text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim() : "";
};

/** A journal's name shortened word by word as ISO 4 does (`Journal of Chemical Physics` is `J. Chem. Phys.`); a name of one word stays whole. */
export function shortJournal(name: string): string {
  const words = name.replace(/[:,]/g, " ").split(/\s+/).filter((word) => word && !DROPPED.has(word.toLowerCase()));
  if (words.length < 2) return words[0] ?? name;
  return words.map((word) => ABBREVIATIONS[word] ?? word).join(" ");
}

function journalOf(csl: CslRecord): string {
  const full = plain(csl["container-title"]);
  const short = plain(csl["container-title-short"]);
  return short && short !== full ? short : full ? shortJournal(full) : "";
}

function authorsOf(csl: CslRecord): string {
  const people = csl.author?.length ? csl.author : (csl.editor ?? []);
  const names = people.map((p) => plain(p.family ?? p.literal ?? p.name)).filter(Boolean);
  if (names.length > 2) return `${names[0]} et al.`;
  return names.join(" & ");
}

/**
 * One paper as a slide's short reference: `Evans et al., Sci. Adv. 8, eade1473 (2022)`; a preprint `Leo et al., arXiv:2312.07852 (2023)`; a book or report its title and publisher. A part the record does not hold is left out, never guessed.
 */
export function referenceText(csl: CslRecord, doi: string): string {
  const arxiv = /^10\.48550\/arxiv\.(.+)$/i.exec(doi)?.[1];
  const journal = arxiv ? "" : journalOf(csl);
  const year = csl.issued?.["date-parts"]?.[0]?.[0];
  const pages = csl.page ?? csl["article-number"] ?? "";
  const first = plain(String(pages)).split(/[-–]/)[0]!;
  const place = arxiv ? `arXiv:${arxiv}` : journal ? [[journal, csl.volume].filter(Boolean).join(" "), first].filter(Boolean).join(", ") : [plain(csl.title), plain(csl.publisher)].filter(Boolean).join(", ");
  const words = [authorsOf(csl), place].filter(Boolean).join(", ");
  return `${words || doi}${year ? ` (${year})` : ""}`;
}

/** The reference as slide markup: its text linked to the DOI's address. */
export function referenceMarkup(csl: CslRecord, doi: string): string {
  return `[${referenceText(csl, doi).replace(/[[\]]/g, "").replace(/\$/g, "\\$")}](${doiAddress(doi)})`;
}
