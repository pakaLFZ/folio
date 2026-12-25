/**
 * The landing page's deck list, kept current without a reload
 * (spec/chrome/landing.md, "Live list"). The last list of this server shows at
 * once from the cache; then `api/decks?archived=1` and `api/folders` are read
 * together, and the workspace channel's `deck.added`, `deck.changed` and
 * `deck.removed` change the list in place, whoever made the change. The list
 * is read again on every (re)connection of the stream and on `resync`, every
 * 30 s while the page is visible, when the window comes back, and on the
 * Refresh button; one read at a time (`deckSync.ts`).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "../api";
import { boot } from "../boot";
import { onStatus, subscribe } from "../stream/client";
import { browserStore, cacheKey, readCache, writeCache } from "./deckCache";
import { applyDeckEvent } from "./deckEvents";
import type { DeckRow } from "./DeckRows";
import { DeckSync, type DeckList, type ListChange } from "./deckSync";
import { startSyncTriggers } from "./syncTriggers";

const CHANNEL = "workspace";

export interface LiveDecks {
  /** Every deck, archived ones included; null until the cache or the first read. */
  decks: DeckRow[] | null;
  /** Apply a change the page made itself (archive, move); kept over a read in flight. */
  changeDecks: (change: ListChange) => void;
  error: string | null;
  setError: (e: string | null) => void;
  folders: string[];
  /** Read the folder names alone, after the page's own create-folder and move actions. */
  refreshFolders: () => void;
  /** Read the whole list now (the Refresh button). */
  refresh: () => void;
  /** Whether a Refresh click's read is waiting or running. */
  refreshing: boolean;
}

interface SyncOutputs {
  onList: (list: DeckList) => void;
  onError: (message: string) => void;
  onBusy: (busy: boolean) => void;
  onEvent: (change: ListChange) => void;
}

/** Read the decks and the folder names together; a failed folder read gives null folders. */
function readList(): Promise<DeckList> {
  const folders = call<{ folders: { name: string }[] }>("api/folders").then((r) => r.folders.map((f) => f.name), () => null);
  return Promise.all([call<{ decks: DeckRow[] }>("api/decks?archived=1"), folders]).then(([r, names]) => ({ decks: r.decks, folders: names }));
}

/**
 * Run the reads and follow the stream while mounted.
 *
 * @param out - where answers, errors, the click's busy state and stream changes go (stable callbacks).
 * @returns `refresh` for the button and `note` for changes the page makes itself.
 */
function useDeckSync({ onList, onError, onBusy, onEvent }: SyncOutputs) {
  const sync = useRef<DeckSync | null>(null);
  useEffect(() => {
    const s = new DeckSync({ read: readList, onList, onError, onBusy });
    sync.current = s;
    s.refresh();
    const offStatus = onStatus((connected) => connected && s.refresh());
    const offStream = subscribe([CHANNEL], (m) => {
      // An offline list is put together from the copies and the host's last list, which a row from the copies' own server does not know.
      if (m.type === "resync" || boot.source?.kind === "offline") return s.refresh();
      const change: ListChange = (decks) => applyDeckEvent(decks, m);
      s.note(change);
      onEvent(change);
    });
    const offTriggers = startSyncTriggers(() => s.refresh(), window, document);
    return () => {
      s.stop();
      offStatus();
      offStream();
      offTriggers();
      sync.current = null;
    };
  }, [onList, onError, onBusy, onEvent]);
  const refresh = useCallback(() => sync.current?.refresh(true), []);
  const note = useCallback((change: ListChange) => sync.current?.note(change), []);
  return { refresh, note };
}

/**
 * The live deck list with its folder names, error and Refresh state.
 *
 * @returns see `LiveDecks`.
 */
export function useLiveDecks(): LiveDecks {
  const key = cacheKey(location.origin, boot.root, boot.source?.id);
  const [cached] = useState(() => readCache(browserStore(), key));
  const [decks, setDecks] = useState<DeckRow[] | null>(cached?.decks ?? null);
  const [folders, setFolders] = useState<string[]>(cached?.folders ?? []);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const onList = useCallback((list: DeckList) => {
    setDecks(list.decks);
    if (list.folders) setFolders(list.folders);
    setError(null);
  }, []);
  const onEvent = useCallback((change: ListChange) => setDecks((all) => (all ? change(all) : all)), []);
  const { refresh, note } = useDeckSync({ onList, onError: setError, onBusy: setRefreshing, onEvent });
  useEffect(() => {
    if (decks) writeCache(browserStore(), key, { decks, folders });
  }, [key, decks, folders]);
  const changeDecks = useCallback((change: ListChange) => (note(change), onEvent(change)), [note, onEvent]);
  const refreshFolders = useCallback(() => {
    void call<{ folders: { name: string }[] }>("api/folders").then((r) => setFolders(r.folders.map((f) => f.name)), () => {});
  }, []);
  return { decks, changeDecks, error, setError, folders, refreshFolders, refresh, refreshing };
}
