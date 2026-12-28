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

/** What an export route answers with `?link=1` (spec/slides/export-speed.md). */
export interface ExportLink { url: string; file: string; bytes: number; slides: number; warnings?: number; stale?: string[]; approximations?: number }

/** What the Download menu reports once the browser has the file. */
export interface ExportDone { file: string; bytes: number; warnings: number; stale: string[]; approximations: number }

/**
 * Build an export on the server and hand its short-lived link to the
 * browser's own download manager: the POST waits for the build, so the
 * caller keeps its busy state and errors; the bytes then go straight from
 * the server to disk with the browser's progress, never through this page.
 *
 * @param path - the export route under the deck, e.g. `<deck>/export-pdf`.
 * @param carried - what else the file carries, as the route's query names it.
 * @returns the file's name, size and the counts the toast names.
 */
async function downloadFile(path: string, carried: Record<string, string> = {}): Promise<ExportDone> {
  const link = await call<ExportLink>(`${path}?${new URLSearchParams({ ...carried, link: "1" })}`, { method: "POST" });
  const a = document.createElement("a");
  a.href = at(link.url);
  a.download = link.file;
  a.click();
  return { file: link.file, bytes: link.bytes, warnings: link.warnings ?? 0, stale: link.stale ?? [], approximations: link.approximations ?? 0 };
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
  exportPdf: (deck: string) => downloadFile(`${deck}/export-pdf`),
  exportPdfNotes: (deck: string) => downloadFile(`${deck}/export-pdf-notes`),
  exportPptx: (deck: string) => downloadFile(`${deck}/export-pptx`),
  exportFolio: (deck: string) => downloadFile(`${deck}/export-folio`),
  exportFolioComments: (deck: string) => downloadFile(`${deck}/export-folio`, { comments: "1" }),
  exportFolioPdf: (deck: string) => downloadFile(`${deck}/export-folio`, { pdf: "1" }),
  packs: () => call<{ packs: Pack[] }>("api/packs"),
  deckPack: (deck: string) => call<{ pack: Pack }>(`${deck}/pack`),
  archiveMany: (deck: string, ids: string[]) => call<{ archived: string[] }>(`${deck}/slides/archive`, { method: "POST", json: { ids } }),
  history: (deck: string, direction: "undo" | "redo") => call<{ ops: string[]; files: string[] }>(`${deck}/${direction}`, { method: "POST" }),
};
