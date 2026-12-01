import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deckToken, makeSlideSpec } from "@folio/core";
import { CommentService, DeckStore, FolioApp, loadConfig } from "@folio/server";
import { afterEach, describe, expect, it } from "vitest";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));
import { HANDLERS } from "../src/handlers.js";
import { callTool, respond } from "../src/server.js";

const nusIcl = fileURLToPath(new URL("../../../templates/nus-icl", import.meta.url));
const DECK_ID = "c0ffee00c0ffee01";

/** A temporary workspace with the nus-icl pack and one `talk` deck holding s001. */
function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "folio-mcp-"));
  roots.push(root);
  cpSync(nusIcl, join(root, "templates/nus-icl"), { recursive: true });
  writeFileSync(join(root, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const deck = join(root, "decks/talk");
  mkdirSync(join(deck, "slides"), { recursive: true });
  writeFileSync(join(deck, "deck.json"), JSON.stringify({ id: DECK_ID, title: "Talk", template: "nus-icl@2", order: ["s001"] }));
  writeFileSync(join(deck, "slides/s001.json"), JSON.stringify(makeSlideSpec("title", { title: "Intro" })));
  return root;
}

const deckDir = (root: string) => join(root, "decks/talk");

describe("handlers", () => {
  it("list_decks returns the deck with its token, title and slide count", async () => {
    const root = workspace();
    const result = (await HANDLERS.list_decks({ workspace: root })) as { decks: { token: string; title: string; slides: number }[] };
    expect(result.decks).toHaveLength(1);
    expect(result.decks[0]).toMatchObject({ token: deckToken(DECK_ID), title: "Talk", slides: 1 });
  });

  it("list_slides mirrors folio slide list with warnings by severity", async () => {
    const root = workspace();
    const result = (await HANDLERS.list_slides({ workspace: root, deck: "talk" })) as { slides: { id: string; layout: string; title: string; warnings: { error: number; warning: number; note: number } }[] };
    expect(result.slides).toHaveLength(1);
    expect(result.slides[0]).toMatchObject({ id: "s001", layout: "title", title: "Intro", warnings: { error: 0, warning: 0, note: 0 } });
  });

  it("list_slides counts a note as a note, not a warning", async () => {
    const root = workspace();
    writeFileSync(join(deckDir(root), "slides/s002.json"), JSON.stringify(makeSlideSpec("title", { title: "Closing" })));
    const result = (await HANDLERS.list_slides({ workspace: root, deck: "talk" })) as { slides: { id: string; warnings: { error: number; warning: number; note: number } }[] };
    expect(result.slides.map((s) => s.id)).toEqual(["s001", "s002"]);
    expect(result.slides[1]).toMatchObject({ warnings: { error: 0, warning: 0, note: 1 } });
  });

  it("read_slide returns the spec and rev, and a missing slide is a refusal", async () => {
    const root = workspace();
    const record = (await HANDLERS.read_slide({ workspace: root, deck: "talk", slide: "s001" })) as { id: string; rev: string; spec: unknown };
    expect(record.id).toBe("s001");
    expect(record.rev).toBeTruthy();
    await expect(HANDLERS.read_slide({ workspace: root, deck: "talk", slide: "s999" })).rejects.toThrow(/s999 does not exist/);
  });

  it("new_slide writes one filled slide, then refuses a bad prop without writing", async () => {
    const root = workspace();
    const made = (await HANDLERS.new_slide({ workspace: root, deck: "talk", layout: "title", props: { title: "Hi" } })) as { id: string; rev: string };
    expect(made.id).toBe("s002");
    expect(made.rev).toBeTruthy();
    expect(JSON.parse(readFileSync(join(deckDir(root), "deck.json"), "utf8")).order).toEqual(["s001", "s002"]);

    await expect(HANDLERS.new_slide({ workspace: root, deck: "talk", layout: "title", props: { titel: "x" } })).rejects.toThrow(/refused, nothing written/);
    expect(new DeckStore(deckDir(root)).slideIds()).toEqual(["s001", "s002"]);
  });

  it("new_slide refuses a missing pack and a missing layout by name", async () => {
    const root = workspace();
    await expect(HANDLERS.new_slide({ workspace: root, deck: "talk", layout: "nope" })).rejects.toThrow(/layout nope is not in pack nus-icl/);
    writeFileSync(join(deckDir(root), "deck.json"), JSON.stringify({ id: DECK_ID, title: "Talk", template: "ghost@1", order: ["s001"] }));
    await expect(HANDLERS.new_slide({ workspace: root, deck: "talk", layout: "title" })).rejects.toThrow(/pack ghost@1 is not installed/);
  });

  it("patch_slide applies against the revision, and a stale rev is 409", async () => {
    const root = workspace();
    const before = new DeckStore(deckDir(root)).readSlide("s001")!;
    const result = (await HANDLERS.patch_slide({
      workspace: root, deck: "talk", slide: "s001", rev: before.rev,
      ops: [{ op: "replace", path: "/elements/s/props/title", value: "New" }],
    })) as { id: string; rev: string };
    expect(result.id).toBe("s001");
    expect(result.rev).not.toBe(before.rev);

    await expect(HANDLERS.patch_slide({
      workspace: root, deck: "talk", slide: "s001", rev: "deadbeef",
      ops: [{ op: "replace", path: "/elements/s/props/title", value: "Again" }],
    })).rejects.toThrow(/409 slide s001 is at/);
  });

  it("patch_slide refuses an unknown slot naming the allowed ones", async () => {
    const root = workspace();
    await expect(HANDLERS.patch_slide({
      workspace: root, deck: "talk", slide: "s001",
      ops: [{ op: "add", path: "/elements/s/props/titel", value: "x" }],
    })).rejects.toThrow(/"titel" is not a slot of layout title; its slots: title, author/);
  });

  it("patch_slide accepts a slot name as a patch path (/slot and props.slot)", async () => {
    const root = workspace();
    const deck = new DeckStore(deckDir(root));
    const before = deck.readSlide("s001")!;
    const first = (await HANDLERS.patch_slide({
      workspace: root, deck: "talk", slide: "s001", rev: before.rev,
      ops: [{ op: "replace", path: "/title", value: "New" }],
    })) as { id: string; rev: string };
    expect(first.rev).not.toBe(before.rev);
    expect(JSON.parse(readFileSync(join(deckDir(root), "slides/s001.json"), "utf8")).elements.s.props.title).toBe("New");

    const record = deck.readSlide("s001")!;
    await HANDLERS.patch_slide({
      workspace: root, deck: "talk", slide: "s001", rev: record.rev,
      ops: [{ op: "replace", path: "props.title", value: "Again" }],
    });
    expect(JSON.parse(readFileSync(join(deckDir(root), "slides/s001.json"), "utf8")).elements.s.props.title).toBe("Again");
  });

  it("comments list, read and reply through the same service", async () => {
    const root = workspace();
    const app = new FolioApp(loadConfig(root));
    const comment = new CommentService(app).create(app.workspace.decks.get(deckToken(DECK_ID))!, { slide: "s001", region: null, marks: [], text: "first" }, "user");
    await app.close();

    const listed = (await HANDLERS.list_comments({ workspace: root, deck: "talk" })) as { comments: { id: string }[] };
    expect(listed.comments.map((c) => c.id)).toContain(comment.id);

    const read = (await HANDLERS.read_comment({ workspace: root, comment: comment.id })) as { id: string; thread: { text: string }[] };
    expect(read.thread.map((m) => m.text)).toEqual(["first"]);

    const replied = (await HANDLERS.reply_comment({ workspace: root, comment: comment.id, text: "done", answered: true })) as { thread: { text: string }[]; status: string };
    expect(replied.thread.map((m) => m.text)).toEqual(["first", "done"]);
    expect(replied.status).toBe("answered");
  });

  it("add_review writes a review anchored on its first cite and refuses an unknown cite", async () => {
    const root = workspace();
    const review = (await HANDLERS.add_review({ workspace: root, deck: "talk", text: "Tighten @s001 please", worker: "w1" })) as { kind: string; slide: string; assignee: string };
    expect([review.kind, review.slide, review.assignee]).toEqual(["review", "s001", "w1"]);
    await expect(HANDLERS.add_review({ workspace: root, deck: "talk", text: "see @s099", worker: "w1" })).rejects.toThrow(/unknown slide cites: @s099/);
    const listed = (await HANDLERS.list_reviews({ workspace: root, deck: "talk" })) as { reviews: { page: number; cites: { slide: string }[] }[] };
    expect(listed.reviews.map((r) => [r.page, r.cites.map((c) => c.slide)])).toEqual([[1, ["s001"]]]);
  });

  it("read_comment refuses a missing comment by name", async () => {
    const root = workspace();
    await expect(HANDLERS.read_comment({ workspace: root, comment: "nope" })).rejects.toThrow(/no comment nope in any deck/);
  });

  it("init_deck writes the minimal folio.toml and creates the deck through createDeck", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-mcp-init-"));
    roots.push(root);
    const result = (await HANDLERS.init_deck({ workspace: root, dir: join(root, "decks/talk"), title: "Talk" })) as {
      dir: string; token: string; title: string; template: string; installed: string | null;
    };
    expect(existsSync(join(root, "folio.toml"))).toBe(true);
    expect(result.dir).toBe(join(root, "decks/talk"));
    expect(result.title).toBe("Talk");
    expect(result.template).toBe("plain@1");
    expect(result.token).toMatch(/^[0-9a-f]{8}$/);
    expect(existsSync(join(result.dir, "deck.json"))).toBe(true);
  });

  it("pack_import validates, installs and archives a replaced pack", async () => {
    const root = mkdtempSync(join(tmpdir(), "folio-mcp-pack-"));
    roots.push(root);
    const source = join(root, "src-nus-icl");
    cpSync(nusIcl, source, { recursive: true });
    const result = (await HANDLERS.pack_import({ source, into: root })) as {
      name: string; version: number; dir: string; workspace: string; archived: string | null; layouts: number; roles: number;
    };
    expect(result.name).toBe("nus-icl");
    expect(result.version).toBe(2);
    expect(result.workspace).toBe(root);
    expect(result.archived).toBeNull();
    expect(existsSync(join(root, "templates/nus-icl/pack.json"))).toBe(true);
    expect(existsSync(join(root, "folio.toml"))).toBe(true);

    const again = (await HANDLERS.pack_import({ source, into: root })) as { archived: string | null };
    expect(again.archived).toBeTruthy();
  });

  it("deck_export returns the archive as base64 and writes it to out, refusing an existing file", async () => {
    const root = workspace();
    const result = (await HANDLERS.deck_export({ workspace: root, deck: "talk" })) as {
      file: string; bytesBase64: string; manifest: { deck: { folder: string }; slides: unknown[] };
    };
    expect(result.file).toBe("talk.folio.zip");
    expect(result.bytesBase64).toBeTruthy();
    expect(result.manifest.deck.folder).toBe("talk");
    expect(result.manifest.slides).toHaveLength(1);

    const out = join(root, "out/talk.folio.zip");
    const written = (await HANDLERS.deck_export({ workspace: root, deck: "talk", out })) as { path: string; file: string };
    expect(written.path).toBe(out);
    expect(existsSync(out)).toBe(true);

    await expect(HANDLERS.deck_export({ workspace: root, deck: "talk", out })).rejects.toThrow(/already exists/);
  }, 20_000);

  it("deck_export refuses a deck whose pack is missing, naming the pack", async () => {
    const root = workspace();
    writeFileSync(join(deckDir(root), "deck.json"), JSON.stringify({ id: DECK_ID, title: "Talk", template: "ghost@1", order: ["s001"] }));
    await expect(HANDLERS.deck_export({ workspace: root, deck: "talk" })).rejects.toThrow(/pack ghost@1 is not installed/);
  });

  it("create_folder, list_folders and move_deck share the server functions", async () => {
    const root = workspace();
    const made = (await HANDLERS.create_folder({ workspace: root, name: "Research" })) as { name: string; dir: string };
    expect(made.name).toBe("Research");
    expect(existsSync(join(root, "decks/research/folder.json"))).toBe(true);

    const listed = (await HANDLERS.list_folders({ workspace: root })) as { folders: { name: string; decks: unknown[] }[] };
    expect(listed.folders).toEqual([{ name: "Research", decks: [] }]);

    const moved = (await HANDLERS.move_deck({ workspace: root, deck: "talk", folder: "research" })) as { token: string; folder: string | null; dir: string };
    expect(moved.folder).toBe("Research");
    expect(existsSync(join(root, "decks/research/talk/deck.json"))).toBe(true);

    const out = (await HANDLERS.move_deck({ workspace: root, deck: "talk", folder: null })) as { folder: string | null };
    expect(out.folder).toBeNull();
    expect(existsSync(join(root, "decks/talk/deck.json"))).toBe(true);
  });

  it("move_deck refuses a missing folder and a deck already outside", async () => {
    const root = workspace();
    await expect(HANDLERS.move_deck({ workspace: root, deck: "talk", folder: "Nope" })).rejects.toThrow(/does not exist/);
    await expect(HANDLERS.move_deck({ workspace: root, deck: "talk", folder: null })).rejects.toThrow(/already outside/);
  });
});

