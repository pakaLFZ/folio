/**
 * The warning service: every warning of a slide, from every source, diffed
 * against the slide's previous run and stored per slide so parallel writers
 * never share a file. Overflow comes from a renderer's measurement (the live
 * view or the headless page); everything else is read from files.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  applyAcks, diffWarnings, makeWarning, overflowWarnings, slideContentWarnings, slideRoot, textSlots,
  type FolioAck, type FolioWarning, type MeasuredSlot, type SlideSpec,
} from "@folio/core";
import type { DeckStore } from "./deckstore.js";
import { atomicWrite, formatJson, readJson } from "./fsutil.js";
import { slideOutputs } from "./hooks/state.js";
import type { Workspace } from "./workspace.js";

/** A source of warnings for one slide, plugged in by the hook and comment services. */
export type WarningProvider = (store: DeckStore, slideId: string, spec: SlideSpec | null, at: string) => FolioWarning[];

interface StoredSlideWarnings {
  rev: string;
  measured: MeasuredSlot[] | null;
  measuredRev: string | null;
  warnings: FolioWarning[];
}

export class WarningService {
  private readonly providers: WarningProvider[] = [];

  constructor(private readonly workspace: Workspace) {}

  /** Add a warning source (hooks, comments). */
  addProvider(provider: WarningProvider): void {
    this.providers.push(provider);
  }

  private file(store: DeckStore, id: string): string {
    return join(store.stateDir, "warnings", `${id}.json`);
  }

  /**
   * Recompute one slide's warnings and store them.
   *
   * @param store - the deck.
   * @param id - the slide id.
   * @param measured - a fresh measurement with the revision it was taken on, or
   *   null to reuse the stored one when the revision still matches.
   * @returns the slide's warnings after the baseline diff and acks.
   */
  slideWarnings(store: DeckStore, id: string, measured: { rev: string; slots: MeasuredSlot[] } | null): FolioWarning[] {
    const at = new Date().toISOString();
    const record = store.readSlide(id);
    const previous = readJson<StoredSlideWarnings | null>(this.file(store, id), null);
    if (!record) return [];
    const where = { deck: store.token, slide: id };
    const current: FolioWarning[] = [];
    const pack = this.workspace.packOf(store);
    if (!record.spec) current.push(makeWarning("FOLIO-SPEC-003", where, { reason: record.error ?? "unreadable" }, { at }));
    else if (pack) {
      current.push(...slideContentWarnings(where, record.spec, pack.pack, at, slideOutputs(store, id)), ...this.figureWarnings(store, id, record.spec, at));
    }
    const fresh = measured && measured.rev === record.rev ? measured : null;
    const slots = fresh?.slots ?? (previous?.measuredRev === record.rev ? previous.measured : null);
    if (slots && record.spec && pack) current.push(...this.overflowOf(store, id, record.spec, slots, at));
    else current.push(...(previous?.warnings ?? []).filter((w) => w.source === "overflow" && w.state !== "absent"));
    for (const provider of this.providers) current.push(...provider(store, id, record.spec, at));
    const run = applyAcks(diffWarnings(previous?.warnings ?? [], current, at), this.acksFor(store, id), at).filter((w) => w.state !== "absent" || previous?.warnings.some((p) => p.id === w.id && p.state !== "absent"));
    atomicWrite(this.file(store, id), formatJson({ rev: record.rev, measured: slots, measuredRev: slots ? record.rev : null, warnings: run } satisfies StoredSlideWarnings));
    return run;
  }

  /**
   * A slide's stored line measurement, if it is for the current revision.
   *
   * @returns the measured slots, or null.
   */
  measuredOf(store: DeckStore, id: string): MeasuredSlot[] | null {
    const record = store.readSlide(id);
    const stored = readJson<StoredSlideWarnings | null>(this.file(store, id), null);
    return record && stored?.measuredRev === record.rev ? stored.measured : null;
  }

  /**
   * Whether a slide's stored measurement is for its current revision.
   *
   * @returns false when the slide must be rendered again to know its overflow.
   */
  measuredCurrent(store: DeckStore, id: string): boolean {
    const record = store.readSlide(id);
    const stored = readJson<StoredSlideWarnings | null>(this.file(store, id), null);
    return !!record && stored?.measuredRev === record.rev;
  }

  /**
   * The warnings of every slide of a deck, using stored measurements.
   *
   * @param store - the deck.
   * @returns all warnings, in slide order.
   */
  deckWarnings(store: DeckStore): FolioWarning[] {
    return store.slideIds().flatMap((id) => this.slideWarnings(store, id, null));
  }

  private overflowOf(store: DeckStore, id: string, spec: SlideSpec, slots: MeasuredSlot[], at: string): FolioWarning[] {
    const pack = this.workspace.packOf(store)!.pack;
    const layout = pack.layouts[slideRoot(spec)?.layout ?? ""];
    if (!layout) return [];
    const limits = textSlots(pack, layout).map((t) => ({ slot: t.name, limit: t.lineLimit, size: t.style.size, wrap: t.style.wrap }));
    return overflowWarnings({ deck: store.token, slide: id }, slots, limits, at);
  }

  private figureWarnings(store: DeckStore, id: string, spec: SlideSpec, at: string): FolioWarning[] {
    const root = slideRoot(spec);
    if (!root) return [];
    return Object.entries(root.props)
      .filter(([slot, v]) => slot.startsWith("fig") && typeof v === "string" && v && !existsSync(join(store.dir, v)))
      .map(([slot, v]) => makeWarning("FOLIO-FIG-001", { deck: store.token, slide: id, slot }, { path: v as string }, { at }));
  }

  /**
   * Acknowledgements stored for one slide's warnings.
   *
   * @returns acks by warning id, read from `.folio/acks/<id>.json`.
   */
  acksFor(store: DeckStore, slideId: string): Record<string, FolioAck & { target?: FolioWarning["location"] }> {
    const dir = join(store.stateDir, "acks");
    if (!existsSync(dir)) return {};
    const out: Record<string, FolioAck & { target?: FolioWarning["location"] }> = {};
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      const ack = readJson<(FolioAck & { target?: FolioWarning["location"] }) | null>(join(dir, f), null);
      if (ack && ack.target?.slide === slideId) out[f.slice(0, -5)] = ack;
    }
    return out;
  }

  /**
   * Record an acknowledgement.
   *
   * @param store - the deck.
   * @param warning - the warning being acknowledged.
   * @param ack - who, why, and until when.
   */
  acknowledge(store: DeckStore, warning: FolioWarning, ack: FolioAck): void {
    atomicWrite(join(store.stateDir, "acks", `${warning.id}.json`), formatJson({ ...ack, target: warning.location, code: warning.code }));
  }
}
