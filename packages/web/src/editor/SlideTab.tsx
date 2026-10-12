/**
 * The Slide tab: what may be changed on the current slide - the background
 * variant, the picture in a selected figure slot, duplicate and archive, and a
 * slide of any layout inserted after it.
 */
import { Copy, Archive } from "lucide-react";
import { useEffect, useState } from "react";
import { setSlotOp, type Pack } from "@folio/core";
import { api, call } from "../api";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import type { DeckState, DeckStore } from "./deckState";
import { LayoutCards } from "./LayoutCards";

/** A titled block separated from the next by air. */
export function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="space-y-1.5 py-2">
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
  const layout = root ? pack.layouts[root.type] : undefined;
  const selected = state.selectedSlot;
  if (!selected || layout?.slots[selected]?.role !== "figure") return null;
  return (
    <Section title="Figure">
      <FigurePicker store={store} state={state} id={id} slot={selected} value={root?.props[selected]} />
    </Section>
  );
}

/** Duplicate and archive the current slide, and insert a slide of any layout after it. */
function DeckActions({ store, state, pack, id }: { store: DeckStore; state: DeckState; pack: Pack; id: string }) {
  const position = state.manifest.findIndex((e) => e.id === id) + 1;
  return (
    <>
      <Section title="This slide">
        <div className="flex gap-1.5">
          <Button variant="outline" size="sm" className="flex-1 text-[12px] [&_svg]:size-3.5" onClick={() => void api.duplicate(state.token, id).then((r) => store.notify(`Duplicated as ${r.id}`))}><Copy />Duplicate</Button>
          <Tip label="Archive this slide">
            <Button variant="outline" size="iconSm" aria-label="Archive" className="text-ink-muted hover:border-danger/40 hover:bg-danger/[0.06] hover:text-danger active:bg-danger/10 [&_svg]:size-3.5" onClick={() => void api.archive(state.token, id).then(() => store.notify(`Slide ${id} moved to the archive`))}><Archive /></Button>
          </Tip>
        </div>
      </Section>
      <Section title="Insert" aside={position > 0 ? <span className="num text-[11px] text-ink-faint">after {position}</span> : null}>
        <LayoutCards store={store} state={state} pack={pack} id={id} />
      </Section>
    </>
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
  const root = record?.spec?.elements[record.spec.root];
  if (!id || !record) return <p className="py-4 text-ink-faint">No slide selected.</p>;
  const background = (root?.props.background as string | null) ?? pack.defaultBackground;
  return (
    <div className="divide-y divide-line-soft">
      <ConflictCard store={store} state={state} id={id} />
      <Section title="Slide">
        {record.error ? <p className="text-[12px] text-danger">{record.error}</p> : null}
        <Segmented
          label="Background"
          value={background}
          options={Object.entries(pack.backgrounds).map(([name, b]) => ({ value: name, title: name, label: <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-1 ring-line" style={{ background: b.fill }} />{name}</span> }))}
          onChange={(v) => record.spec && void store.patch(id, [setSlotOp(record.spec, "background", v)], record.rev)}
        />
      </Section>
      <FigureSection store={store} state={state} pack={pack} id={id} />
      <DeckActions store={store} state={state} pack={pack} id={id} />
    </div>
  );
}
