/**
 * The board's settings: an icon button at the end of the top bar that opens a
 * glass popover of setting rows. "Show Done column" is kept per browser and in
 * the URL as `done=hidden`.
 */
import { SlidersHorizontal } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "../ui/button";
import { SettingsList, Toggle, type SettingsRow } from "../ui/settings";

const DONE_KEY = "folio.board.showDone";

/** Whether this browser last chose to show the Done column; shown when unknown. */
export function storedDoneShown(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) !== "0";
  } catch {
    return true;
  }
}

/** Keep this browser's choice for the Done column. */
export function storeDoneShown(shown: boolean) {
  try {
    localStorage.setItem(DONE_KEY, shown ? "1" : "0");
  } catch {
    return;
  }
}

/**
 * The settings button and its popover.
 *
 * @param props.doneShown - whether the Done column is shown.
 * @param props.onDoneShown - called with the new choice.
 */
export function BoardSettings({ doneShown, onDoneShown }: { doneShown: boolean; onDoneShown: (shown: boolean) => void }) {
  const rows: SettingsRow[] = [
    { label: "Show Done column", control: (id) => <Toggle id={id} checked={doneShown} onChange={onDoneShown} /> },
  ];
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="icon" variant="outline" aria-label="Board settings"><SlidersHorizontal /></Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} aria-label="Board settings" className="glass z-[30] min-w-56 rounded-[12px] p-1 outline-none">
          <SettingsList label="Board settings" rows={rows} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * While Done is hidden, the search matches it holds, with a way to show them.
 *
 * @param props.count - the matching Done cards.
 * @param props.onShow - shows the Done column again.
 */
export function HiddenDoneMatches({ count, onShow }: { count: number; onShow: () => void }) {
  if (!count) return null;
  return (
    <p role="status" className="flex items-center gap-2 px-3 pb-2 text-[12px] text-ink-muted sm:px-4">
      <span><span className="num">{count}</span> {count === 1 ? "match is" : "matches are"} in the hidden Done column.</span>
      <Button size="sm" variant="outline" onClick={onShow}>Show Done</Button>
    </p>
  );
}
