/**
 * The panel: one pane of glass on the right. Header with the deck, its live
 * connection and the warning totals; tabs at the foot.
 */
import { Inbox, Layers, MessageSquare, TriangleAlert, ListOrdered } from "lucide-react";
import type { ReactNode } from "react";
import { at } from "../boot";
import { cn } from "../ui/cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Tip } from "../ui/tooltip";
import type { DeckState } from "./deckState";

export interface Totals {
  error: number;
  warning: number;
  note: number;
}

export interface PanelTab {
  value: string;
  label: string;
  icon: ReactNode;
  count?: number;
  body: ReactNode;
}

export const TAB_ICONS = { slide: <Layers />, warnings: <TriangleAlert />, comments: <MessageSquare />, queue: <ListOrdered /> };

/** The totals in the order errors, warnings, notes. */
function TotalsLine({ totals }: { totals: Totals }) {
  return (
    <span className="num flex items-center gap-2 text-[11px]">
      <span className={totals.error ? "text-danger" : "text-ink-faint"}>{totals.error} err</span>
      <span className={totals.warning ? "text-caution" : "text-ink-faint"}>{totals.warning} warn</span>
      <span className="text-ink-faint">{totals.note} note</span>
    </span>
  );
}

/**
 * The panel.
 *
 * @param props.tabs - the tabs to show.
 * @param props.tab - the open tab; `onTab` switches it.
 * @param props.unread - unread inbox count for the header.
 */
export function Panel({ state, totals, tabs, tab, onTab, unread, className }: { state: DeckState; totals: Totals; tabs: PanelTab[]; tab: string; onTab: (t: string) => void; unread: number; className?: string }) {
  return (
    <aside aria-label="Deck panel" className={cn("glass flex flex-col overflow-hidden rounded-[24px]", className)}>
      <header className="flex items-center gap-2 px-[var(--panel-pad)] pb-1 pt-[var(--panel-pad)]">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[13px] font-medium">{state.title}</h1>
          <div className="flex items-center gap-2">
            <Tip label={state.connected ? "Live: edits from every worker appear as they are written" : "Reconnecting; edits made meanwhile will arrive"}>
              <span className={cn("size-1.5 rounded-full", state.connected ? "bg-ink" : "bg-ink-faint animate-pulse")} aria-label={state.connected ? "live" : "reconnecting"} />
            </Tip>
            <TotalsLine totals={totals} />
          </div>
        </div>
        <Tip label="Comment inbox, every deck">
          <a href={at("inbox")} className="relative flex size-8 items-center justify-center rounded-full hover:bg-whisper [&_svg]:size-4" aria-label={`Inbox, ${unread} unread`}>
            <Inbox />
            {unread ? <span className="num absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 text-white">{unread}</span> : null}
          </a>
        </Tip>
      </header>
      <Tabs value={tab} onValueChange={onTab} className="flex min-h-0 flex-1 flex-col">
        {tabs.map((t) => (
          <TabsContent key={t.value} value={t.value} className="scroll-stable min-h-0 flex-1 pb-[var(--panel-pad)] pl-[var(--panel-pad)] pr-[calc(var(--panel-pad)-var(--scrollbar-w))] outline-none">
            {t.body}
          </TabsContent>
        ))}
        <TabsList className="m-2 mt-0">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value} aria-label={t.label} title={t.label} className="group [&_svg]:size-3.5">
              {t.icon}
              <span className="hidden group-data-[state=active]:inline">{t.label}</span>
              {t.count ? <span className="num text-[10px] text-ink-faint">{t.count}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </aside>
  );
}
