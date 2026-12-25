/**
 * Liveness for the browser's one stream (spec/live/streams.md, "A stalled
 * stream is noticed"): a timer fed by every frame that reaches script, and the
 * back-off used to reopen an EventSource the browser has given up on.
 */

/** The first wait before reopening a closed EventSource, in ms. */
export const RETRY_MIN_MS = 2_000;
/** The longest wait before reopening a closed EventSource, in ms. */
export const RETRY_MAX_MS = 4_000;

/**
 * Calls `onSilence` once when `feed` has not been called for the armed limit.
 * Unarmed (limit 0) it never fires, so a server that names no heartbeat
 * interval is never timed out.
 */
export class Watchdog {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private limit = 0;

  /** @param onSilence - called when the limit passes with no `feed`. */
  constructor(private readonly onSilence: () => void) {}

  /**
   * Set the silence limit and start counting from now.
   *
   * @param limitMs - how long the stream may stay silent, in ms; 0 disarms.
   */
  arm(limitMs: number): void {
    this.limit = limitMs > 0 ? limitMs : 0;
    this.feed();
  }

  /** Something arrived: count the silence from now. Does nothing while unarmed. */
  feed(): void {
    this.stop();
    if (!this.limit) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.onSilence();
    }, this.limit);
  }

  /** Stop counting; the limit is kept for the next `feed`. */
  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

/**
 * The next wait before reopening a closed EventSource.
 *
 * @param previous - the last wait in ms, or 0 after a connection opened.
 * @returns 2 s first, then double the last, at most 4 s: a page is watched by someone, and one small request costs little.
 */
export function nextRetry(previous: number): number {
  return previous ? Math.min(previous * 2, RETRY_MAX_MS) : RETRY_MIN_MS;
}

/**
 * The heartbeat interval a `hello` greeting names.
 *
 * @param data - the greeting's `data` text, `{ cursor, heartbeatMs }`.
 * @returns the interval in ms, or 0 when the server names none.
 */
export function heartbeatOf(data: string): number {
  try {
    const ms = (JSON.parse(data) as { heartbeatMs?: unknown }).heartbeatMs;
    return typeof ms === "number" && ms > 0 ? ms : 0;
  } catch {
    return 0;
  }
}
