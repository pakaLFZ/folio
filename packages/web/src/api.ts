/**
 * Calls to the folio server. Each returns parsed JSON or throws an `ApiError`
 * carrying the RFC 9457 problem the server sent.
 */
import type { Pack, PatchOp } from "@folio/core";
import { at, type ManifestEntry, type SlideRecord } from "./boot";

export class ApiError extends Error {
  constructor(readonly status: number, readonly problem: Record<string, unknown>) {
    super(String(problem.detail ?? problem.title ?? status));
  }
}

/**
 * Send a request and parse the reply.
 *
 * @param path - path under the root.
 * @param init - fetch options; a JSON body is passed as `json`.
 * @returns the parsed body.
 */
export async function call<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(at(path), {
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const body = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new ApiError(res.status, typeof body === "object" ? body : { detail: body });
  return body as T;
}

export const api = {
  manifest: (deck: string) => call<{ token: string; title: string; slides: ManifestEntry[] }>(`${deck}/manifest`),
  slide: (deck: string, id: string) => call<SlideRecord>(`${deck}/slides/${id}`),
  patch: (deck: string, id: string, ops: PatchOp[], rev: string) =>
    call<{ id: string; rev: string; spec: SlideRecord["spec"] }>(`${deck}/slides/${id}`, { method: "PATCH", json: ops, headers: { "if-match": `"${rev}"` } }),
  newSlide: (deck: string, layout: string, after: string | null) => call<{ id: string; rev: string }>(`${deck}/slides`, { method: "POST", json: { layout, props: {}, after } }),
  duplicate: (deck: string, id: string) => call<{ id: string; rev: string }>(`${deck}/slides/${id}/duplicate`, { method: "POST", json: {} }),
  archive: (deck: string, id: string) => call<{ archived: string }>(`${deck}/slides/${id}/archive`, { method: "POST", json: {} }),
  reorder: (deck: string, id: string, index: number) => call<{ order: string[] }>(`${deck}/order`, { method: "POST", json: { id, index } }),
  move: (deck: string, ids: string[], before: string | null) => call<{ order: string[] }>(`${deck}/order`, { method: "POST", json: { ids, before } }),
  paste: (deck: string, slides: unknown[], after: string | null) => call<{ ids: string[] }>(`${deck}/slides/paste`, { method: "POST", json: { slides, after } }),
  exportPdf: (deck: string) => call<{ file: string; path: string; slides: number; warnings: number; stale: string[] }>(`${deck}/export-pdf`, { method: "POST", json: {} }),
  packs: () => call<{ packs: Pack[] }>("api/packs"),
  deckPack: (deck: string) => call<{ pack: Pack }>(`${deck}/pack`),
  overrides: (deck: string, id: string) => call<{ layout: string; layoutSlides: string[] }>(`${deck}/slides/${id}/overrides`),
  promote: (deck: string, id: string, body: { as?: string; intoLayout?: boolean; allSlides?: boolean }) =>
    call<{ layout: string; created: boolean; slidesChanged: number }>(`${deck}/slides/${id}/promote`, { method: "POST", json: body }),
  archiveMany: (deck: string, ids: string[]) => call<{ archived: string[] }>(`${deck}/slides/archive`, { method: "POST", json: { ids } }),
};
