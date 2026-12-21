import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StreamCore } from "../src/stream/core";
import { heartbeatOf, nextRetry } from "../src/stream/watchdog";

/** An EventSource stand-in the test drives by hand. */
class FakeSource {
  readyState = 0;
  closed = false;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((e: { data: string; lastEventId: string }) => void) | null = null;
  private readonly named = new Map<string, ((e: unknown) => void)[]>();
  constructor(readonly url: string) {}
  addEventListener(type: string, fn: (e: unknown) => void): void {
    this.named.set(type, [...(this.named.get(type) ?? []), fn]);
  }
  close(): void {
    this.closed = true;
    this.readyState = 2;
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  hello(cursor: string, heartbeatMs?: number): void {
    this.named.get("hello")?.forEach((fn) => fn({ data: JSON.stringify({ cursor: {}, heartbeatMs }), lastEventId: cursor }));
  }
  ping(): void {
    this.named.get("ping")?.forEach((fn) => fn({ data: "", lastEventId: "" }));
  }
  message(body: object, id: string): void {
    this.onmessage?.({ data: JSON.stringify(body), lastEventId: id });
  }
}

/** A StreamCore on fake sources, subscribed to the workspace channel and connected. */
function connected() {
  const sources: FakeSource[] = [];
  const statuses: boolean[] = [];
  const core = new StreamCore("/", (m) => "connected" in m && statuses.push(m.connected), (url) => {
    const s = new FakeSource(url);
    sources.push(s);
    return s as unknown as EventSource;
  });
  core.change(["workspace"], 1);
  vi.advanceTimersByTime(30);
  return { core, sources, statuses, last: () => sources[sources.length - 1]! };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("stream watchdog", () => {
  it("reopens a stream silent for twice the heartbeat, from its cursor", () => {
    const { sources, statuses, last } = connected();
    last().open();
    last().hello("e1!workspace:3", 15_000);
    vi.advanceTimersByTime(29_999);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(2);
    expect(sources[0]!.closed).toBe(true);
    expect(last().url).toBe(`/events?decks=workspace&cursor=${encodeURIComponent("e1!workspace:3")}`);
    expect(statuses).toEqual([true, false]);
    last().open();
    expect(statuses).toEqual([true, false, true]);
  });

  it("keeps a stream whose pings and messages arrive", () => {
    const { sources, last } = connected();
    last().open();
    last().hello("e1!workspace:0", 15_000);
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(15_000);
      last().ping();
    }
    vi.advanceTimersByTime(20_000);
    last().message({ deck: "workspace", seq: 1, type: "deck.added", kind: "event", data: {} }, "e1!workspace:1");
    vi.advanceTimersByTime(29_000);
    expect(sources).toHaveLength(1);
  });

  it("never times out a server that names no heartbeat", () => {
    const { sources, last } = connected();
    last().open();
    last().hello("e1!workspace:0");
    vi.advanceTimersByTime(10 * 60_000);
    expect(sources).toHaveLength(1);
  });

  it("reopens an EventSource the browser closed, backing off from 2 s", () => {
    const { sources, last } = connected();
    last().close();
    last().onerror?.();
    vi.advanceTimersByTime(1_999);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(2);
    last().close();
    last().onerror?.();
    vi.advanceTimersByTime(3_999);
    expect(sources).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(3);
  });

  it("leaves a dropped connection the browser is still retrying to the browser", () => {
    const { sources, last } = connected();
    last().open();
    last().readyState = 0;
    last().onerror?.();
    vi.advanceTimersByTime(5_000);
    expect(sources).toHaveLength(1);
  });

  it("reads the interval from hello and grows the back-off to 30 s", () => {
    expect(heartbeatOf(JSON.stringify({ cursor: {}, heartbeatMs: 15000 }))).toBe(15000);
    expect(heartbeatOf(JSON.stringify({ cursor: {} }))).toBe(0);
    expect(heartbeatOf("not json")).toBe(0);
    expect([0, 2000, 4000, 8000, 16000, 30000].map(nextRetry)).toEqual([2000, 4000, 8000, 16000, 30000, 30000]);
  });
});
