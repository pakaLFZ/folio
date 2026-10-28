/**
 * The deck row's Move control: a small ghost icon (as the Archive button) that
 * opens a popover of the workspace's projects plus "No project"; choosing one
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
 * The button and its project picker.
 *
 * @param props.deck - the deck row.
 * @param props.projects - the project names to choose from.
 * @param props.onMove - called with the deck and its new project after the move.
 */
export function MoveDeck({ deck, projects, onMove }: { deck: DeckRow; projects: string[]; onMove: (deck: DeckRow, project: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const toggle = () => (setOpen((o) => !o), setRefused(null));
  const choose = (project: string | null) => {
    setRefused(null);
    call<{ project: string | null }>(`api/decks/${deck.token}/move`, { method: "POST", json: { project } }).then(
      (r) => (setOpen(false), onMove(deck, r.project)),
      (e: Error) => setRefused(e.message),
    );
  };
  return (
    <Popover.Root open={open} onOpenChange={(next) => (setOpen(next), setRefused(null))}>
      <Tip label="Move to project">
        <Popover.Trigger asChild>
          <button type="button" aria-label={`Move ${deck.title} to a project`} onClick={(e) => (e.preventDefault(), e.stopPropagation(), toggle())} className={TRIGGER}><FolderInput aria-hidden /></button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} aria-label={`Move ${deck.title}`} className="glass z-[30] w-60 rounded-menu p-2 outline-none">
          {refused ? <p role="alert" className="mb-2 px-2 text-[12px] leading-snug text-danger">{refused}</p> : null}
          <RadioGroup aria-label="Project" value={deck.project ?? ""} onValueChange={(v) => choose(v === "" ? null : v)} className="max-h-56 overflow-y-auto">
            <RadioItem value="">No project</RadioItem>
            {projects.map((p) => <RadioItem key={p} value={p}>{p}</RadioItem>)}
          </RadioGroup>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
