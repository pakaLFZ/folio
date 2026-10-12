/**
 * The Slide tab: the picture in a selected figure slot, the style of a
 * selected shape, the slide's overrides
 * of its template when it has any, and the template
 * manager whose layout cards insert a slide after the current one. Duplicate,
 * copy, paste and archive live on the rail; the background belongs to the
 * deck's template.
 */
import { useEffect, useState } from "react";
import { setSlotOp, slideLayout, type Pack } from "@folio/core";
import { call } from "../api";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import type { DeckState, DeckStore } from "./deckState";
import { FigureTrace } from "./FigureTrace";
import { OverridesSection } from "./OverridesSection";
import { ShapeSection } from "./ShapeSection";
import { TemplateManager } from "./TemplateManager";

/** A titled block separated from the next by air. */
export function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="space-y-1.5 py-[var(--section-pad)]">
      <div className="flex items-center justify-between">
        <h3 className="section-title">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The conflict card: both versions, and a choice. */
function ConflictCard({ store, state, id }: { store: DeckStore; state: DeckState; id: string }) {
  const c = state.conflicts[id];
  if (!c) return null;
  const theirs = c.theirs.spec?.elements[c.theirs.spec.root]?.props[c.slot];
  return (
    <div className="space-y-2 rounded-card border border-danger/40 p-2.5">
      <p className="text-[12px] text-danger">Slot {c.slot} was changed elsewhere while you typed.</p>
      <p className="section-title">Yours</p>
      <p className="whitespace-pre-wrap text-[12px]">{c.mine || "(empty)"}</p>
      <p className="section-title">Now on disk</p>
      <p className="whitespace-pre-wrap text-[12px]">{typeof theirs === "string" ? theirs : "(empty)"}</p>
      <div className="flex gap-1.5">
        <Button variant="outline" size="sm" onClick={() => void store.resolveConflict(id, "mine")}>Keep mine</Button>
        <Button size="sm" onClick={() => void store.resolveConflict(id, "theirs")}>Keep theirs</Button>
      </div>
    </div>
  );
}

/** Pick a picture already in the deck folder for a figure slot. */
function FigurePicker({ store, state, id, slot, value }: { store: DeckStore; state: DeckState; id: string; slot: string; value: unknown }) {
  const [files, setFiles] = useState<string[] | null>(null);
  useEffect(() => {
    void call<{ files: string[] }>(`${state.token}/figures`).then((r) => setFiles(r.files), () => setFiles([]));
  }, [state.token]);
  const record = state.slides[id];
  const choose = (path: string | null) => record?.spec && void store.patch(id, [setSlotOp(record.spec, slot, path)], record.rev);
  if (value && typeof value === "object") return <p className="text-[12px] text-ink-muted">Drawn by hook {(value as { hook: string }).hook}; agents change its inputs.</p>;
  return (
    <div className="max-h-40 space-y-0.5 overflow-y-auto">
      {files === null ? <p className="section-title">Listing pictures</p> : null}
      {files?.length === 0 ? <p className="text-[12px] text-ink-muted">No pictures in this deck folder yet.</p> : null}
      {files?.map((f) => (
        <button key={f} onClick={() => choose(f)} className={cn("num block w-full truncate rounded-control px-2.5 py-1 text-left text-[11px] hover:bg-whisper", f === value && "bg-ash")}>
          {f}
        </button>
      ))}
      {value ? <Button variant="ghost" size="sm" onClick={() => choose(null)}>Clear figure</Button> : null}
    </div>
  );
}

/** The picture in the figure slot selected on the slide. */
function FigureSection({ store, state, pack, id }: { store: DeckStore; state: DeckState; pack: Pack; id: string }) {
  const record = state.slides[id];
  const root = record?.spec?.elements[record.spec.root];
  const layout = root ? slideLayout(pack, root.type, root.props) : undefined;
  const selected = state.selectedSlot;
  if (!selected || layout?.slots[selected]?.role !== "figure") return null;
  return (
    <Section title="Figure">
      <FigureTrace token={state.token} slide={id} slot={selected} />
      <FigurePicker store={store} state={state} id={id} slot={selected} value={root?.props[selected]} />
    </Section>
  );
}

/** What made the table in the table slot selected on the slide. */
function TableSection({ state, pack, id }: { state: DeckState; pack: Pack; id: string }) {
  const record = state.slides[id];
  const root = record?.spec?.elements[record.spec.root];
  const layout = root ? slideLayout(pack, root.type, root.props) : undefined;
  const selected = state.selectedSlot;
  if (!selected || layout?.slots[selected]?.role !== "table") return null;
  return (
    <Section title="Table">
      <FigureTrace token={state.token} slide={id} slot={selected} />
    </Section>
  );
}

/**
 * The tab.
 *
 * @param props.pack - the deck's pack.
 */
export function SlideTab({ store, state, pack }: { store: DeckStore; state: DeckState; pack: Pack }) {
  const id = state.current;
  const record = id ? state.slides[id] : undefined;
  if (!id || !record) return <p className="py-4 text-ink-faint">No slide selected.</p>;
  return (
    <div className="divide-y divide-line-soft">
      <ConflictCard store={store} state={state} id={id} />
      {record.error ? <p className="py-2 text-[12px] text-danger">{record.error}</p> : null}
      <FigureSection store={store} state={state} pack={pack} id={id} />
      <TableSection state={state} pack={pack} id={id} />
      <ShapeSection store={store} state={state} pack={pack} id={id} />
      <OverridesSection store={store} state={state} id={id} />
      <TemplateManager store={store} state={state} pack={pack} id={id} />
    </div>
  );
}
