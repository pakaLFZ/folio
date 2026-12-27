/**
 * The front of the desktop app: one address on this computer that always
 * serves this folio's own pages and passes only the data to the device shown,
 * so the window looks the same whatever version the device runs, and stays
 * alive when the link to it drops (spec/live/front.md).
 */
import { readFileSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join } from "node:path";
import { isToken, type PatchOp, type SlideSpec } from "@folio/core";
import { atomicWrite, formatJson, readJson } from "../fsutil.js";
import { originAllowed, readBody, sendFile, sendJson, sendProblem } from "../httpkit.js";
import { copyTokens, hasCopy, unsentEdits } from "../offline/copies.js";
import { editRoot } from "../offline/light.js";
import { noteSaved } from "../offline/pull.js";
import { ifMatch } from "../routes-deck.js";
import { pageHtml } from "../server.js";
import { WEB_DIST } from "../webbuild.js";
import { awayDecks, saveToCopy, takenOffline } from "./away.js";
import { Keeper, lastListed, type ListedDeck } from "./keeper.js";
import { Link, type FrontDevice, type LinkTimes } from "./link.js";
import { Proxy } from "./proxy.js";

const SLIDE = /^([^/]+)\/slides\/([^/]+)$/;
const PAGE = /^(inbox|settings|[^/]+\/|[^/]+\/present)?$/;

/** How long a page's question waits for a device that is still connecting, so a start does not read as a lost link. */
const PATIENCE_MS = 8000;

/** What the user said to a device that it does not have yet (packages/web/src/comments/outbox.ts). */
const outboxFile = (root: string): string => join(root, "outbox.json");

