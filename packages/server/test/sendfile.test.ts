import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { etagMatches, fileEtag, sendFile } from "../src/httpkit.js";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

describe("sendFile validators", () => {
  it("matches weak and strong forms, lists and the wildcard", () => {
    const tag = fileEtag(10, 1_700_000_000_000);
    expect(etagMatches(tag, tag)).toBe(true);
    expect(etagMatches(tag.replace(/^W\//, ""), tag)).toBe(true);
    expect(etagMatches(`"x", ${tag}`, tag)).toBe(true);
    expect(etagMatches("*", tag)).toBe(true);
    expect(etagMatches(undefined, tag)).toBe(false);
    expect(etagMatches(fileEtag(11, 1_700_000_000_000), tag)).toBe(false);
  });

  it("sends an ETag, answers a matching If-None-Match with 304 and no body, and 200 once the file changes", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-sendfile-"));
    roots.push(root);
    writeFileSync(join(root, "font.ttf"), "abc");
    const server = createServer((req, res) => void (sendFile(res, root, req.url!.slice(1)) || (res.writeHead(404), res.end())));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/font.ttf`;
    try {
      const first = await fetch(url);
      const etag = first.headers.get("etag")!;
      expect([first.status, await first.text(), first.headers.get("cache-control"), !!etag]).toEqual([200, "abc", "no-cache", true]);
      const again = await fetch(url, { headers: { "if-none-match": etag } });
      expect([again.status, await again.text(), again.headers.get("etag")]).toEqual([304, "", etag]);
      writeFileSync(join(root, "font.ttf"), "abcd");
      const changed = await fetch(url, { headers: { "if-none-match": etag } });
      expect([changed.status, await changed.text()]).toEqual([200, "abcd"]);
    } finally {
      server.close();
    }
  });
});
