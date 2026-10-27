import type { ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import { parseCursor } from "@folio/core";
import { Hub } from "../src/hub.js";

/** A response that keeps every SSE frame, in the order written. */
const capture = (out: string[]) =>
  ({ write: (s: string) => (out.push(s), true), end: () => true }) as unknown as ServerResponse;

const idOf = (frame: string) => /^id: (.+)$/m.exec(frame)?.[1];
const frameIds = (out: string[]) => out.map((f) => idOf(f)).filter((x): x is string => !!x);

describe("Hub resume", () => {
  it("replays what a reconnect missed without advancing the cursor before the events are sent", async () => {
    const hub = new Hub();
    hub.publish("d", "slide", { id: "s1" });
    hub.publish("d", "slide", { id: "s2" });
    hub.publish("d", "slide", { id: "s3" });
    const out: string[] = [];
    hub.subscribe(capture(out), ["d"], { epoch: hub.epoch, seqs: { d: 1 } });
    await new Promise((resolve) => setImmediate(resolve));
    // The hello cursor must stay where the client left off (seq 1), not jump
    // to the head (seq 3); the replayed events then advance it one by one.
    expect(frameIds(out).map((id) => parseCursor(id).seqs.d)).toEqual([1, 2, 3]);
    hub.close();
  });

  it("greets a fresh subscriber at the head", async () => {
    const hub = new Hub();
    hub.publish("d", "slide", { id: "s1" });
    hub.publish("d", "slide", { id: "s2" });
    const out: string[] = [];
    hub.subscribe(capture(out), ["d"], { epoch: hub.epoch, seqs: {} });
    await new Promise((resolve) => setImmediate(resolve));
    expect(frameIds(out)).toEqual([`${hub.epoch}!d:2`]);
    hub.close();
  });
});
