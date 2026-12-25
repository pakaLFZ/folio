/**
 * What the user said and the server does not have yet (spec/live/outbox.md):
 * new comments, replies and resolves, and the deck's own new pages, moves and
 * their edits (`editor/pageSends.ts`), are shown at once, kept on this disk (a
 * file per device in the desktop app, the browser's storage elsewhere), and sent in order as soon as the server can be reached, after a
 * restart too. A send that got no answer may have arrived: before it is sent
 * again the server is asked whether it has it, so nothing is said twice.
 */
import type { Box, FolioComment, Mark } from "@folio/core";
import { ApiError, call } from "../api";
import { at, boot } from "../boot";
import { isPageItem, pageArrived, postPage, renamed, without, type PageItem } from "../editor/pageSends";
import { onStatus } from "../stream/client";
import type { Upload } from "./useComments";

const USER = "user";
const RETRY_MS = 2000;

interface Queued {
  key: string;
  deck: string;
  at: string;
  /** Whether a send went out without an answer. */
  tried?: boolean;
  /** Why the server refused it; it waits for the user then. */
  refused?: string;
}

export interface QueuedComment extends Queued {
  kind: "create";
  slide: string;
  region: Box | null;
  point?: [number, number];
  marks: Mark[];
  text: string;
  uploads: Upload[];
  draft?: string;
  /** Comments already on the slide with this text: not this one. */
  known: string[];
}

export interface QueuedReply extends Queued {
  kind: "reply";
  cid: string;
  text: string;
  uploads: Upload[];
  /** The thread's length when it was written: only messages after it can be this one. */
  from: number;
}

export interface QueuedStatus extends Queued {
  kind: "status";
  cid: string;
  status: "open" | "resolved";
}

type Said = QueuedComment | QueuedReply | QueuedStatus;
export type Outgoing = Said | PageItem;
/** An outgoing item as its writer gives it. */
export type Draft<T extends Outgoing = Outgoing> = T extends Outgoing ? Omit<T, "key" | "at"> : never;

/** Whether a comment is the one queued. */
export const isQueued = (c: Pick<FolioComment, "id" | "slide" | "thread">, q: QueuedComment): boolean => c.slide === q.slide && !q.known.includes(c.id) && c.thread[0]?.author === USER && c.thread[0].text === q.text;

/** The replies a thread does not hold yet: each of the user's messages after one was written accounts for one with its text. */
export function unheld(replies: QueuedReply[], thread: Pick<FolioComment["thread"][number], "author" | "text">[]): QueuedReply[] {
  const taken = new Set<number>();
  return replies.filter((q) => {
    const at = thread.findIndex((m, i) => i >= q.from && !taken.has(i) && m.author === USER && m.text === q.text);
    if (at >= 0) taken.add(at);
    return at < 0;
  });
}

/** Whether an error says nothing about the request: no connection, or a gateway with nothing behind it. */
const isAway = (error: unknown): boolean => !(error instanceof ApiError) || [502, 503, 504].includes(error.status);

/** The comment that already holds an item whose send got no answer, or null when the server does not have it. */
async function arrived(q: Said): Promise<FolioComment | null> {
  if (q.kind === "status") return null;
  if (q.kind === "create") return (await call<{ comments: FolioComment[] }>(`${q.deck}/comments?archived=1`)).comments.find((c) => isQueued(c, q)) ?? null;
  const comment = await call<FolioComment>(`${q.deck}/comments/${q.cid}`);
  return unheld([q], comment.thread).length ? null : comment;
}

/** Send an item; the server answers with the comment as it now stands. */
async function post(q: Said): Promise<FolioComment> {
  const uploads = q.kind === "status" ? [] : q.uploads.map((u) => u.id);
  if (q.kind === "create") return call(`${q.deck}/comments`, { method: "POST", json: { slide: q.slide, region: q.region, ...(q.point ? { point: q.point } : {}), marks: q.marks, text: q.text, uploads, ...(q.draft ? { draft: q.draft } : {}) } });
  if (q.kind === "reply") return call(`${q.deck}/comments/${q.cid}/reply`, { method: "POST", json: { text: q.text, uploads } });
  return call(`${q.deck}/comments/${q.cid}/status`, { method: "POST", json: { status: q.status } });
}

