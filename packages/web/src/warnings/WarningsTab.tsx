/**
 * The Warnings tab: the same records `folio check` prints, grouped by slide.
 * A row names the slot, the code and the message; pressing it opens the slot.
 * Acknowledging needs a reason and leaves the warning visible in grey.
 */
import { useState } from "react";
import type { FolioWarning } from "@folio/core";
import type { DeckState, DeckStore } from "../editor/deckState";
import { Section } from "../editor/SlideTab";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Segmented } from "../ui/segmented";
import { active, type WarningsModel } from "./useWarnings";

const DOT: Record<string, string> = { error: "bg-danger", warning: "bg-caution", note: "bg-info" };

/** One warning row with its acknowledge form. */
function Row({ w, store, model }: { w: FolioWarning; store: DeckStore; model: WarningsModel }) {
  const [acking, setAcking] = useState(false);
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  const muted = !!w.ack;
  return (
    <li className={cn("rounded-card px-2 py-1.5 hover:bg-whisper", muted && "opacity-60")}>
      <button className="flex w-full items-start gap-2 text-left" onClick={() => store.set((s) => ({ ...s, current: w.location.slide, selectedSlot: w.location.slot ?? null }))}>
        <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", muted ? "bg-ink-faint" : DOT[w.severity])} aria-label={w.severity} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="num text-[11px] text-ink-muted">{w.code}</span>
            {w.location.slot ? <span className="num text-[11px] text-ink-faint">{w.location.slot}</span> : null}
            {w.state === "new" ? <span className="size-1.5 rounded-full bg-ink" aria-label="new" /> : null}
            {w.ack ? <span className="text-[11px] text-ink-faint">acknowledged</span> : null}
          </span>
          <span className="block text-[12px] leading-snug">{w.message}</span>
          {w.fix ? <span className="block text-[11px] text-ink-faint">{w.fix.description}</span> : null}
        </span>
      </button>
      {!w.ack && w.source !== "comment" ? (
        acking ? (
          <form className="mt-1.5 space-y-1.5 pl-3.5" onSubmit={(e) => (e.preventDefault(), void model.acknowledge(w, reason, until || null).then(() => setAcking(false)))}>
            <input autoFocus required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this is fine" className="h-7 w-full rounded-control border border-line bg-raised px-3 text-[12px]" />
            <div className="flex items-center gap-1.5">
              <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} aria-label="Until" className="num h-7 min-w-0 flex-1 rounded-control border border-line bg-raised px-3 text-[11px]" />
              <Button size="sm" variant="outline" type="submit" disabled={!reason.trim()}>Acknowledge</Button>
              <Button size="sm" type="button" onClick={() => setAcking(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <button className="ml-3.5 text-[11px] text-ink-faint underline-offset-2 hover:text-ink hover:underline" onClick={() => setAcking(true)}>Acknowledge</button>
        )
      ) : null}
    </li>
  );
}

/**
 * The tab.
 *
 * @param props.model - the live warnings.
 */
export function WarningsTab({ store, state, model }: { store: DeckStore; state: DeckState; model: WarningsModel }) {
  const [show, setShow] = useState<"active" | "all">("active");
  const order = state.manifest.map((m) => m.id);
  const groups = order.map((id) => [id, (model.bySlide[id] ?? []).filter((w) => w.state !== "absent" && (show === "all" || active(w)))] as const).filter(([, ws]) => ws.length);
  return (
    <div>
      <Segmented label="Show" className="my-2" value={show} onChange={setShow} options={[{ value: "active", label: "Active" }, { value: "all", label: "With acknowledged" }]} />
      {groups.length === 0 ? <p className="py-3 text-[12px] text-ink-muted">No warnings. Text fits every slot and every figure is drawn.</p> : null}
      {groups.map(([id, ws]) => (
        <Section key={id} title={`${order.indexOf(id) + 1}  ${id}  ${state.manifest.find((m) => m.id === id)?.title ?? ""}`}>
          <ul className="-mx-2">{ws.map((w) => <Row key={w.id} w={w} store={store} model={model} />)}</ul>
        </Section>
      ))}
    </div>
  );
}
