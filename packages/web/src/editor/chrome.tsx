/**
 * The editor's floating controls, drawn over the scene like the sketch
 * toolbar at its foot, so no pane gives up a header row to them
 * (spec/chrome/style.md, 2026-12-13). The top-left pill holds the rail
 * toggle, Home and Copy, one gutter right of the window or of the open rail,
 * with the text tools and the zoom chip after it; the top-right pill (Panel.tsx)
 * mirrors it. The mode is a selector at the top of the panel.
 */
import { Check, ChevronDown, Copy, Eye, House, MessageSquareText, PanelLeft, PanelRight, Pen } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { at, boot } from "../boot";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Tip } from "../ui/tooltip";
import type { EditorMode, DeckState, DeckStore } from "./deckState";
import type { Zoom } from "./useZoom";

/**
 * Where a pane stands: in place when open, off-screen and hidden when shut,
 * kept mounted either way.
 *
 * @param away - the transform that takes the shut pane off-screen.
 */
export function paneStyle(open: boolean, away: string): CSSProperties {
  return { transform: open ? "none" : away, visibility: open ? "visible" : "hidden" };
}

const RAIL_KEY = "folio.rail";

/** The rail's state as this browser last chose it; shut when nothing is stored. */
function storedRail(): boolean {
  try {
    return localStorage.getItem(RAIL_KEY) === "open";
  } catch {
    return false;
  }
}

/**
 * Whether the rail is open: one slide in focus unless this browser chose the rail.
 *
 * @returns the state and a setter that remembers the choice.
 */
export function useRailOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(storedRail);
  const choose = (next: boolean) => {
    setOpen(next);
    try {
      localStorage.setItem(RAIL_KEY, next ? "open" : "shut");
    } catch {
      return;
    }
  };
  return [open, choose];
}

/** How long the Copy button's icon shows Check before it reverts to Copy. */
const COPY_FLASH_MS = 1200;

/**
 * Copy text to the clipboard: the async API where it exists, else a hidden
 * textarea and the legacy command (non-secure http has no `navigator.clipboard`).
 */
async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      /* fall through to the textarea fallback */
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.append(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

/**
 * What the Copy button puts on the clipboard: the deck's folder relative to
 * the workspace root (the argument every `folio` CLI command takes,
 * `openDeck` in `packages/cli/src/deckcmds.ts`), then the page in view by
 * its position and its slide id, e.g. `decks/example page 2 (s002)`.
 */
export function deckPageText(dir: string, state: Pick<DeckState, "manifest" | "current">): string {
  const index = state.manifest.findIndex((m) => m.id === state.current);
  return index < 0 ? dir : `${dir} page ${index + 1} (${state.current})`;
}

/** Copies the deck and the page in view; the icon turns into a check for `COPY_FLASH_MS`, and the notice names what was copied. */
function CopyDeckPageButton({ store, state }: { store: DeckStore; state: DeckState }) {
  const [copied, setCopied] = useState(false);
  const run = async () => {
    const dir = boot.deck?.dir;
    if (!dir) return;
    const text = deckPageText(dir, state);
    await copyText(text);
    setCopied(true);
    store.notify(`Copied ${text}`, "ok");
    setTimeout(() => setCopied(false), COPY_FLASH_MS);
  };
  return (
    <Tip label="Copy deck and page" side="bottom">
      <Button size="corner" className="hover:bg-whisper" onClick={run} aria-label="Copy deck and page">{copied ? <Check /> : <Copy />}</Button>
    </Tip>
  );
}

/** The floating pill the corner buttons sit in while their pane is shut: matte glass, no grey well, no edge line. */
export const FLOAT_PILL = "matte pointer-events-auto flex flex-none items-center gap-0.5 rounded-control p-0.5";

/** The same row laid on an open pane's header: no glass of its own, the buttons straight on the pane's. */
export const ON_PANE = "pointer-events-auto flex flex-none items-center gap-0.5 rounded-control p-0.5";

/** The rail's toggle, then the Home button to the deck list, then Copy deck and page, in one floating pill. */
function RailToggles({ store, state, open, onToggle }: { store: DeckStore; state: DeckState; open: boolean; onToggle: () => void }) {
  return (
    <div className={cn("corner-row corner-left", open ? ON_PANE : FLOAT_PILL)} data-chrome="rail-toggles">
      <Button size="corner" className={cn("hover:bg-whisper", open && "bg-raised")} onClick={onToggle} aria-label="Toggle slides" aria-expanded={open}><PanelLeft /></Button>
      <Tip label="All decks" side="bottom">
        <Button asChild size="corner" className="hover:bg-whisper" aria-label="All decks"><a href={at("")}><House /></a></Button>
      </Tip>
      <CopyDeckPageButton store={store} state={state} />
    </div>
  );
}

/** The panel's toggle, last in the top-right pill. */
export function PanelToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Button size="corner" data-chrome="panel-toggle" data-open={open} className={cn("hover:bg-whisper", open && "bg-raised")} onClick={onToggle} aria-label="Toggle panel" aria-expanded={open}><PanelRight /></Button>
  );
}

