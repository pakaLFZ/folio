/**
 * JSON-RPC 2.0 over stdio, the framing MCP rides on. Pure functions: parse a
 * line, recognise a notification, build a result or an error. The method
 * dispatch lives in `server.ts`.
 */

export const JSONRPC = "2.0";

/** Parse error, per JSON-RPC. */
export const PARSE_ERROR = -32700;
/** A method does not exist, per JSON-RPC. */
export const METHOD_NOT_FOUND = -32601;
/** Invalid params, per JSON-RPC. */
export const INVALID_PARAMS = -32602;
/** Internal error, per JSON-RPC. */
export const INTERNAL_ERROR = -32603;

export interface JsonRpcRequest {
  jsonrpc: string;
  id: number | string | null | undefined;
  method: string;
  params?: unknown;
}

export interface JsonRpcResult {
  jsonrpc: string;
  id: number | string | null;
  result: unknown;
}

export interface JsonRpcError {
  jsonrpc: string;
  id: number | string | null;
  error: { code: number; message: string; data?: unknown };
}

/** A request with no `id` is a notification and gets no reply. */
export function isNotification(request: JsonRpcRequest): boolean {
  return request.id === undefined;
}

/**
 * Parse one line into a request.
 *
 * @param line - one JSON-RPC message.
 * @returns the request, or null when the line is empty or not JSON.
 */
export function parseRequest(line: string): JsonRpcRequest | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    return null;
  }
}

/** Build a successful response. */
export function buildResult(id: number | string | null | undefined, result: unknown): JsonRpcResult {
  return { jsonrpc: JSONRPC, id: id ?? null, result };
}

/** Build an error response; `message` is what the client shows. */
export function buildError(id: number | string | null | undefined, code: number, message: string, data?: unknown): JsonRpcError {
  return { jsonrpc: JSONRPC, id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } };
}

/** Serialise a response to one line. */
export function serialise(response: JsonRpcResult | JsonRpcError): string {
  return JSON.stringify(response);
}
