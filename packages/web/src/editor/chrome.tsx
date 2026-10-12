/**
 * The editor's corner controls, as cavitas places them: each pane's toggle is
 * one fixed element over the pane's header, glass only while the pane is
 * shut, so opening or closing moves and resizes no button. The mode pill
 * stands one gap past the rail's toggles, or past the rail while it is open.
 */
import { LayoutGrid, MessageSquarePlus, MousePointer2, PanelRight, PencilLine, Rows3 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { at } from "../boot";
import { Button } from "../ui/button";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import type { DeckState, DeckStore } from "./deckState";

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

/** Every deck, and the rail's toggle, over the rail's header. */
export function RailToggles({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const material = open ? "" : "glass";
  return (
    <div className="corner-row corner-left" data-chrome="rail-toggles">
      <Tip label="Every deck">
        <Button asChild size="corner" className={material} aria-label="Every deck"><a href={at("")}><LayoutGrid /></a></Button>
      </Tip>
      <Tip label={open ? "Hide slides" : "Show slides"}>
        <Button size="corner" className={material} onClick={onToggle} aria-label="Toggle slides" aria-expanded={open}><Rows3 /></Button>
      </Tip>
    </div>
  );
}

/** The panel's toggle, over the panel's header after the inbox. */
export function PanelToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="corner-row corner-right" data-chrome="panel-toggle">
      <Tip label={open ? "Hide panel" : "Show panel"}>
        <Button size="corner" className={open ? "" : "glass"} onClick={onToggle} aria-label="Toggle panel" aria-expanded={open}><PanelRight /></Button>
      </Tip>
    </div>
  );
}

/** Edit, Comment and View. */
export function ModePill({ store, state, railOpen }: { store: DeckStore; state: DeckState; railOpen: boolean }) {
  return (
    <div className="mode-pill flex" data-chrome="mode" data-rail={railOpen ? "open" : "shut"}>
      <Segmented label="Mode" className="glass h-full items-center" value={state.mode} onChange={(mode) => store.set((s) => ({ ...s, mode }))} options={[
        { value: "edit", label: <><PencilLine /><span className="hidden md:inline">Edit</span></>, title: "Type into any text slot" },
        { value: "comment", label: <><MessageSquarePlus /><span className="hidden md:inline">Comment</span></>, title: "Select a region or draw, then write a comment" },
        { value: "view", label: <><MousePointer2 /><span className="hidden md:inline">View</span></>, title: "Look without changing anything" },
      ]} />
    </div>
  );
}
