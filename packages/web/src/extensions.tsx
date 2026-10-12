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
import { useEffect, useState } from "react";
import { call } from "./api";
import { CommentsTab } from "./comments/CommentsTab";
import { InboxWalk, inboxOrigin } from "./inbox/InboxWalk";
import { useFollowNotifications } from "./inbox/notify";
import { CommentBubble } from "./comments/CommentBubble";
import { CommentToolbar } from "./comments/CommentToolbar";
import { Sketch } from "./comments/Sketch";
import { useComments } from "./comments/useComments";
import { subscribe } from "./stream/client";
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
  const comments = useComments(store);
  const unread = useUnread();
  const [origin] = useState(inboxOrigin);
  useArrival(store, comments.focus);
  useFollowNotifications();
  const count = warnings.totals.error + warnings.totals.warning;
  const jobs = (queue?.running.length ?? 0) + (queue?.queued.length ?? 0);
  const open = comments.comments.filter((c) => c.status !== "resolved").length;
  return {
    figure,
    unread,
    overlay: pack ? <Sketch model={comments} state={state} pack={pack} /> : null,
    chrome: (
      <>
        <CommentToolbar model={comments} state={state} />
        {pack ? <CommentBubble model={comments} state={state} pack={pack} /> : null}
        {origin ? <div className="pointer-events-none fixed inset-x-0 top-14 z-[20] flex justify-center px-3"><InboxWalk origin={origin} current={comments.focus ?? comments.draft?.id ?? null} /></div> : null}
      </>
    ),
    focusTab: comments.focus ? `comments:${comments.focus}` : state.mode === "comment" ? "comments:mode" : null,
    totals: warnings.totals,
    warned: warnings.warned,
    tabs: [
      { value: "warnings", label: "Warnings", icon: TAB_ICONS.warnings, count, body: <WarningsTab store={store} state={state} model={warnings} /> },
      ...(pack ? [{ value: "comments", label: "Comments", icon: TAB_ICONS.comments, count: open, body: <CommentsTab store={store} state={state} pack={pack} model={comments} /> }] : []),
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

/**
 * The user's unread comment messages across the workspace, kept current.
 *
 * @returns the count shown on the inbox button.
 */
function useUnread(): number {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const load = () => void call<{ unread: number }>("api/inbox?view=open").then((r) => setUnread(r.unread), () => {});
    load();
    return subscribe(["*"], (m) => (m.type === "comment" ? load() : undefined));
  }, []);
  return unread;
}

/**
 * Arriving from a comment link puts the editor in comment mode on its slide.
 *
 * @param focus - the comment id from the URL, if any.
 */
function useArrival(store: DeckStore, focus: string | null): void {
  const [arrival] = useState(focus);
  useEffect(() => {
    if (arrival) store.set((s) => ({ ...s, mode: "comment" }));
  }, [arrival, store]);
}
