/** Passing the page's requests to the device's server, streams and downloads included, and cutting them all when the link is lost. */
import { Agent, request, type IncomingMessage, type ServerResponse } from "node:http";
import { pipeline } from "node:stream";

/** Headers of one hop, never passed on; `origin` was checked here and names an address the server does not know. */
const DROPPED = new Set(["host", "origin", "referer", "connection", "keep-alive", "transfer-encoding", "upgrade", "proxy-connection"]);

const kept = (headers: IncomingMessage["headers"]) => Object.fromEntries(Object.entries(headers).filter(([name]) => !DROPPED.has(name)));

export class Proxy {
  private readonly agent = new Agent({ keepAlive: true, maxSockets: 64 });
  private readonly open = new Set<() => void>();

  /**
   * Pass one request on.
   *
   * @param base - the server's address with a trailing slash.
   * @param path - the path and query under the front's root, without a leading slash.
   * @param gone - answers the page when the server gave no answer.
   */
  pass(base: string, path: string, req: IncomingMessage, res: ServerResponse, gone: () => void): void {
    const target = new URL(base);
    const out = request({ agent: this.agent, host: target.hostname, port: target.port, method: req.method, path: `${target.pathname}${path}`, headers: { ...kept(req.headers), host: target.host } });
    const cut = () => out.destroy(new Error("link lost"));
    this.open.add(cut);
    const done = () => this.open.delete(cut);
    out.on("response", (from) => {
      res.writeHead(from.statusCode ?? 502, kept(from.headers) as Record<string, string>);
      res.flushHeaders();
      pipeline(from, res, done);
    });
    out.on("error", () => {
      done();
      if (res.headersSent) res.destroy();
      else gone();
    });
    res.on("close", () => (done(), out.destroy()));
    pipeline(req, out, () => {});
  }

  /** End every request under way. */
  cutAll(): void {
    for (const cut of [...this.open]) cut();
    this.open.clear();
  }

  close(): void {
    this.cutAll();
    this.agent.destroy();
  }
}
