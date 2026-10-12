/**
 * The services that plug into the editor and the print page.
 */
import type { Pack } from "@folio/core";
import type { DeckStore } from "./editor/deckState";
import { useDeck } from "./editor/deckState";
import type { EditorExtensions } from "./editor/DeckEditor";
import { TAB_ICONS } from "./editor/Panel";
import type { FigureResolver } from "./editor/slideEnv";
import { hookResolver, useHookStates, useHooks } from "./hooks/useHooks";
import { QueueTab, useQueue } from "./hooks/QueueTab";
import { boot } from "./boot";
import { useWarnings } from "./warnings/useWarnings";
import { WarningsTab } from "./warnings/WarningsTab";

/**
 * The editor extensions in use, as a hook over the live deck.
 *
 * @param store - the deck store.
 * @param pack - the deck's pack.
 * @returns tabs, totals, marks and resolvers.
 */
export function useEditorExtensions(store: DeckStore, pack: Pack | null): EditorExtensions {
  const state = useDeck(store);
  const warnings = useWarnings(store);
  const figure = useHooks(store);
  const queue = useQueue();
  void pack;
  const count = warnings.totals.error + warnings.totals.warning;
  const jobs = (queue?.running.length ?? 0) + (queue?.queued.length ?? 0);
  return {
    figure,
    totals: warnings.totals,
    warned: warnings.warned,
    tabs: [
      { value: "warnings", label: "Warnings", icon: TAB_ICONS.warnings, count, body: <WarningsTab store={store} state={state} model={warnings} /> },
      { value: "queue", label: "Queue", icon: TAB_ICONS.queue, count: jobs, body: <QueueTab snap={queue} /> },
    ],
  };
}

/**
 * Figure resolution for the print page.
 *
 * @returns a resolver, or null while hook states load.
 */
export function usePrintFigure(): FigureResolver | null {
  const token = boot.deck!.token;
  const states = useHookStates(token, false);
  return states ? hookResolver(token, states) : null;
}
