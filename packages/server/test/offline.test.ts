import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as tcpServer, connect, type AddressInfo, type Socket } from "node:net";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { slideRoot } from "@folio/core";
import { FolioApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { DeckStore } from "../src/deckstore.js";
import { Front } from "../src/front/front.js";
import { createDeck } from "../src/newdeck.js";
import { copyDir, marksOf, readMarks, unsentEdits, writeMarks } from "../src/offline/copies.js";
import { Host, HostGone } from "../src/offline/host.js";
import { noteSaved, pullCopy } from "../src/offline/pull.js";
import { pushCopy } from "../src/offline/push.js";
import { createFolioServer } from "../src/server.js";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const undo: (() => unknown)[] = [];
afterEach(async () => {
  for (const step of undo.splice(0).reverse()) await step();
});

const listen = (server: { listen: Server["listen"]; address: Server["address"] }) => new Promise<number>((r) => server.listen(0, "127.0.0.1", () => r((server.address() as AddressInfo).port)));
async function until(ok: () => unknown, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > end) throw new Error("waited too long");
    await new Promise((r) => setTimeout(r, 20));
  }
}

/** A host with one deck of three slides, its copy here, and an address between them that can be cut or frozen. */
async function setup() {
  const base = mkdtempSync(join(tmpdir(), "folio-offline-"));
  undo.push(() => rmSync(base, { recursive: true, force: true }));
  const there = join(base, "host");
  const root = join(base, "copies");
  mkdirSync(there);
  writeFileSync(join(there, "folio.toml"), '[workspace]\ndecks = "decks"\ntemplates = "templates"\n');
  const { store: made } = createDeck(loadConfig(there), join(there, "decks/talk"), "Talk", "plain@1");
  for (const n of [1, 2, 3]) await made.newSlide("figure", { title: `Slide ${n}` }, "agent");
  const app = new FolioApp(loadConfig(there));
  undo.push(() => app.close());
  const server = createFolioServer(app, { prefix: "" });
  const port = await listen(server);
  undo.push(() => (server.closeAllConnections(), server.close()));
  const token = made.token;
  const host = app.workspace.decks.get(token)!;
  cpSync(join(there, "decks/talk"), copyDir(root, token), { recursive: true });
  cpSync(join(there, "templates"), join(root, "templates"), { recursive: true });
  cpSync(join(there, "folio.toml"), join(root, "folio.toml"));
  const copy = () => new DeckStore(copyDir(root, token));
  writeMarks(root, token, marksOf(copy()));
  const [a, b, c] = host.slideIds() as [string, string, string];
  return { root, token, host, copy, app, port, link: new Host(`http://127.0.0.1:${port}/`), a, b, c, there };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const titleOf = (store: DeckStore, id: string) => slideRoot(store.readSlide(id)!.spec!)!.props.title;
const titles = (store: DeckStore) => (store.reloadDeck(), store.slideIds().map((id) => titleOf(store, id)));
const retitle = (store: DeckStore, id: string, title: string) => store.patchSlide(id, [{ op: "replace", path: `/elements/${store.readSlide(id)!.spec!.root}/props/title`, value: title }] as never, null, "user");

describe("sending a copy's edits back", () => {
  let s: Setup;
  beforeEach(async () => void (s = await setup()));

  it("sends an edit to a slide the host has not changed, once", async () => {
    await retitle(s.copy(), s.b, "Edited offline");
    expect(unsentEdits(s.root, s.token)).toBe(1);
    expect(await pushCopy(s.link, s.root, s.token)).toMatchObject({ sent: [s.b], copied: [], added: [] });
    expect(titles(s.host)).toEqual(["Slide 1", "Edited offline", "Slide 3"]);
    expect(await pushCopy(s.link, s.root, s.token)).toBeNull();
  });

  it("keeps the host's version of a slide changed on both sides and adds the offline one right after it", async () => {
    await retitle(s.copy(), s.b, "Mine");
    await retitle(s.host, s.b, "Theirs");
    const report = await pushCopy(s.link, s.root, s.token);
    expect(report?.copied).toHaveLength(1);
    expect(titles(s.host)).toEqual(["Slide 1", "Theirs", "Mine", "Slide 3"]);
    await pullCopy(s.link, s.root, s.token);
    expect(titles(s.copy())).toEqual(["Slide 1", "Theirs", "Mine", "Slide 3"]);
    expect(await pushCopy(s.link, s.root, s.token)).toBeNull();
  });

  it("makes a copy, never an overwrite, when a conflicted slide is edited again before a pull", async () => {
    await retitle(s.copy(), s.b, "Mine");
    await retitle(s.host, s.b, "Theirs");
    await pushCopy(s.link, s.root, s.token);
    await retitle(s.copy(), s.b, "Mine again");
    await pushCopy(s.link, s.root, s.token);
    expect(titles(s.host)).toEqual(["Slide 1", "Theirs", "Mine again", "Mine", "Slide 3"]);
  });

  it("settles the same change made on both sides without a copy", async () => {
    await retitle(s.copy(), s.b, "Same");
    await retitle(s.host, s.b, "Same");
    expect(await pushCopy(s.link, s.root, s.token)).toMatchObject({ sent: [], copied: [] });
    expect(titles(s.host)).toEqual(["Slide 1", "Same", "Slide 3"]);
  });

  it("adds a slide made offline at its place, though the host used the same id meanwhile", async () => {
    const mine = await s.copy().newSlide(slideRoot(s.copy().readSlide(s.a)!.spec!)!.layout, { title: "New here" }, "user", s.a);
    const theirs = await s.host.newSlide(slideRoot(s.host.readSlide(s.a)!.spec!)!.layout, { title: "New there" }, "agent");
    expect(theirs.id).toBe(mine.id);
    await pushCopy(s.link, s.root, s.token);
    expect(titles(s.host)).toEqual(["Slide 1", "New here", "Slide 2", "Slide 3", "New there"]);
    await pullCopy(s.link, s.root, s.token);
    expect(titles(s.copy())).toEqual(titles(s.host));
  });

  it("archives a slide archived offline, but not one the host changed since", async () => {
    await s.copy().archiveSlides([s.a, s.b], "user");
    await retitle(s.host, s.b, "Still wanted");
    expect(await pushCopy(s.link, s.root, s.token)).toMatchObject({ removed: [s.a] });
    expect(titles(s.host)).toEqual(["Still wanted", "Slide 3"]);
  });

  it("carries a new order, and a slide deleted on the host comes back as a copy of the edit", async () => {
    await s.copy().moveSlides([s.c], s.a, "user");
    await pushCopy(s.link, s.root, s.token);
    expect(titles(s.host)).toEqual(["Slide 3", "Slide 1", "Slide 2"]);
    await pullCopy(s.link, s.root, s.token);
    await retitle(s.copy(), s.a, "Kept");
    await s.host.archiveSlide(s.a, "agent");
    expect((await pushCopy(s.link, s.root, s.token))?.copied).toHaveLength(1);
    expect(titles(s.host)).toEqual(["Slide 3", "Kept", "Slide 2"]);
  });

  it("uploads a picture pasted offline and names it by its path on the host", async () => {
    const copy = s.copy();
    mkdirSync(join(copy.dir, "fig"), { recursive: true });
    writeFileSync(join(copy.dir, "fig/offline.png"), PNG);
    const root = copy.readSlide(s.a)!.spec!.root;
    await copy.patchSlide(s.a, [{ op: "add", path: `/elements/${root}/props/fig:a`, value: "fig/offline.png" }] as never, null, "user");
    await pushCopy(s.link, s.root, s.token);
    const ref = slideRoot(s.host.readSlide(s.a)!.spec!)!.props["fig:a"] as string;
    expect(ref).toMatch(/^fig\/.+\.png$/);
    expect(readFileSync(join(s.host.dir, ref)).equals(PNG)).toBe(true);
  });

  it("leaves the copy's edits in place when the host is away", async () => {
    await retitle(s.copy(), s.b, "Unsent");
    await expect(pushCopy(new Host("http://127.0.0.1:9/"), s.root, s.token)).rejects.toBeInstanceOf(HostGone);
    expect(unsentEdits(s.root, s.token)).toBe(1);
  });
});

describe("keeping a copy current", () => {
  it("brings in changed, new, archived and moved slides, and never touches a copy with edits", async () => {
    const s = await setup();
    await retitle(s.host, s.a, "Newer");
    await s.host.archiveSlide(s.b, "agent");
    expect(await pullCopy(s.link, s.root, s.token)).toBe(2);
    expect(titles(s.copy())).toEqual(["Newer", "Slide 3"]);
    expect(unsentEdits(s.root, s.token)).toBe(0);
    await retitle(s.copy(), s.c, "Mine");
    await retitle(s.host, s.a, "Newest");
    expect(await pullCopy(s.link, s.root, s.token)).toBe(0);
    expect(titles(s.copy())).toEqual(["Newer", "Mine"]);
  });

  it("takes a copy saved before marks existed as it stands, and one edited then as all edited", async () => {
    const s = await setup();
    const marks = join(s.root, ".saved", `${s.token}.json`);
    rmSync(marks);
    rmSync(join(s.copy().stateDir, "log"), { recursive: true });
    expect(unsentEdits(s.root, s.token)).toBe(0);
    expect(existsSync(marks)).toBe(true);
    rmSync(marks);
    await retitle(s.copy(), s.a, "Old edit");
    expect(unsentEdits(s.root, s.token)).toBe(3);
    await pushCopy(s.link, s.root, s.token);
    expect(titles(s.host)).toEqual(["Slide 1", "Old edit", "Slide 2", "Slide 3"]);
  });

  it("notes a save the host took only on the revision it was made from", async () => {
    const s = await setup();
    const was = s.host.readSlide(s.a)!.rev;
    await retitle(s.host, s.a, "Saved");
    const now = s.host.readSlide(s.a)!;
    noteSaved(s.root, s.token, s.a, "other", { rev: now.rev, spec: now.spec! });
    expect(titleOf(s.copy(), s.a)).toBe("Slide 1");
    noteSaved(s.root, s.token, s.a, was, { rev: now.rev, spec: now.spec! });
    expect(titleOf(s.copy(), s.a)).toBe("Saved");
    expect(readMarks(s.root, s.token).slides[s.a]!.remote).toBe(now.rev);
  });
});

/** The host's address through a relay that can pass, freeze or refuse, as an ssh forward does. */
async function relay(port: number) {
  let mode: "pass" | "frozen" = "pass";
  const socks = new Set<Socket>();
  const server = tcpServer((from) => {
    const to = connect(port, "127.0.0.1");
    for (const x of [from, to]) (socks.add(x), x.on("error", () => {}), x.on("close", () => (from.destroy(), to.destroy())));
    from.on("data", (d) => mode === "pass" && to.write(d));
    to.on("data", (d) => mode === "pass" && from.write(d));
  });
  const at = await listen(server as never);
  const drop = () => socks.forEach((x) => x.destroy());
  undo.push(() => (drop(), server.close()));
  return { url: `http://127.0.0.1:${at}/`, set: (m: typeof mode) => void (mode = m, m === "pass" && drop()) };
}

/** A front showing the host through the relay. */
async function fronted() {
  const s = await setup();
  const wire = await relay(s.port);
  const front = new Front({ beatMs: 60, answerMs: 150, misses: 2 }, 100);
  const at = `http://127.0.0.1:${await listen(front.server)}/`;
  undo.push(() => front.close());
  const device = { id: "far", name: "far", kind: "ssh" as const, state: "connected" as const, url: wire.url, copies: s.root };
  front.show(device);
  await until(() => front.link.phase === "connected");
  const patch = (id: string, title: string, rev: string) => fetch(`${at}${s.token}/slides/${id}`, { method: "PATCH", headers: { "content-type": "application/json", "if-match": `"${rev}"` }, body: JSON.stringify([{ op: "replace", path: `/elements/${s.host.readSlide(id)!.spec!.root}/props/title`, value: title }]) });
  return { ...s, wire, front, at, device, patch };
}

describe("the front", () => {
  it("serves its own page with the device's bootstrap, and passes data and streams", async () => {
    const f = await fronted();
    const page = await (await fetch(`${f.at}${f.token}/`)).text();
    expect(page).toContain('"source":{"id":"far"');
    expect(page).toContain(f.token);
    expect((await (await fetch(`${f.at}api/decks`)).json()).decks).toHaveLength(1);
    const stream = await fetch(`${f.at}events?decks=workspace`);
    expect(stream.headers.get("content-type")).toContain("event-stream");
    await stream.body!.cancel();
  });

  it("holds a question while the device connects, and refuses it once the device has failed", async () => {
    const f = await fronted();
    f.front.show({ ...f.device, state: "connecting" as never, url: null as never });
    const asked = fetch(`${f.at}api/decks`);
    expect(await Promise.race([asked.then(() => "answered"), new Promise((r) => setTimeout(r, 150, "held"))])).toBe("held");
    f.front.show(f.device);
    expect((await (await asked).json()).decks).toHaveLength(1);
    f.front.show({ ...f.device, state: "failed" as never });
    expect((await fetch(`${f.at}api/decks`)).status).toBe(503);
  });

  it("holds the page's stream while the device is away and opens it at the moment it answers", async () => {
    const f = await fronted();
    f.front.show({ ...f.device, state: "failed" as never });
    const stream = fetch(`${f.at}events?decks=workspace`);
    const left = new AbortController();
    const gone = fetch(`${f.at}events?decks=workspace`, { signal: left.signal }).catch(() => "left");
    f.front.show({ ...f.device, state: "connecting" as never });
    expect(await Promise.race([stream.then(() => "opened"), new Promise((r) => setTimeout(r, 200, "held"))])).toBe("held");
    left.abort();
    expect(await gone).toBe("left");
    f.front.show(f.device);
    const opened = await stream;
    expect([opened.status, opened.headers.get("content-type")]).toEqual([200, expect.stringContaining("event-stream")]);
    await opened.body!.cancel();
  });

  it("stays alive when the link freezes: open requests end, pages still answer, and it comes back", async () => {
    const f = await fronted();
    f.wire.set("frozen");
    const stuck = fetch(`${f.at}api/decks`);
    await until(() => f.front.link.phase === "lost");
    expect((await stuck).status).toBe(503);
    const page = await fetch(`${f.at}${f.token}/`);
    expect([page.status, (await page.text()).includes('"view":"waiting"')]).toEqual([200, true]);
    expect((await (await fetch(`${f.at}_front/state?deck=${f.token}`)).json())).toMatchObject({ phase: "lost", copy: true, unsent: 0 });
    f.wire.set("pass");
    await until(() => f.front.link.phase === "connected");
    expect((await fetch(`${f.at}api/decks`)).status).toBe(200);
  });

  it("saves an edit into the copy while the link is lost and sends it when it is back", async () => {
    const f = await fronted();
    const rev = f.host.readSlide(f.b)!.rev;
    f.wire.set("frozen");
    const res = await f.patch(f.b, "Typed as it dropped", rev);
    expect([res.status, res.headers.get("x-folio-saved")]).toEqual([200, "copy"]);
    const next = await f.patch(f.b, "And again", ((await res.json()) as { rev: string }).rev);
    expect(next.status).toBe(200);
    expect(titleOf(f.host, f.b)).toBe("Slide 2");
    f.wire.set("pass");
    await until(() => titleOf(f.host, f.b) === "And again");
    await until(() => unsentEdits(f.root, f.token) === 0);
    expect((await (await fetch(`${f.at}_front/state`)).json()).reports).toMatchObject([{ sent: [f.b], copied: [] }]);
  }, 20_000);

  it("in a saved copy takes slide edits, refuses what needs the host, and lists the decks without a copy", async () => {
    const f = await fronted();
    await until(() => existsSync(join(f.root, ".saved/list.json")));
    const list = JSON.parse(readFileSync(join(f.root, ".saved/list.json"), "utf8")) as { decks: { token: string; folder: string | null }[] };
    list.decks[0]!.folder = "alf";
    list.decks.push({ ...list.decks[0]!, token: "ffffffff" });
    writeFileSync(join(f.root, ".saved/list.json"), JSON.stringify(list));
    const app = new FolioApp(loadConfig(f.root));
    const server = createFolioServer(app, { prefix: "" });
    undo.push(() => app.close(), () => (server.closeAllConnections(), server.close()));
    f.front.show({ id: "far~offline", name: "far (offline)", kind: "offline", state: "connected", url: `http://127.0.0.1:${await listen(server)}/`, copies: f.root });
    await until(() => f.front.link.phase === "connected");
    expect((await f.patch(f.a, "Offline", f.copy().readSlide(f.a)!.rev)).status).toBe(200);
    expect(titleOf(f.copy(), f.a)).toBe("Offline");
    const refused = await fetch(`${f.at}${f.token}/comments`, { method: "POST", body: "{}" });
    expect([refused.status, (await refused.json()).detail]).toEqual([409, "This needs far: only slides can be changed in a saved copy."]);
    const { decks } = await (await fetch(`${f.at}api/decks`)).json();
    expect(decks.map((d: { token: string; folder: string; unavailable?: boolean }) => [d.token, d.folder, !!d.unavailable])).toEqual([[f.token, "alf", false], ["ffffffff", "alf", true]]);
    f.front.show(f.device);
    await until(() => titleOf(f.host, f.a) === "Offline");
  }, 20_000);

  it("answers only this computer's address and refuses a foreign page's write", async () => {
    const f = await fronted();
    expect((await fetch(`${f.at}api/folders`, { method: "POST", headers: { origin: "https://evil.example" }, body: "{}" })).status).toBe(403);
  });
});
