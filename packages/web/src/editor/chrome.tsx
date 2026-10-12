/**
 * The editor's corner controls, as cavitas places them: each pane's toggle is
 * one fixed element over the pane's header, glass only while the pane is
 * shut, so opening or closing moves and resizes no button. The mode pill
 * stands one gutter past the rail's toggles, or past the rail while it is open.
 * The Every deck link joins the rail toggle only when the workspace asks for it
 * (`[editor] show_deck_list = true` in folio.toml).
 */
import { Eye, LayoutGrid, PanelLeft, PanelRight, Pen } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { at, boot } from "../boot";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import type { DeckState, DeckStore } from "./deckState";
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
const showDeckList = boot.editor?.showDeckList === true;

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

/** The rail's toggle over the rail's header, after Every deck when the workspace shows it. */
export function RailToggles({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const material = open ? "corner-fill" : "glass";
  return (
    <div className="corner-row corner-left" data-chrome="rail-toggles">
      {showDeckList ? (
        <Tip label="Every deck">
          <Button asChild size="corner" className={material} aria-label="Every deck"><a href={at("")}><LayoutGrid /></a></Button>
        </Tip>
      ) : null}
      <Tip label={open ? "Hide slides" : "Show slides"} side="right">
        <Button size="corner" className={material} onClick={onToggle} aria-label="Toggle slides" aria-expanded={open}><PanelLeft /></Button>
      </Tip>
    </div>
  );
}

/**
 * The panel's toggle: outside the panel header's icon well, on its own, the
 * mirror of the rail toggle's standing directly on its pane.
 */
export function PanelToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="corner-row corner-right-toggle" data-open={open} data-chrome="panel-toggle">
      <Tip label={open ? "Hide panel" : "Show panel"} side="left">
        <Button size="corner" className={open ? "corner-fill bg-raised shadow-[var(--control-shadow)]" : "glass"} onClick={onToggle} aria-label="Toggle panel" aria-expanded={open}><PanelRight /></Button>
      </Tip>
    </div>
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
          "num glass ml-[var(--gutter)] h-[var(--corner-btn)] rounded-pane px-2 text-[12px] text-ink-muted transition-opacity duration-200 motion-reduce:transition-none hover:text-ink",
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

/** Edit (text and comments) and View, then `children` (the Insert shape group), with the zoom chip beside them once zoomed. */
export function ModePill({ store, state, railOpen, zoom, children }: { store: DeckStore; state: DeckState; railOpen: boolean; zoom: Zoom; children?: ReactNode }) {
  const [hover, setHover] = useState(false);
  return (
    <div className="mode-pill flex" data-chrome="mode" data-rail={railOpen ? "open" : "shut"} data-deck-list={showDeckList || undefined} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <Segmented label="Mode" itemClassName="h-[var(--corner-hit)] rounded-chip px-3" value={state.mode} onChange={(mode) => store.set((s) => ({ ...s, mode }))} options={[
        { value: "edit", label: <><Pen /><span className="hidden md:inline">Edit</span></>, name: "Edit", title: "Type into text slots and comment on the slide" },
        { value: "view", label: <><Eye /><span className="hidden md:inline">View</span></>, name: "View", title: "Look without changing anything" },
      ]} />
      {children}
      {zoom.zoom !== 1 ? <ZoomChip zoom={zoom} hover={hover} /> : null}
    </div>
  );
}
