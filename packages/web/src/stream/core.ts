/**
 * One EventSource for any number of decks. Used inside the SharedWorker, by the
 * leader tab when there is no SharedWorker, and per tab as the last fallback.
 * Subscriptions are reference-counted; a change reconnects with the cursor, so
 * nothing is missed across the reconnect. A stream silent for twice the
 * heartbeat its `hello` names, or one the browser has closed for good, is
 * reopened with the cursor too (spec/live/streams.md).
 */
import type { StreamMessage } from "@folio/core";
import { heartbeatOf, nextRetry, Watchdog } from "./watchdog";

export type Sink = (message: StreamMessage | { type: "status"; connected: boolean }) => void;

/** Opens an EventSource; replaced in tests. */
export type SourceFactory = (url: string) => EventSource;

/** `EventSource.CLOSED`, spelt out so the module loads where EventSource is absent. */
const CLOSED = 2;

export class StreamCore {
  private readonly counts = new Map<string, number>();
  private source: EventSource | null = null;
  private cursor = "";
  private key = "";
  private path = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryMs = 0;
  /** Reopens the stream when twice the server's heartbeat passes in silence. */
  private readonly watchdog = new Watchdog(() => this.reopen());

  /**
   * @param root - the server root, e.g. `/`.
   * @param sink - receives every message and connection status change.
   * @param open - opens an EventSource at a URL (default: the browser's).
   */
  constructor(private readonly root: string, private readonly sink: Sink, private readonly open: SourceFactory = (url) => new EventSource(url)) {}

  /**
   * Start from a cursor taken when a page read its slides, so events published
   * before the stream connects are replayed. A cursor already further along
   * for a deck is kept.
   *
   * @param cursor - an `epoch!token:seq` cursor, or undefined.
   */
  seed(cursor: string | undefined): void {
    if (cursor) this.cursor = this.cursor ? mergeCursor(this.cursor, cursor) : cursor;
  }

  /**
   * Add or remove interest in decks; `*` means every deck (the inbox).
   *
   * @param decks - deck tokens or `*`.
   * @param delta - +1 to subscribe, -1 to unsubscribe.
   */
  change(decks: string[], delta: 1 | -1): void {
    for (const d of decks) {
      const n = (this.counts.get(d) ?? 0) + delta;
      if (n > 0) this.counts.set(d, n);
      else this.counts.delete(d);
    }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.connect(), 30);
  }

  /** Open the stream for the decks wanted now, unless it already carries exactly those. */
  private connect(): void {
    const open = [...this.counts.keys()].filter((d) => d !== "*").sort();
    const decks = this.counts.has("*") ? ["*", ...open] : open;
    const key = decks.join(",");
    if (key === this.key && this.source) return;
    this.key = key;
    this.close();
    if (!decks.length) return;
    this.path = decks[0] !== "*" ? `events?decks=${key}` : open.length ? `inbox/events?watch=${open.join(",")}` : "inbox/events";
    this.attach();
  }

  /** Open an EventSource on the current path from the current cursor and wire its handlers. */
  private attach(): void {
    const sep = this.path.includes("?") ? "&" : "?";
    const source = this.open(`${this.root}${this.path}${this.cursor ? `${sep}cursor=${encodeURIComponent(this.cursor)}` : ""}`);
    const mine = () => this.source === source;
    source.onopen = () => {
      if (!mine()) return;
      this.retryMs = 0;
      this.watchdog.feed();
      this.sink({ type: "status", connected: true });
    };
    source.onerror = () => {
      if (mine()) this.failed(source);
    };
    source.addEventListener("hello", (e) => {
      if (!mine()) return;
      this.cursor = mergeCursor(this.cursor, (e as MessageEvent).lastEventId);
      this.watchdog.arm(heartbeatOf(String((e as MessageEvent).data ?? "")) * 2);
    });
    source.addEventListener("ping", () => {
      if (mine()) this.watchdog.feed();
    });
    source.onmessage = (e) => {
      if (!mine()) return;
      this.watchdog.feed();
      if (e.lastEventId) this.cursor = mergeCursor(this.cursor, e.lastEventId);
      this.sink(JSON.parse(e.data) as StreamMessage);
    };
    this.source = source;
    this.watchdog.feed();
  }

  /** The stream dropped; one the browser has given up on is reopened after a back-off. */
  private failed(source: EventSource): void {
    this.sink({ type: "status", connected: false });
    if (source.readyState !== CLOSED) return;
    this.watchdog.stop();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryMs = nextRetry(this.retryMs);
    this.retryTimer = setTimeout(() => this.reopen(), this.retryMs);
  }

  /** Close the current EventSource and open a new one with the cursor, so the server replays or resyncs. */
  private reopen(): void {
    if (!this.source) return;
    this.close();
    this.sink({ type: "status", connected: false });
    this.attach();
  }

  /** Close the EventSource and stop its timers. */
  private close(): void {
    this.watchdog.stop();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.source?.close();
    this.source = null;
  }
}

/**
 * Merge two `epoch!token:seq` cursors, keeping the higher number per deck. A
 * cursor from a newer server run replaces the older one outright.
 *
 * @returns the merged cursor.
 */
export function mergeCursor(a: string, b: string): string {
  const [ea = "", pa = ""] = a.includes("!") ? a.split("!") : ["", a];
  const [eb = "", pb = ""] = b.includes("!") ? b.split("!") : ["", b];
  if (ea && eb && ea !== eb) return b;
  const out = new Map<string, number>();
  for (const pair of `${pa},${pb}`.split(",")) {
    const [t, s] = pair.split(":");
    if (t && s) out.set(t, Math.max(out.get(t) ?? 0, Number(s)));
  }
  return `${eb || ea}!${[...out].sort().map(([t, s]) => `${t}:${s}`).join(",")}`;
}
