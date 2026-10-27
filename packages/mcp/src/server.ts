/**
 * The MCP method dispatch over JSON-RPC: `initialize`, `ping`, `tools/list`
 * and `tools/call`. Pure of stdio — `respond` takes a parsed request and
 * returns the line to write, so the framing and dispatch are testable.
 */
import { HANDLERS, type ToolName } from "./handlers.js";
import { buildError, buildResult, isNotification, METHOD_NOT_FOUND, serialise, type JsonRpcRequest } from "./protocol.js";
import { toolList } from "./tools.js";

export const SERVER_NAME = "@folio/mcp";
export const PROTOCOL_VERSION = "2024-11-05";
const VERSION = "0.1.3";

/** A successful tool result, as MCP's text content. */
function toolResult(value: unknown): unknown {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

/** A tool that could not run: the refusal text, flagged so the client shows it. */
function toolError(message: string): unknown {
  return { isError: true, content: [{ type: "text", text: message }] };
}

/** Run one tool; a refusal becomes an `isError` result, never a thrown error. */
export async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  const handler = Object.hasOwn(HANDLERS, name) ? HANDLERS[name as ToolName] : undefined;
  if (!handler) return toolError(`no such tool ${name}; tools: ${Object.keys(HANDLERS).join(", ")}`);
  try {
    return toolResult(await handler(args ?? {}));
  } catch (error) {
    return toolError((error as Error).message);
  }
}

/**
 * Answer one JSON-RPC request.
 *
 * @returns the line to write, or null for a notification.
 */
export async function respond(request: JsonRpcRequest): Promise<string | null> {
  if (isNotification(request)) return null;
  switch (request.method) {
    case "initialize":
      return serialise(buildResult(request.id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: VERSION },
      }));
    case "ping":
      return serialise(buildResult(request.id, {}));
    case "tools/list":
      return serialise(buildResult(request.id, toolList()));
    case "tools/call": {
      const params = (request.params ?? {}) as { name?: unknown; arguments?: unknown };
      const name = typeof params.name === "string" ? params.name : "";
      const args = (typeof params.arguments === "object" && params.arguments !== null ? params.arguments : {}) as Record<string, unknown>;
      return serialise(buildResult(request.id, await callTool(name, args)));
    }
    default:
      return serialise(buildError(request.id, METHOD_NOT_FOUND, `unknown method ${request.method}`));
  }
}
