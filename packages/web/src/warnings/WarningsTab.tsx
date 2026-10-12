/**
 * The Warnings tab: the same records `folio check` prints, grouped by slide
 * but without a per-slide header line; groups are set apart by spacing only.
 * A row names the slot, the code and the message; pressing it opens the slot.
 * Only active warnings show; acknowledging a warning removes its row. Undoing
 * or reviewing acknowledgements stays available via `folio ack` and
 * `folio check --json`.
 */
import { useState } from "react";
import type { FolioWarning } from "@folio/core";
import type { DeckState, DeckStore } from "../editor/deckState";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { active, type WarningsModel } from "./useWarnings";

const DOT: Record<string, string> = { error: "bg-danger", warning: "bg-caution", note: "bg-info" };

/** One warning row with its acknowledge form. */
function Row({ w, store, model }: { w: FolioWarning; store: DeckStore; model: WarningsModel }) {
  const [acking, setAcking] = useState(false);
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  return (
    <li className="rounded-card px-2 py-1.5 hover:bg-whisper">
      <button className="flex w-full items-start gap-2 text-left" onClick={() => store.set((s) => ({ ...s, current: w.location.slide, selectedSlot: w.location.slot ?? null }))}>
        <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", DOT[w.severity])} aria-label={w.severity} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="num text-[11px] text-ink-muted">{w.code}</span>
            {w.location.slot ? <span className="num text-[11px] text-ink-faint">{w.location.slot}</span> : null}
            {w.state === "new" ? <span className="size-1.5 rounded-full bg-ink" aria-label="new" /> : null}
          </span>
          <span className="block text-[12px] leading-snug">{w.message}</span>
          {w.fix ? <span className="block text-[11px] text-ink-faint">{w.fix.description}</span> : null}
        </span>
      </button>
      {w.source !== "comment" ? (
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
  const order = state.manifest.map((m) => m.id);
  const groups = order.map((id) => [id, (model.bySlide[id] ?? []).filter(active)] as const).filter(([, ws]) => ws.length);
  return (
    <div>
      {groups.length === 0 ? <p className="py-3 text-[12px] text-ink-muted">No warnings. Text fits every slot and every figure is drawn.</p> : null}
      {groups.map(([id, ws]) => (
        <ul key={id} className="-mx-2 py-2">{ws.map((w) => <Row key={w.id} w={w} store={store} model={model} />)}</ul>
      ))}
    </div>
  );
}
