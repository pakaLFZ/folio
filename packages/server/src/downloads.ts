/**
 * Finished exports handed to the browser's own download manager: an export
 * route asked with `?link=1` keeps its file in a temporary folder and answers
 * a short-lived link, and `GET /<deck>/downloads/<id>` streams it from disk
 * with its length and name (spec/slides/export-speed.md). Nothing goes into
 * the workspace.
 */
import { randomBytes } from "node:crypto";
import { createReadStream, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream";
import type { FolioApp } from "./app.js";
import type { DeckStore } from "./deckstore.js";
import { sendJson, sendProblem, type Router } from "./httpkit.js";

/** How long an unfetched link stays. */
export const DOWNLOAD_TTL_MS = 10 * 60_000;

interface HeldFile {
  path: string;
  file: string;
  type: string;
  deck: string;
  expires: number;
}

/** The files waiting to be fetched, one temporary folder per store. */
export class DownloadStore {
  private readonly held = new Map<string, HeldFile>();
  private dir: string | null = null;

  /**
   * @param ttlMs - how long a link lives when it is never fetched whole.
   * @param now - the clock, replaceable in tests.
   */
  constructor(private readonly ttlMs = DOWNLOAD_TTL_MS, private readonly now: () => number = Date.now) {}

  /**
   * Keep an export's bytes until the browser fetches them.
   *
   * @param deck - the deck token the link is mounted under.
   * @param file - the name the browser saves it as.
   * @param type - its content type.
   * @returns the link's id.
   */
  put(deck: string, file: string, type: string, bytes: Uint8Array): string {
    this.sweep();
    this.dir ??= mkdtempSync(join(tmpdir(), "folio-downloads-"));
    const id = randomBytes(16).toString("hex");
    const path = join(this.dir, id);
    writeFileSync(path, bytes);
    this.held.set(id, { path, file, type, deck, expires: this.now() + this.ttlMs });
    return id;
  }

  /**
   * Stream a kept file as an attachment; it is forgotten once sent whole,
   * and kept until it expires when the transfer breaks off.
   *
   * @returns false when the id is unknown, expired or another deck's.
   */
  send(res: ServerResponse, deck: string, id: string): boolean {
    this.sweep();
    const held = this.held.get(id);
    if (!held || held.deck !== deck) return false;
    res.writeHead(200, {
      "content-type": held.type,
      "content-length": String(statSync(held.path).size),
      "content-disposition": `attachment; filename="${held.file.replace(/"/g, "")}"`,
      "cache-control": "no-store",
    });
    pipeline(createReadStream(held.path), res, (error) => {
      if (!error && this.held.get(id) === held) this.drop(id);
    });
    return true;
  }

  /** Forget expired links and remove their files. */
  sweep(): void {
    for (const [id, held] of this.held) if (held.expires <= this.now()) this.drop(id);
  }

  /** Remove every kept file and the folder. */
  close(): void {
    this.held.clear();
    if (this.dir) rmSync(this.dir, { recursive: true, force: true });
    this.dir = null;
  }

  /** How many links are waiting. */
  get size(): number {
    return this.held.size;
  }

  private drop(id: string): void {
    const held = this.held.get(id);
    this.held.delete(id);
    if (held) rmSync(held.path, { force: true });
  }
}

const stores = new WeakMap<FolioApp, DownloadStore>();

/** The app's download store, made on first use. */
export function downloadsOf(app: FolioApp): DownloadStore {
  let store = stores.get(app);
  if (!store) stores.set(app, (store = new DownloadStore()));
  return store;
}

/** A finished export, as every export route hands it over. */
export interface ExportReply {
  file: string;
  type: string;
  bytes: Uint8Array;
  /** The counts the toast reads: slides, warnings, stale figures, pictures. */
  summary: { slides: number; warnings?: number; stale?: string[]; approximations?: number; drafts?: number; notes?: number };
}

/**
 * Answer an export: with `?link=1`, keep the file and send JSON naming its
 * link, size and counts; otherwise send the bytes as an attachment with the
 * counts in `x-folio-*` headers, as the routes always have.
 *
 * @param url - the request URL, read for `link`.
 */
export function sendExport(app: FolioApp, store: DeckStore, res: ServerResponse, url: URL, reply: ExportReply): void {
  const { file, type, bytes, summary } = reply;
  if (url.searchParams.get("link") === "1") {
    const id = downloadsOf(app).put(store.token, file, type, bytes);
    sendJson(res, 200, { url: `${store.token}/downloads/${id}`, file, bytes: bytes.length, ...summary });
    return;
  }
  const counts = Object.fromEntries(Object.entries(summary).map(([k, v]) => [`x-folio-${k}`, Array.isArray(v) ? v.join(",") : String(v)]));
  res.writeHead(200, {
    "content-type": type,
    "content-disposition": `attachment; filename="${file.replace(/"/g, "")}"`,
    "cache-control": "no-store",
    "x-folio-file": file,
    ...counts,
  });
  res.end(bytes);
}

/** `GET /<deck>/downloads/<id>`: one kept export, streamed from disk. */
export function downloadRoutes(router: Router, app: FolioApp): void {
  router.on("GET", "/:deck/downloads/:id", (_req, res, p) => {
    if (!downloadsOf(app).send(res, p.deck!, p.id!)) sendProblem(res, 404, "No such download", "This download link has expired or was already used; export again.");
  });
}
