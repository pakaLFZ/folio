/**
 * "Clear all" at the right end of a column header, and the popover that asks
 * before it clears. Nothing is deleted: drafts move to the drafts archive, task
 * cards are resolved into Done, and Done cards leave the board while staying
 * archived and searchable. One request clears exactly the cards shown.
 */
import { Popover } from "radix-ui";
import { useState } from "react";
import type { InboxRow, InboxView } from "@folio/core";
import { call } from "../api";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";

interface ClearWording {
  tip: string;
  says: string;
  confirm: string;
}

const RESOLVE: ClearWording = { tip: "Resolve every card here; they move to Done", says: "Each comment is resolved and moves to Done, where it can be reopened.", confirm: "Resolve all" };

const WORDING: Record<InboxView, ClearWording> = {
  drafts: { tip: "Discard every draft to the drafts archive", says: "The drafts move to the drafts archive, as Discard draft does. Nothing is deleted.", confirm: "Discard drafts" },
  queue: RESOLVE,
  progress: RESOLVE,
  review: RESOLVE,
  held: RESOLVE,
  done: { tip: "Take every card off the board; they stay archived and searchable", says: "They leave the board but stay in the archive, and comment search still finds them.", confirm: "Clear" },
};

/** Send one clear for the cards shown in a column. */
function clearCards(column: InboxView, rows: InboxRow[]): Promise<unknown> {
  return call("api/inbox/clear", { method: "POST", json: { column, cards: rows.map((r) => ({ deck: r.deck, id: r.id })) } });
}

/**
 * The button and its confirmation.
 *
 * @param props.view - the column.
 * @param props.title - its name, as the header shows it.
 * @param props.rows - the cards the column shows; only these are cleared.
 */
export function ClearColumn({ view, title, rows }: { view: InboxView; title: string; rows: InboxRow[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [shown, setShown] = useState<InboxRow[]>([]);
  const words = WORDING[view];
  const onOpen = (next: boolean) => (setOpen(next), setRefused(null), next && setShown(rows));
  const confirm = () => {
    setBusy(true);
    clearCards(view, shown).then(() => setOpen(false), (e: Error) => setRefused(e.message)).finally(() => setBusy(false));
  };
  const n = shown.length;
  return (
    <Popover.Root open={open} onOpenChange={onOpen}>
      <Tip label={words.tip}>
        <Popover.Trigger asChild>
          <button type="button" className="-my-1 ml-auto h-6 rounded-chip px-1.5 text-[11px] font-normal text-ink-faint transition-colors duration-[120ms] hover:bg-whisper hover:text-ink data-[state=open]:bg-whisper data-[state=open]:text-ink">Clear all</button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} aria-label={`Clear ${title}`} className="glass z-[30] w-64 rounded-menu p-3 outline-none">
          <p className="text-[13px] font-medium">Clear <span className="num">{n}</span> {n === 1 ? "card" : "cards"} from {title}?</p>
          <p className="mt-1 text-[12px] leading-snug text-ink-muted">{words.says}</p>
          {refused ? <p role="alert" className="mt-1.5 text-[12px] leading-snug text-danger">{refused}</p> : null}
          <div className="mt-3 flex justify-end gap-1.5">
            <Popover.Close asChild><Button size="sm">Cancel</Button></Popover.Close>
            <Button size="sm" variant="solid" disabled={busy} onClick={confirm}>{words.confirm}</Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
