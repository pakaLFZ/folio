/**
 * Images pasted or dropped onto a slide in the editor (spec/slides/images.md):
 * the browser posts the bytes, the server saves them under the deck's `fig/`
 * with a trace file of kind `pasted` beside them, and answers the path the
 * figure slot takes.
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { basename, join } from "node:path";
import { figureTraceName, imageKindOf, MAX_ATTACHMENT_BYTES, pastedFigurePath, type ImageKind, type PastedFigureRecord } from "@folio/core";
import type { FolioApp } from "./app.js";
import type { DeckStore } from "./deckstore.js";
import { atomicWrite, formatJson } from "./fsutil.js";
import { sendJson, sendProblem, type Router } from "./httpkit.js";
import { deckOr404, workerOf } from "./routes-deck.js";

/** A refusal with the HTTP status it is sent with. */
class Refused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Read a request body, refusing one past 25 MB. */
async function readBytes(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    bytes += chunk.length;
    if (bytes > MAX_ATTACHMENT_BYTES) throw new Refused(413, "an image may be at most 25 MB");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** A deck-relative path under fig/ that no file holds yet. */
function freePath(store: DeckStore, kind: ImageKind): string {
  for (;;) {
    const path = pastedFigurePath(new Date(), randomBytes(2).toString("hex"), kind);
    if (!existsSync(join(store.dir, path))) return path;
  }
}

/**
 * Save a pasted image and its trace file in the deck.
 *
 * @param name - the file name the browser gave (`image.png` for a screenshot).
 * @param by - who pasted it.
 * @param origin - what the program it was copied from said of it.
 * @returns the path the figure slot takes, relative to the deck, and the record.
 */
export function savePastedImage(store: DeckStore, bytes: Uint8Array, name: string, by: string, origin?: Record<string, unknown>): { path: string; record: PastedFigureRecord } {
  const kind = imageKindOf(bytes);
  if (!kind) throw new Refused(415, "only PNG, JPEG, GIF, WebP and SVG images can be put on a slide");
  if (bytes.length > MAX_ATTACHMENT_BYTES) throw new Refused(413, "an image may be at most 25 MB");
  const path = freePath(store, kind);
  const record: PastedFigureRecord = {
    trace: 1, kind: "pasted", file: basename(path), name, type: kind.type, by, at: new Date().toISOString(), ...(origin ? { origin } : {}),
    output: { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length },
  };
  atomicWrite(join(store.dir, path), bytes);
  atomicWrite(join(store.dir, figureTraceName(path)), formatJson(record));
  return { path, record };
}

/** An image sent as JSON because it comes with its origin: `{"image": <base64>, "origin": {...}}`. */
function withOrigin(body: Buffer): { bytes: Buffer; origin?: Record<string, unknown> } {
  try {
    const { image, origin } = JSON.parse(body.toString("utf8")) as { image: string; origin?: Record<string, unknown> };
    return { bytes: Buffer.from(image, "base64"), origin: origin && typeof origin === "object" ? origin : undefined };
  } catch {
    throw new Refused(400, 'a JSON image is {"image": "<base64>", "origin": {...}}');
  }
}

/** `POST /<deck8>/figures`: the raw image as the body, its name in `X-File-Name`; or JSON, for an image with an origin. */
export function figurePasteRoutes(router: Router, app: FolioApp): void {
  router.on("POST", "/:deck/figures", async (req, res, p) => {
    const store = deckOr404(app, res, p.deck!);
    if (!store) return;
    const name = decodeURIComponent(String(req.headers["x-file-name"] ?? ""));
    try {
      const body = await readBytes(req);
      const { bytes, origin } = req.headers["content-type"]?.startsWith("application/json") ? withOrigin(body) : { bytes: body, origin: undefined };
      const saved = savePastedImage(store, bytes, name, workerOf(req), origin);
      sendJson(res, 201, { path: saved.path, type: saved.record.type, bytes: saved.record.output.bytes });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      req.resume();
      sendProblem(res, error.status, "Image refused", error.message);
    }
  });
}
