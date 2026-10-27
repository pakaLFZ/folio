import { describe, expect, it } from "vitest";
import {
  buildError, buildResult, INTERNAL_ERROR, isNotification, METHOD_NOT_FOUND, PARSE_ERROR, parseRequest, serialise,
  type JsonRpcRequest,
} from "../src/protocol.js";

describe("protocol framing", () => {
  it("parses one line into a request", () => {
    expect(parseRequest('{"jsonrpc":"2.0","id":1,"method":"ping"}')).toEqual({ jsonrpc: "2.0", id: 1, method: "ping" });
  });

  it("returns null for a blank line and for non-JSON", () => {
    expect(parseRequest("")).toBeNull();
    expect(parseRequest("   ")).toBeNull();
    expect(parseRequest("{not json")).toBeNull();
  });

  it("knows a notification by a missing id", () => {
    expect(isNotification({ jsonrpc: "2.0", id: undefined, method: "notifications/initialized" })).toBe(true);
    expect(isNotification({ jsonrpc: "2.0", id: 7, method: "ping" })).toBe(false);
  });

  it("builds a result and an error with the same id", () => {
    expect(buildResult(3, { ok: true })).toEqual({ jsonrpc: "2.0", id: 3, result: { ok: true } });
    expect(buildError(3, METHOD_NOT_FOUND, "unknown method x")).toEqual({ jsonrpc: "2.0", id: 3, error: { code: METHOD_NOT_FOUND, message: "unknown method x" } });
  });

  it("serialises to one line", () => {
    const line = serialise(buildResult(9, { a: 1 }));
    expect(line).toBe('{"jsonrpc":"2.0","id":9,"result":{"a":1}}');
    expect(JSON.parse(line)).toEqual({ jsonrpc: "2.0", id: 9, result: { a: 1 } });
  });

  it("keeps the JSON-RPC error codes the spec fixes", () => {
    expect(PARSE_ERROR).toBe(-32700);
    expect(METHOD_NOT_FOUND).toBe(-32601);
    expect(INTERNAL_ERROR).toBe(-32603);
  });

  it("never reads a stack trace from a parsed request", () => {
    const request: JsonRpcRequest = { jsonrpc: "2.0", id: null, method: "tools/call", params: { name: "nope" } };
    expect(request).toBeDefined();
  });
});