function readOutbox(root: string): unknown[] {
  try {
    const items = readJson<unknown>(outboxFile(root), []);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export class Front {
  private readonly proxy = new Proxy();
  private readonly keeper: Keeper;
  readonly link: Link;
  readonly server: Server;

  /**
   * @param times - the link's timing, for tests.
   * @param tickMs - how often the copies on screen are refreshed, for tests.
   */
  constructor(times?: LinkTimes, tickMs?: number) {
    this.keeper = new Keeper(tickMs);
    this.link = new Link((phase) => this.turned(phase === "connected"), times);
    this.server = createServer((req, res) => void this.handle(req, res).catch((error: Error) => (res.headersSent ? res.destroy() : sendProblem(res, 500, "Front error", error.message))));
  }

  /** Show a device, or take its new state from the app. */
  show(device: FrontDevice): void {
    if (this.link.device && this.link.device.id !== device.id) {
      this.keeper.stop();
      this.proxy.cutAll();
    }
    this.link.set(device);
  }

  close(): void {
    this.link.stop();
    this.keeper.stop();
    this.proxy.close();
    this.server.close();
    this.server.closeAllConnections();
  }

  private turned(connected: boolean): void {
    if (!connected) return (this.keeper.stop(), this.proxy.cutAll());
    const { device, base } = this.link;
    if (device?.kind === "ssh" && device.copies && base) this.keeper.start(base, device.copies);
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? "")) return sendProblem(res, 403, "Host refused", "The front answers on this computer's own address only.");
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD" && !originAllowed(req)) return sendProblem(res, 403, "Origin refused", `Origin ${req.headers.origin} may not write.`);
    const path = url.pathname.slice(1);
    if (path === "_front/outbox" && method === "PUT") return this.keepOutbox(req, res);
    if (path === "_front/state") return sendJson(res, 200, this.state(url.searchParams.get("deck")));
    if (path.startsWith("assets/") && sendFile(res, join(WEB_DIST, "assets"), path.slice(7), true)) return;
    if (method === "GET" && PAGE.test(path)) return this.page(res, path, url);
    const token = path.split("/")[0]!;
    // A bootstrap is also fetched for a link only pointed at: the deck counts as opened with its next request.
    if (isToken(token) && !path.endsWith("/boot")) this.keeper.saw(token);
    return this.data(req, res, path, url);
  }

  /** What the app's own controls show: the device, its link, and the deck's copy. */
  private state(deck: string | null): Record<string, unknown> {
    const device = this.link.device;
    const root = device?.copies;
    const copy = !!(root && deck && hasCopy(root, deck));
    return {
      device: device && { id: device.id, name: device.name, kind: device.kind }, phase: this.link.phase, error: device?.error ?? "",
      copies: !!root && copyTokens(root).length > 0, copy, unsent: copy ? unsentEdits(root!, deck!) : 0, waiting: root ? this.keeper.waiting(root) + readOutbox(root).length : 0, reports: this.keeper.reports.slice(-5),
    };
  }

  /** Keep the page's outbox as a file on this disk, one per device; an empty one takes the file away. */
  private async keepOutbox(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const items = await readBody<unknown>(req);
    const root = this.link.device?.copies;
    if (!root || !Array.isArray(items)) return sendProblem(res, 409, "No outbox", "The device shown keeps none.");
    if (items.length) atomicWrite(outboxFile(root), formatJson(items));
    else rmSync(outboxFile(root), { force: true });
    sendJson(res, 200, { kept: items.length });
  }

  /** A page: this folio's own, with the bootstrap read from the device; one that says so when the device is away. */
  private async page(res: ServerResponse, path: string, url: URL): Promise<void> {
    const boot = path === "" ? { view: "landing" } : path === "settings" ? { view: "settings" } : ((await this.boot(path, url)) ?? { view: "waiting" });
    const device = this.link.device;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(pageHtml("", { ...boot, ...(device?.copies ? { outbox: readOutbox(device.copies) } : {}), source: device && { id: device.id, name: device.name, kind: device.kind } }));
  }

  private async boot(path: string, url: URL): Promise<Record<string, unknown> | null> {
    if (this.link.phase !== "connected") return null;
    const present = path.endsWith("/present");
    const slide = url.searchParams.get("slide");
    const at = path === "inbox" ? "inbox/boot" : `${path.split("/")[0]}/boot${slide ? `?${new URLSearchParams({ slide })}` : ""}`;
    try {
      const res = await fetch(`${this.link.base}${at}`, { signal: AbortSignal.timeout(20_000) });
      const boot = (await res.json()) as Record<string, unknown>;
      if (!res.ok) return { view: "waiting", missing: String(boot.detail ?? "This page does not exist.") };
      return present ? { ...boot, view: "present" } : boot;
    } catch {
      return null;
    }
  }

  /** Everything but pages: to the device, or what can be answered without it. */
  private async data(req: IncomingMessage, res: ServerResponse, path: string, url: URL): Promise<void> {
    if (req.method === "GET" && path === "events") {
      // The page's stream waits here for as long as the device is away: it opens at the moment the device answers, and the page reads again then.
      if (!(await this.link.answers(new Promise((left) => res.once("close", left))))) return;
    } else if (req.method === "GET") await this.link.settled(PATIENCE_MS);
    const { device, base, phase } = this.link;
    const slide = req.method === "PATCH" ? SLIDE.exec(path) : null;
    if (slide && device?.kind === "ssh") return this.saveSlide(req, res, slide[1]!, slide[2]!);
    if (phase !== "connected" || !base) return (req.resume(), this.away(res));
    if (device?.kind === "offline") {
      if (!takenOffline(req.method ?? "GET", path)) return (req.resume(), sendProblem(res, 409, "Not while offline", `This needs ${device.name.replace(/ \(offline\)$/, "")}: only slides can be changed in a saved copy.`));
      if (path === "api/decks" && req.method === "GET") return this.awayList(res, `${base}${path}${url.search}`, device.copies!);
      if (path === "api/folders" && req.method === "GET") return sendJson(res, 200, { folders: lastListed(device.copies!).folders });
    }
    this.proxy.pass(base, `${path}${url.search}`, req, res, () => this.away(res));
  }

  private away(res: ServerResponse): void {
    sendProblem(res, 503, "Not connected", `${this.link.device?.name ?? "The device"} is not connected.`);
  }

  private async awayList(res: ServerResponse, address: string, root: string): Promise<void> {
    const list = (await (await fetch(address)).json()) as { decks: ListedDeck[] };
    sendJson(res, 200, { ...list, decks: awayDecks(root, list.decks) });
  }

  /** Save a slide on the host and note it in the deck's copy; without an answer, save it in the copy, to be sent when the link is back. */
  private async saveSlide(req: IncomingMessage, res: ServerResponse, token: string, id: string): Promise<void> {
    const ops = await readBody<PatchOp[]>(req);
    const from = ifMatch(req);
    const root = this.link.device?.copies;
    if (this.link.phase === "connected") {
      const answer = await this.forward(req, `${token}/slides/${id}`, ops);
      if (answer) {
        const kept = root && editRoot(root, token);
        if (answer.status === 200 && kept) noteSaved(kept, token, id, from, answer.body as { rev: string; spec: SlideSpec });
        return sendJson(res, answer.status, answer.body);
      }
    }
    const place = root && editRoot(root, token);
    const saved = place ? await saveToCopy(place, token, id, ops, from) : null;
    if (saved) sendJson(res, 200, saved, { "x-folio-saved": "copy" });
    else this.away(res);
  }

  /** Send a slide save; null when the host gave no answer before the link was found lost. */
  private async forward(req: IncomingMessage, path: string, body: unknown): Promise<{ status: number; body: unknown } | null> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    for (const name of ["if-match", "x-folio-worker"]) if (typeof req.headers[name] === "string") headers[name] = req.headers[name] as string;
    try {
      const res = await fetch(`${this.link.base}${path}`, { method: "PATCH", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(12_000) });
      return { status: res.status, body: await res.json() };
    } catch {
      return null;
    }
  }
}

/** The version of this folio, from the release's package.json, for the app's log. */
export function frontVersion(): string {
  try {
    return (JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string }).version;
  } catch {
    return "";
  }
}
