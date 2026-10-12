/**
 * The Slide tab: what the current slide holds and what may be changed on it -
 * text slots with their line counters, the background variant, the figure in a
 * slot, and duplicate, archive and new.
 */
import { Copy, FilePlus2, Archive } from "lucide-react";
import { useEffect, useState } from "react";
import { setSlotOp, textSlots, type Pack } from "@folio/core";
import { api, call } from "../api";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Segmented } from "../ui/segmented";
import type { DeckState, DeckStore } from "./deckState";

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
    <div className="space-y-2 rounded-md border border-danger/40 p-2.5">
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
        <button key={f} onClick={() => choose(f)} className={cn("num block w-full truncate rounded-full px-2.5 py-1 text-left text-[11px] hover:bg-whisper", f === value && "bg-ash")}>
          {f}
        </button>
      ))}
      {value ? <Button variant="ghost" size="sm" onClick={() => choose(null)}>Clear figure</Button> : null}
    </div>
  );
}

/** The slots of the current slide, with line counters; pressing one selects it. */
function SlotList({ store, state, pack, id }: { store: DeckStore; state: DeckState; pack: Pack; id: string }) {
  const record = state.slides[id];
  const root = record?.spec?.elements[record.spec.root];
  const layout = root ? pack.layouts[root.type] : undefined;
  const texts = layout ? new Map(textSlots(pack, layout).map((t) => [t.name, t])) : new Map();
  const selected = state.selectedSlot && layout?.slots[state.selectedSlot] ? state.selectedSlot : null;
  return (
    <Section title="Slots">
      <ul className="-mx-1">
        {Object.entries(layout?.slots ?? {}).map(([name, slot]) => {
          const t = texts.get(name);
          const m = state.overflow[id]?.[name];
          const over = t && m ? m.lines > t.lineLimit || (!t.style.wrap && m.overPt > 0.5) : false;
          return (
            <li key={name}>
              <button onClick={() => store.set((s) => ({ ...s, selectedSlot: name }))} className={cn("flex h-7 w-full items-center gap-2 rounded-full px-2 text-left hover:bg-whisper", selected === name && "bg-ash")}>
                <span className="num truncate text-[12px]">{name}</span>
                <span className="text-[11px] text-ink-faint">{slot.role}</span>
                <span className={cn("num ml-auto text-[11px]", over ? "text-danger" : "text-ink-muted")}>{t ? `${m?.lines ?? 0}/${t.lineLimit}` : root?.props[name] ? "set" : "empty"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {selected && layout?.slots[selected]?.role === "figure" ? <FigurePicker store={store} state={state} id={id} slot={selected} value={root?.props[selected]} /> : null}
    </Section>
  );
}

/** Duplicate, archive, and a new slide of any layout after this one. */
function DeckActions({ store, state, pack, id }: { store: DeckStore; state: DeckState; pack: Pack; id: string }) {
  const [newLayout, setNewLayout] = useState(Object.keys(pack.layouts)[0] ?? "");
  return (
    <Section title="Deck">
      <div className="flex flex-wrap gap-1.5">
        <Button variant="outline" size="sm" onClick={() => void api.duplicate(state.token, id).then((r) => store.notify(`Duplicated as ${r.id}`))}><Copy />Duplicate</Button>
        <Button variant="danger" size="sm" onClick={() => void api.archive(state.token, id).then(() => store.notify(`Slide ${id} moved to the archive`))}><Archive />Archive</Button>
      </div>
      <div className="flex items-center gap-1.5">
        <select value={newLayout} onChange={(e) => setNewLayout(e.target.value)} className="num h-7 min-w-0 flex-1 rounded-full border border-line bg-raised px-2.5 text-[12px]" aria-label="Layout of the new slide">
          {Object.keys(pack.layouts).map((l) => <option key={l}>{l}</option>)}
        </select>
        <Button variant="outline" size="sm" onClick={() => void api.newSlide(state.token, newLayout, id).then((r) => store.set((s) => ({ ...s, current: r.id })))}><FilePlus2 />New</Button>
      </div>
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
  const root = record?.spec?.elements[record.spec.root];
  if (!id || !record) return <p className="py-4 text-ink-faint">No slide selected.</p>;
  const background = (root?.props.background as string | null) ?? pack.defaultBackground;
  return (
    <div className="divide-y divide-line-soft">
      <ConflictCard store={store} state={state} id={id} />
      <Section title="Slide" aside={<span className="num text-[11px] text-ink-faint">{id} {root?.type} {record.rev.slice(0, 6)}</span>}>
        {record.error ? <p className="text-[12px] text-danger">{record.error}</p> : null}
        <Segmented
          label="Background"
          value={background}
          options={Object.entries(pack.backgrounds).map(([name, b]) => ({ value: name, title: name, label: <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-1 ring-line" style={{ background: b.fill }} />{name}</span> }))}
          onChange={(v) => record.spec && void store.patch(id, [setSlotOp(record.spec, "background", v)], record.rev)}
        />
      </Section>
      <SlotList store={store} state={state} pack={pack} id={id} />
      <DeckActions store={store} state={state} pack={pack} id={id} />
    </div>
  );
}
