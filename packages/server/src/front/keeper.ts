/**
 * What the front does for the copies of the ssh device it shows: on every new
 * link the edits made without it are sent, and the decks on screen are kept as
 * new as the host's (spec/live/offline.md).
 */
import { join } from "node:path";
import { copyTokens, hasCopy, unsentEdits } from "../offline/copies.js";
import { Host, HostGone } from "../offline/host.js";
import { pullCopy } from "../offline/pull.js";
import { pushCopy, type PushReport } from "../offline/push.js";
import { atomicWrite, formatJson, readJson } from "../fsutil.js";

/** A deck as the host last listed it. */
export interface ListedDeck {
  token: string;
  folder: string | null;
  [key: string]: unknown;
}

export interface Listed {
  decks: ListedDeck[];
  folders: { name: string }[];
}

const TICK_MS = 20_000;
const LIST_MS = 300_000;
const SEEN_MS = 90_000;
const listFile = (root: string) => join(root, ".saved", "list.json");

/** The host's deck list as it was last read; empty when it never was. */
export function lastListed(root: string): Listed {
  try {
    return readJson<Listed>(listFile(root), { decks: [], folders: [] });
  } catch {
    return { decks: [], folders: [] };
  }
}

export class Keeper {
  private readonly seen = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private listedAt = 0;
  private work: { host: Host; root: string } | null = null;
  /** The reports of what was sent, newest last. */
  readonly reports: (PushReport & { id: number })[] = [];

  constructor(private readonly tickMs = TICK_MS) {}

  /** Work for a host that has just answered: send every copy's edits, then keep the decks on screen current. */
  start(base: string, root: string): void {
    this.stop();
    this.work = { host: new Host(base), root };
    this.listedAt = 0;
    void this.round(copyTokens(root).filter((token) => unsentEdits(root, token) > 0));
    this.timer = setInterval(() => void this.round(this.onScreen()), this.tickMs);
    this.timer.unref();
  }

  stop(): void {
    this.work = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Note that the page asked for something of a deck. */
  saw(token: string): void {
    this.seen.set(token, Date.now());
  }

  private onScreen(): string[] {
    for (const [token, at] of this.seen) if (Date.now() - at > SEEN_MS) this.seen.delete(token);
    return [...this.seen.keys()].filter((token) => this.work && hasCopy(this.work.root, token));
  }

  /** Send and refresh some decks' copies, one at a time; a round under way is not doubled. */
  private async round(tokens: string[]): Promise<void> {
    const work = this.work;
    if (!work || this.running) return;
    this.running = true;
    try {
      await this.list(work);
      for (const token of tokens) if (work === this.work) await this.settle(work, token);
    } catch (error) {
      if (!(error instanceof HostGone)) process.stderr.write(`copies: ${(error as Error).message}\n`);
    } finally {
      this.running = false;
    }
  }

  private async settle({ host, root }: { host: Host; root: string }, token: string): Promise<void> {
    try {
      const report = await pushCopy(host, root, token);
      if (report) this.reports.push({ ...report, id: Date.now() + this.reports.length });
      if (!report?.left.length) await pullCopy(host, root, token);
    } catch (error) {
      if (error instanceof HostGone) throw error;
      process.stderr.write(`copy ${token}: ${(error as Error).message}\n`);
    }
  }

  /** Keep the host's deck list, so the decks without a copy can be named while it is away. */
  private async list({ host, root }: { host: Host; root: string }): Promise<void> {
    if (Date.now() - this.listedAt < LIST_MS) return;
    const [{ decks }, { folders }] = await Promise.all([host.json<{ decks: ListedDeck[] }>("GET", "api/decks?archived=1"), host.json<{ folders: { name: string }[] }>("GET", "api/folders")]);
    atomicWrite(listFile(root), formatJson({ decks, folders }));
    this.listedAt = Date.now();
  }
}
