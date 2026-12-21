import type { ServerResponse } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HEARTBEAT_MS, Hub, pingFrame } from "../src/hub.js";

/** A response that keeps every SSE frame, in the order written. */
const capture = (out: string[]) =>
  ({ write: (s: string) => (out.push(s), true), end: () => true }) as unknown as ServerResponse;

afterEach(() => vi.useRealTimers());

describe("Hub heartbeat", () => {
  it("names the heartbeat interval in hello", () => {
    const hub = new Hub();
    const out: string[] = [];
    hub.subscribe(capture(out), ["workspace"], { epoch: "", seqs: {} });
    const data = /^data: (.+)$/m.exec(out[0]!)?.[1];
    expect(JSON.parse(data!)).toMatchObject({ heartbeatMs: HEARTBEAT_MS });
    hub.close();
  });

  it("sends a comment and an id-less ping event a browser can see, without a `data: ` line", () => {
    vi.useFakeTimers();
    const hub = new Hub();
    const out: string[] = [];
    hub.subscribe(capture(out), ["workspace"], { epoch: "", seqs: {} });
    vi.advanceTimersByTime(HEARTBEAT_MS);
    const frame = out[out.length - 1]!;
    expect(frame).toBe(pingFrame(Number(/heartbeat (\d+)/.exec(frame)![1])));
    expect(frame.split("\n")).toEqual([expect.stringMatching(/^: heartbeat \d+$/), "event: ping", "data:", "", ""]);
    expect(frame).not.toMatch(/^id:/m);
    expect(frame).not.toMatch(/^data: /m);
    hub.close();
  });
});