/** How long the zoom chip stays after the last zoom change, before it fades. */
const ZOOM_LINGER_MS = 1500;

/**
 * The zoom chip: the zoom percentage, one gutter right of the mode switch, on
 * the switch's own centre line. Mounted only while zoomed (never at fit, with
 * no fade back to it); shown while zooming and for ZOOM_LINGER_MS after that,
 * or while the row is hovered, then fades out over 200ms.
 */
function ZoomChip({ zoom, hover }: { zoom: Zoom; hover: boolean }) {
  const [recent, setRecent] = useState(true);
  useEffect(() => {
    setRecent(true);
    const t = setTimeout(() => setRecent(false), ZOOM_LINGER_MS);
    return () => clearTimeout(t);
  }, [zoom.zoom]);
  const visible = recent || hover;
  const percent = Math.round(zoom.zoom * 100);
  return (
    <Tip label="Back to fit (0)" side="bottom">
      <Button
        size="sm"
        data-chrome="zoom"
        className={cn(
          "num glass h-[var(--corner-btn)] rounded-pane px-2 text-[12px] text-ink-muted transition-opacity duration-200 motion-reduce:transition-none hover:text-ink",
          visible ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={zoom.reset}
        aria-label={`Zoom ${percent}%, back to fit`}
      >
        {percent}%
      </Button>
    </Tip>
  );
}

/**
 * The top-left pill, then, one gutter right of it or of the open rail, the
 * tool's toolbar (`tools`) with the zoom chip after it once zoomed.
 */
export function TopRow({ store, state, railOpen, onRail, zoom, tools }: { store: DeckStore; state: DeckState; railOpen: boolean; onRail: () => void; zoom: Zoom; tools?: ReactNode }) {
  const [hover, setHover] = useState(false);
  return (
    <>
      <RailToggles store={store} state={state} open={railOpen} onToggle={onRail} />
      <div className="mode-pill flex gap-[var(--gutter)]" data-chrome="mode" data-rail={railOpen ? "open" : "shut"} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        {tools}
        {zoom.zoom !== 1 ? <ZoomChip zoom={zoom} hover={hover} /> : null}
      </div>
    </>
  );
}

const MODES: { value: EditorMode; label: string; icon: ReactNode; about: string }[] = [
  { value: "edit", label: "Edit", icon: <Pen />, about: "Type into text slots and comment on the slide" },
  { value: "view", label: "View", icon: <Eye />, about: "Look without changing anything" },
  { value: "review", label: "Review", icon: <MessageSquareText />, about: "Read every agent's review and jump to the pages they cite" },
];

/** Edit, View or Review (agents' reviews, `spec/comments/reviews.md`): one selector at the top of the panel. */
export function ModeSelect({ store, state }: { store: DeckStore; state: DeckState }) {
  const current = MODES.find((m) => m.value === state.mode) ?? MODES[0]!;
  return (
    <M.Root modal={false}>
      <M.Trigger data-chrome="mode-select" data-mode={state.mode} aria-label={`Mode: ${current.label}`} className="flex h-[var(--corner-hit)] min-w-0 items-center gap-1.5 rounded-chip pl-2 pr-1.5 text-[13px] font-medium text-ink transition-colors duration-[120ms] hover:bg-whisper data-[state=open]:bg-whisper [&_svg]:size-4 [&_svg]:shrink-0">
        {current.icon}
        <span className="truncate text-left">{current.label}</span>
        <ChevronDown aria-hidden className="size-3.5! text-ink-faint transition-transform duration-[120ms] in-data-[state=open]:rotate-180 motion-reduce:transition-none" />
      </M.Trigger>
      <M.Portal>
        <M.Content align="start" sideOffset={6} collisionPadding={12} aria-label="Mode" className="glass z-[30] w-64 rounded-menu p-1.5 text-ink outline-none">
          <M.RadioGroup value={state.mode} onValueChange={(mode) => store.set((s) => ({ ...s, mode: mode as EditorMode }))}>
            {MODES.map((m) => (
              <M.RadioItem key={m.value} value={m.value} textValue={m.label} className="flex cursor-default select-none items-start gap-2 rounded-control px-2 py-1.5 outline-none data-[highlighted]:bg-whisper [&_svg]:size-4 [&_svg]:shrink-0">
                <span className="mt-0.5 flex">{m.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px]">{m.label}</span>
                  <span className="block text-[11px] text-ink-faint">{m.about}</span>
                </span>
                <M.ItemIndicator className="mt-0.5 flex"><Check aria-hidden /></M.ItemIndicator>
              </M.RadioItem>
            ))}
          </M.RadioGroup>
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
