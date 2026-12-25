/**
 * The deck's constant correction (spec/live/streams.md, "Snapshots"), as games
 * keep a client in step: the stream pushes each change once, and beside it the
 * page asks every second what the deck is now (the revision of every slide,
 * the order) and moves to it, so a message lost, merged or mishandled on the
 * way is put right within a second whatever became of it. The pictures of the
 * slides drawn now are asked about too, with their ETag, so an unchanged one
 * costs a header. Nothing is asked while the page is hidden.
 */
import { useEffect } from "react";
import { pathCandidates } from "@folio/core";
import { at, type ManifestEntry } from "../boot";
import type { DeckState, DeckStore } from "./deckState";

export const SYNC_MS = 1000;
/** Pictures are asked about every this many turns. */
const PICTURE_TURNS = 2;
const ANSWER_MS = 8000;
const PICTURE = /\.(png|jpe?g|svg|gif|webp)$/i;

interface Snapshot {
  title: string;
  slides: ManifestEntry[];
}

/** Whether the deck the page holds is the one the server has. */
export function inStep(state: Pick<DeckState, "manifest" | "title" | "slides">, now: Snapshot): boolean {
  return state.title === now.title && state.manifest.length === now.slides.length && now.slides.every((entry, i) => state.manifest[i]!.id === entry.id && state.manifest[i]!.rev === entry.rev && (state.slides[entry.id]?.rev ?? entry.rev) === entry.rev);
}

/** The deck's own pictures on a slide, relative to the deck. */
export function picturesOf(state: Pick<DeckState, "slides">, id: string | null): string[] {
  const spec = id ? state.slides[id]?.spec : null;
  return spec ? pathCandidates(spec.elements).filter((path) => PICTURE.test(path) && !/^([a-z]+:|[\\/])/i.test(path) && !path.includes("..")) : [];
}

/** Ask for a file's validator without its bytes when it has not changed; null when it cannot be read. */
async function tagOf(url: string, known: string | undefined): Promise<string | null> {
  const res = await fetch(url, { cache: "no-store", headers: known ? { "if-none-match": known } : {}, signal: AbortSignal.timeout(ANSWER_MS) });
  void res.body?.cancel();
  return res.status === 304 ? known! : res.ok ? res.headers.get("etag") : null;
}

/** The slides drawn in the column now. */
const drawnSlides = (): string[] => [...document.querySelectorAll<HTMLElement>("main .folio-slide[data-slide]")].map((el) => el.dataset.slide!);

/** One page's correction: what it last knew of each picture, and one question at a time. */
export class StateSync {
  /** Each picture's validator and the version it was drawn at when last asked about. */
  private readonly tags = new Map<string, { tag: string; drawn: string | undefined }>();
  private turn = 0;
  private busy = false;

  /** @param drawn - the slides whose pictures are asked about. */
  constructor(private readonly store: DeckStore, private readonly drawn: () => string[] = drawnSlides) {}

  /** One turn: compare with the server and move to what it has. A failed ask is left to the next turn. */
  async step(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.slides();
      if (this.turn++ % PICTURE_TURNS === 0) await this.pictures();
    } catch {
      /* away: the stream and the next turn follow it */
    } finally {
      this.busy = false;
    }
  }

  private async slides(): Promise<void> {
    const before = this.store.get();
    const res = await fetch(at(`${before.token}/manifest`), { cache: "no-store", signal: AbortSignal.timeout(ANSWER_MS) });
    if (!res.ok) return;
    const now = (await res.json()) as Snapshot;
    const after = this.store.get();
    // A change that came in meanwhile, the user's own save included, is newer than this answer: look again next turn.
    if (after.manifest !== before.manifest || after.slides !== before.slides || inStep({ ...after, manifest: this.store.pages.raw }, now)) return;
    this.store.moveTo(now);
  }

  private async pictures(): Promise<void> {
    const state = this.store.get();
    const paths = [...new Set(this.drawn().flatMap((id) => picturesOf(state, id)))];
    await Promise.all(paths.map(async (path) => {
      const known = this.tags.get(path);
      const tag = await tagOf(at(`${state.token}/files/${path.split("/").map(encodeURIComponent).join("/")}`), known?.tag);
      if (!tag) return;
      const drawn = this.store.get().files?.[path];
      // The stream told of it already when the version it is drawn at moved since the last ask.
      if (known && tag !== known.tag && drawn === known.drawn) this.store.pictureChanged(path, tag);
      this.tags.set(path, { tag, drawn: this.store.get().files?.[path] });
    }));
  }
}

/** Keep the page in step with the deck on the server while it is shown. */
export function useStateSync(store: DeckStore): void {
  useEffect(() => {
    const sync = new StateSync(store);
    const step = () => void (document.hidden || sync.step());
    const timer = setInterval(step, SYNC_MS);
    document.addEventListener("visibilitychange", step);
    return () => (clearInterval(timer), document.removeEventListener("visibilitychange", step));
  }, [store]);
}