/** The part of `Storage` the outbox uses; injected so tests need no browser. */
export type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class Outbox {
  private items: Outgoing[];
  private readonly subs = new Set<() => void>();
  private readonly answers = new Set<(comment: FolioComment) => void>();
  private readonly dones = new Set<(q: Outgoing, answer: unknown) => void>();
  private readonly refusals = new Set<(q: Outgoing, why: string) => void>();
  /** The server's names of the pages made from here. */
  private readonly names = new Map<string, string>();
  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /**
   * @param key - where the items are kept.
   * @param shelf - the storage, or null where there is none: items then last as long as the page.
   * @param open - false while nothing may be sent (a saved copy of a device's decks is shown).
   */
  constructor(private readonly key: string, private readonly shelf: Shelf | null, private readonly open = true) {
    this.items = this.read();
  }

  get = (): Outgoing[] => this.items;

  subscribe = (fn: () => void): (() => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };

  /**
   * Hear each comment as the server answers a send with it, before anyone is told that the item has left the outbox: what
   * was said then never depends on the live message about it, which can be lost.
   *
   * @returns a function that stops listening.
   */
  onAnswer = (fn: (comment: FolioComment) => void): (() => void) => {
    this.answers.add(fn);
    return () => void this.answers.delete(fn);
  };

  /** Hear what the server answered to each item, at the same moment. */
  onDone = (fn: (q: Outgoing, answer: unknown) => void): (() => void) => (this.dones.add(fn), () => void this.dones.delete(fn));

  /** Hear of each page item the server refused, which is given up: a page not made cannot wait for the user as a sentence can. */
  onRefused = (fn: (q: Outgoing, why: string) => void): (() => void) => (this.refusals.add(fn), () => void this.refusals.delete(fn));

  /** What a slide is called on the server, for one added here. */
  nameOf = (id: string): string => this.names.get(id) ?? id;

  /** Keep an item and send it as soon as it can be. */
  add(item: Draft): void {
    this.change((all) => [...all, { ...renamed(item, this.names), key: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString() } as Outgoing]);
    void this.flush();
  }

  /** Send a refused item again. */
  again(key: string): void {
    this.change((all) => all.map((q) => (q.key === key ? { ...q, refused: undefined } : q)));
    void this.flush();
  }

  /** Give an item up. */
  drop(key: string): void {
    this.change((all) => {
      const gone = all.find((q) => q.key === key);
      return gone ? without(all, gone) : all;
    });
  }

  /** Send what waits, oldest first; without a connection it waits and tries again. */
  async flush(): Promise<void> {
    if (this.running || !this.open) return;
    this.running = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      for (let next = this.next(); next; next = this.next()) await this.send(next);
    } catch {
      this.timer = setTimeout(() => void this.flush(), RETRY_MS);
    } finally {
      this.running = false;
    }
  }

  private next = (): Outgoing | undefined => this.items.find((q) => !q.refused);

  /** Send one item; throws when the server cannot be reached. */
  private async send(q: Outgoing): Promise<void> {
    try {
      let answer: unknown = !q.tried ? null : isPageItem(q) ? await pageArrived(q) : await arrived(q);
      if (!answer) {
        this.change((all) => all.map((x) => (x.key === q.key ? { ...x, tried: true } : x)));
        answer = await (isPageItem(q) ? postPage(q) : post(q));
      }
      this.finish(q, answer);
    } catch (error) {
      if (isAway(error)) throw error;
      const why = (error as Error).message;
      if (!isPageItem(q)) return this.change((all) => all.map((x) => (x.key === q.key ? { ...x, tried: false, refused: why } : x)));
      this.drop(q.key);
      this.refusals.forEach((fn) => fn(q, why));
    }
  }

  /** An item is on the server: it goes, those after it take the names it brought, and the listeners hear its answer. */
  private finish(q: Outgoing, answer: unknown): void {
    const made = q.kind === "pages" ? new Map(q.temps.map((temp, i) => [temp, (answer as { ids: string[] }).ids[i]!])) : new Map<string, string>();
    made.forEach((id, temp) => this.names.set(temp, id));
    this.change((all) => all.filter((x) => x.key !== q.key).map((x) => renamed(x, made)), () => {
      this.dones.forEach((fn) => fn(q, answer));
      const comment = answer as FolioComment | null;
      if (!isPageItem(q) && Array.isArray(comment?.thread)) this.answers.forEach((fn) => fn(comment));
    });
  }

  /** @param first - runs once the items are as they will be, before the subscribers hear. */
  private change(update: (all: Outgoing[]) => Outgoing[], first?: () => void): void {
    this.items = update(this.items);
    try {
      if (this.items.length) this.shelf?.setItem(this.key, JSON.stringify(this.items));
      else this.shelf?.removeItem(this.key);
    } catch {
      /* kept for as long as the page lives */
    }
    first?.();
    this.subs.forEach((fn) => fn());
  }

  private read(): Outgoing[] {
    try {
      const kept = JSON.parse(this.shelf?.getItem(this.key) ?? "[]") as Outgoing[];
      return Array.isArray(kept) ? kept : [];
    } catch {
      return [];
    }
  }
}

/** The desktop app's file: read with the page, written through the app's own server, which answers with or without a connection. */
function fileShelf(items: unknown[]): Shelf {
  const write = (body: string) => void fetch(at("_front/outbox"), { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive: body.length < 60_000 }).catch(() => {});
  return { getItem: () => JSON.stringify(items), setItem: (_key, value) => write(value), removeItem: () => write("[]") };
}

/** Where this page keeps what waits: the app's file, else this browser's storage, or null where reaching it throws. */
function shelf(): Shelf | null {
  if (boot.outbox) return fileShelf(boot.outbox);
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The outbox of the server this page is on; in the desktop app one per device, its saved copies' included, which only the device itself takes. */
export const outbox = new Outbox(`folio-outbox:${boot.source?.id.replace(/~offline$/, "") ?? boot.root}`, shelf(), boot.source?.kind !== "offline");

/** Send what an earlier run left, and again whenever the stream connects. */
export function startOutbox(): void {
  void outbox.flush();
  onStatus((connected) => connected && void outbox.flush());
}
