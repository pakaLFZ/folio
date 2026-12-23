/**
 * The deck list's sort control, after paperbank's: one icon button whose menu
 * lists what to rank by, then the two directions, the chosen ones ticked
 * (spec/chrome/landing.md, "Sort").
 */
import { ArrowDownUp, Check } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { Button } from "../ui/button";
import { Tip } from "../ui/tooltip";
import type { Sort, SortBy } from "./deckSort";

const NAMES: Record<SortBy, string> = { edited: "Last edited", opened: "Last opened", created: "Date created", name: "Name" };
const DATE_ORDERS = ["Newest first", "Oldest first"] as const;
const NAME_ORDERS = ["A to Z", "Z to A"] as const;

/** One ticked-when-chosen row of the menu. */
function Row({ value, label }: { value: string; label: string }) {
  return (
    <M.RadioItem value={value} className="flex h-8 cursor-default select-none items-center gap-2 rounded-control px-2 text-[13px] outline-none data-[highlighted]:bg-whisper [&_svg]:size-4 [&_svg]:shrink-0">
      <span className="flex-1">{label}</span>
      <M.ItemIndicator><Check aria-hidden /></M.ItemIndicator>
    </M.RadioItem>
  );
}

/**
 * The icon button and its menu. Choosing another ranking starts it in its
 * first direction: newest first, or A to Z.
 *
 * @param props.sort - the order in force.
 * @param props.onSort - called with the chosen order.
 */
export function SortMenu({ sort, onSort }: { sort: Sort; onSort: (sort: Sort) => void }) {
  const orders = sort.by === "name" ? NAME_ORDERS : DATE_ORDERS;
  const chooseBy = (by: string) => by !== sort.by && onSort({ by: by as SortBy, reverse: false });
  return (
    <M.Root modal={false}>
      <Tip label="Sort">
        <M.Trigger asChild>
          <Button size="icon" aria-label={`Sort: ${NAMES[sort.by]}, ${orders[sort.reverse ? 1 : 0]}`} className="shrink-0 text-ink-muted hover:text-ink aria-expanded:bg-whisper aria-expanded:text-ink"><ArrowDownUp aria-hidden /></Button>
        </M.Trigger>
      </Tip>
      <M.Portal>
        <M.Content align="end" sideOffset={6} collisionPadding={12} aria-label="Sort" className="glass z-[30] min-w-[200px] rounded-menu p-1 text-ink outline-none">
          <M.RadioGroup value={sort.by} onValueChange={chooseBy} aria-label="Sort by">
            {(Object.keys(NAMES) as SortBy[]).map((by) => <Row key={by} value={by} label={NAMES[by]} />)}
          </M.RadioGroup>
          <M.Separator className="mx-2 my-1 h-px bg-line-soft" />
          <M.RadioGroup value={sort.reverse ? "reverse" : "forward"} onValueChange={(way) => onSort({ by: sort.by, reverse: way === "reverse" })} aria-label="Order">
            <Row value="forward" label={orders[0]} />
            <Row value="reverse" label={orders[1]} />
          </M.RadioGroup>
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
