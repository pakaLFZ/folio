/**
 * The deck row's Move control: a small ghost icon (as the Archive button) that
 * opens a popover of the workspace's folders plus "No folder"; choosing one
 * posts the deck's move and the list regroups in place. The click never
 * follows the row's link.
 */
import { FolderInput } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { call } from "../api";
import { RadioGroup, RadioItem } from "../ui/choice";
import { Tip } from "../ui/tooltip";
import type { DeckRow } from "./DeckRows";

const TRIGGER = "-my-1.5 flex size-7 shrink-0 items-center justify-center rounded-chip text-ink-muted opacity-0 transition-[opacity,background-color,color] duration-[120ms] hover:bg-line-soft hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [&_svg]:size-3.5";

/**
 * The button and its folder picker.
 *
 * @param props.deck - the deck row.
 * @param props.folders - the folder names to choose from.
 * @param props.onMove - called with the deck and its new folder after the move.
 */
export function MoveDeck({ deck, folders, onMove }: { deck: DeckRow; folders: string[]; onMove: (deck: DeckRow, folder: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const toggle = () => (setOpen((o) => !o), setRefused(null));
  const choose = (folder: string | null) => {
    setRefused(null);
    call<{ folder: string | null }>(`api/decks/${deck.token}/move`, { method: "POST", json: { folder } }).then(
      (r) => (setOpen(false), onMove(deck, r.folder)),
      (e: Error) => setRefused(e.message),
    );
  };
  return (
    <Popover.Root open={open} onOpenChange={(next) => (setOpen(next), setRefused(null))}>
      <Tip label="Move to folder">
        <Popover.Trigger asChild>
          <button type="button" aria-label={`Move ${deck.title} to a folder`} onClick={(e) => (e.preventDefault(), e.stopPropagation(), toggle())} className={TRIGGER}><FolderInput aria-hidden /></button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} aria-label={`Move ${deck.title}`} className="glass z-[30] w-60 rounded-menu p-2 outline-none">
          {refused ? <p role="alert" className="mb-2 px-2 text-[12px] leading-snug text-danger">{refused}</p> : null}
          <RadioGroup aria-label="Folder" value={deck.folder ?? ""} onValueChange={(v) => choose(v === "" ? null : v)} className="max-h-56 overflow-y-auto">
            <RadioItem value="">No folder</RadioItem>
            {folders.map((p) => <RadioItem key={p} value={p}>{p}</RadioItem>)}
          </RadioGroup>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
