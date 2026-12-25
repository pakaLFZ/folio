/** Requests to a folio server on another machine, reached at an address here, for keeping and sending back a deck's copy. */
import type { SlideRecord } from "../deckstore.js";

const TIMEOUT_MS = 30_000;

/** The host did not answer: nothing can be said about whether a write arrived. */
export class HostGone extends Error {}

/** The host answered with a refusal. */
export class HostRefused extends Error {
  constructor(readonly status: number, detail: string) {
    super(detail);
  }
}

export interface HostManifest {
  title: string;
  slides: { id: string; rev: string }[];
}

export class Host {
  /** @param base - the server's address with a trailing slash, its path prefix included. */
  constructor(readonly base: string) {}

  /** Send a request; throws `HostGone` without an answer and `HostRefused` for a status of 400 and up. */
  async send(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(new URL(path, this.base), { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      throw new HostGone((error as Error).message);
    }
    if (res.ok) return res;
    const body = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
    throw new HostRefused(res.status, body.detail ?? body.title ?? String(res.status));
  }

  /** Read or write JSON. */
  async json<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const res = await this.send(path, { method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    try {
      return (await res.json()) as T;
    } catch (error) {
      throw new HostGone((error as Error).message);
    }
  }

  manifest = (token: string): Promise<HostManifest> => this.json("GET", `${token}/manifest`);
  slide = (token: string, id: string): Promise<SlideRecord> => this.json("GET", `${token}/slides/${id}`);
}