describe("MCP dispatch", () => {
  it("initialize reports the tool capability", async () => {
    const line = await respond({ jsonrpc: "2.0", id: 1, method: "initialize" });
    const reply = JSON.parse(line!);
    expect(reply.result).toMatchObject({ protocolVersion: expect.any(String), capabilities: { tools: {} }, serverInfo: { name: "@folio/mcp" } });
  });

  it("tools/list returns every tool", async () => {
    const line = await respond({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    expect(JSON.parse(line!).result.tools.length).toBeGreaterThanOrEqual(10);
  });

  it("tools/call returns a refusal as an isError result, not a thrown error", async () => {
    const line = await respond({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "read_slide", arguments: { deck: "nope" } } });
    const reply = JSON.parse(line!);
    expect(reply.result.isError).toBe(true);
    expect(reply.result.content[0].text).toMatch(/no deck at nope/);
    expect(reply.result.content[0].text).not.toMatch(/\n {2}at /);
  });

  it("an unknown method is a JSON-RPC error", async () => {
    const line = await respond({ jsonrpc: "2.0", id: 4, method: "bogus" });
    expect(JSON.parse(line!)).toMatchObject({ id: 4, error: { code: -32601 } });
  });

  it("a notification gets no reply", async () => {
    expect(await respond({ jsonrpc: "2.0", id: undefined, method: "notifications/initialized" })).toBeNull();
  });

  it("callTool names the tools for an unknown tool", async () => {
    const result = (await callTool("nope", {})) as { isError: boolean; content: { text: string }[] };
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain("no such tool nope; tools:");
  });
});
