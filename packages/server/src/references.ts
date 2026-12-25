/**
 * Looking a paper up by its DOI (spec/slides/references.md): doi.org's content negotiation answers a CSL-JSON record for any registered DOI, whichever agency registered it (https://citation.doi.org). A server behind a web proxy reaches it through `https_proxy`.
 */
import { doiAddress, doiIn, referenceMarkup, referenceText, type CslRecord } from "@folio/core";
import { fetch, ProxyAgent } from "undici";
import { sendJson, sendProblem, type Router } from "./httpkit.js";

const CSL_JSON = "application/vnd.citationstyles.csl+json";
const LOOKUP_MS = 15_000;
const BUSY_TRIES = 4;
const BUSY_WAIT_MS = 1_200;

/** One paper's reference: its text, and the markup a slide takes (the text linked to the DOI). */
export interface Reference {
  doi: string;
  text: string;
  markup: string;
}

export type FetchRecord = (doi: string) => Promise<CslRecord>;

const PROXY = process.env.https_proxy || process.env.HTTPS_PROXY;
let proxy: ProxyAgent | undefined;

/** Ask doi.org for a paper's record. The registry takes a few requests a second, so one told to wait is sent again, BUSY_TRIES times in all. */
export const fetchRecord: FetchRecord = async (doi) => {
  if (PROXY) proxy ??= new ProxyAgent(PROXY);
  for (let tried = 1; ; tried += 1) {
    const res = await fetch(doiAddress(doi), { headers: { accept: CSL_JSON }, ...(proxy ? { dispatcher: proxy } : {}), signal: AbortSignal.timeout(LOOKUP_MS) }).catch((error: Error) => {
      throw new Error(`doi.org did not answer (${error.name === "TimeoutError" ? `no reply in ${LOOKUP_MS / 1000} s` : ((error.cause as Error | undefined)?.message ?? error.message)})`);
    });
    if (res.status === 429 && tried < BUSY_TRIES) {
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAIT_MS * tried));
      continue;
    }
    if (res.status === 429) throw new Error(`the DOI registry is busy; ask for ${doi} again in a minute`);
    if (res.status === 404) throw new Error(`no paper is registered under the DOI ${doi}`);
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error(`doi.org gave no record for ${doi} (status ${res.status})`);
    return (await res.json()) as CslRecord;
  }
};

const known = new Map<string, Promise<Reference>>();

/**
 * The reference of the paper a text names; each paper is looked up once per server, and a failed lookup is tried again when asked again.
 *
 * @param paper - a DOI, a doi.org address, or an arXiv id or address.
 */
export function referenceOf(paper: string, record: FetchRecord = fetchRecord): Promise<Reference> {
  const doi = doiIn(paper);
  if (!doi) return Promise.reject(new Error(`"${paper}" is no DOI: write 10.xxxx/..., https://doi.org/10.xxxx/... or arXiv:2401.12345`));
  const earlier = known.get(doi);
  if (earlier) return earlier;
  const asked = record(doi).then((csl) => ({ doi, text: referenceText(csl, doi), markup: referenceMarkup(csl, doi) }));
  known.set(doi, asked);
  asked.catch(() => known.delete(doi));
  return asked;
}

/** `GET /api/reference?paper=<DOI>`: one paper's reference, for the editor's paste. */
export function referenceRoutes(router: Router): void {
  router.on("GET", "/api/reference", async (_req, res, _p, url) => {
    try {
      sendJson(res, 200, await referenceOf(url.searchParams.get("paper") ?? ""));
    } catch (error) {
      sendProblem(res, 404, "No reference", (error as Error).message);
    }
  });
}
