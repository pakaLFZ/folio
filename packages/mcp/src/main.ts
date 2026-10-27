/**
 * The stdio entry: read one JSON-RPC message per line from stdin, write one
 * response per line to stdout. Nothing else touches the process streams.
 */
import { createInterface } from "node:readline";
import { buildError, INTERNAL_ERROR, PARSE_ERROR, parseRequest, serialise } from "./protocol.js";
import { respond } from "./server.js";

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });

input.on("line", (line) => {
  const request = parseRequest(line);
  if (!request) {
    process.stdout.write(`${serialise(buildError(null, PARSE_ERROR, "parse error: one JSON-RPC message per line"))}\n`);
    return;
  }
  respond(request)
    .then((out) => {
      if (out !== null) process.stdout.write(`${out}\n`);
    })
    .catch((error: Error) => {
      process.stdout.write(`${serialise(buildError(request.id ?? null, INTERNAL_ERROR, error.message))}\n`);
    });
});

process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EPIPE") process.exit(0);
});
