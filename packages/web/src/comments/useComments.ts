/**
 * Comments in the editor: the deck's comments kept live, the comment in focus,
 * and the draft being written (region, sketch, text, uploads), saved to the
 * server about a second after each change so nothing is lost.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Box, FolioComment, Mark } from "@folio/core";
import { call } from "../api";
import { whenDeckDrawn } from "../editor/openGate";
import { at, boot } from "../boot";
import { useDeck, type DeckStore } from "../editor/deckState";
import { startSyncTriggers } from "../landing/syncTriggers";
import { subscribe } from "../stream/client";
import { outbox, type QueuedComment } from "./outbox";
import { useOutgoing, withQueued } from "./useOutbox";

/** The sketch toolbar's tools: `cursor` edits text, the others draw a comment. */
export type Tool = "cursor" | "region" | "pen" | "rect" | "arrow" | "eraser";

/** The colour and thickness the next mark takes. */
export interface Ink {
  colour: string;
  width: number;
}

export interface Upload {
  id: string;
  file: string;
  name: string;
  type: string;
  bytes: number;
}

export interface DraftState {
  id: string;
  slide: string;
  slideRev: string;
  region: Box | null;
  /** Where it was started; gone once a box or a mark says where it is. */
  point?: [number, number];
  marks: Mark[];
  text: string;
  uploads: Upload[];
}

export type CommentView = FolioComment & { orphaned?: string | null; unread?: number; /** Not on the server yet. */ queued?: QueuedComment };

export interface CommentsModel {
  comments: CommentView[];
  focus: string | null;
  setFocus: (cid: string | null) => void;
  tool: Tool;
  setTool: (t: Tool) => void;
  ink: Ink;
  setInk: (ink: Ink) => void;
  /** Puts the tool down and drops what was not sent. */
  leaveTool: () => void;
  draft: DraftState | null;
  /** `own` changes the open draft wherever the deck has been scrolled to; without it another slide's draft is left for a new one here. */
  editDraft: (update: (d: DraftState) => DraftState, own?: boolean) => void;
  discardDraft: () => Promise<void>;
  send: () => Promise<void>;
  sendSlide: (slide: string, text: string, uploads: Upload[]) => Promise<void>;
  reply: (cid: string, text: string, uploads: Upload[]) => Promise<void>;
  setStatus: (cid: string, status: "open" | "resolved") => Promise<void>;
  upload: (file: File) => Promise<Upload>;
  shotUrl: (cid: string, file: string) => string;
  uploadUrl: (u: Upload) => string;
}

/**
 * Follow a deck's comments and the user's draft.
 *
 * @param store - the deck store.
 * @returns the comments model.
 */
export function useComments(store: DeckStore): CommentsModel {
  const token = useDeck(store).token;
  const comments = useCommentList(token);
  const [focus, setFocusState] = useFocus();
  const [tool, setTool] = useState<Tool>("cursor");
  const [ink, setInk] = useState<Ink>({ colour: "#cc7c5e", width: 4 });
  const known = useRef(comments);
  known.current = comments;
  /** Say something about a slide: it shows at once and is sent when the server can be reached (`outbox.ts`). */
  const say = useCallback((slide: string, d: Pick<DraftState, "region" | "point" | "marks" | "text" | "uploads"> & { id?: string }) => {
    const text = d.text.trim();
    outbox.add({ kind: "create", deck: token, slide, region: d.region, ...(d.point ? { point: d.point } : {}), marks: d.marks, text, uploads: d.uploads, ...(d.id ? { draft: d.id } : {}), known: known.current.filter((c) => c.slide === slide && c.thread[0]?.text === text).map((c) => c.id) });
  }, [token]);
  const { draft, clearDraft, editDraft } = useDraft(store, token, say);
  const outgoing = useOutgoing();
  const canvas = useDeck(store).pack?.canvas ?? boot.pack?.canvas;
  const [unread, clearUnread] = useUnread(token);
  const setFocus = useCallback(
    (cid: string | null) => {
      if (cid) clearUnread(cid);
      setFocusState(cid);
    },
    [clearUnread, setFocusState],
  );
  return useMemo(() => {
    // The draft goes first and the server is told after: one begun meanwhile is another draft, which no late answer may take away.
    const discardDraft = async () => {
      clearDraft();
      if (draft) await call(`${token}/drafts/${draft.id}/discard`, { method: "POST", json: {} }).catch(() => {});
    };
    const leaveTool = () => {
      setTool("cursor");
      if (draft) void discardDraft();
    };
    const send = async () => {
      if (!draft || !canSend(draft)) return;
      clearDraft();
      say(draft.slide, draft);
    };
    /** The tab's own bar says something about the slide; a box or marks drawn on it go along. */
    const sendSlide = async (slide: string, text: string, uploads: Upload[]) => {
      const drawn = draft?.slide === slide && !draft.text.trim() ? draft : null;
      if (drawn) clearDraft();
      say(slide, { region: null, marks: [], ...drawn, text, uploads: [...(drawn?.uploads ?? []), ...uploads] });
    };
    const reply = async (cid: string, text: string, uploads: Upload[]) => outbox.add({ kind: "reply", deck: token, cid, text: text.trim(), uploads, from: known.current.find((c) => c.id === cid)?.thread.length ?? 0 });
    const setStatus = async (cid: string, status: "open" | "resolved") => {
      outbox.add({ kind: "status", deck: token, cid, status });
      if (status === "resolved" && focus === cid) setFocus(null);
      store.notify(status === "resolved" ? "Resolved and moved to the archive" : "Reopened");
    };
    const upload = (file: File) => uploadFile(token, file);
    const shotUrl = (cid: string, file: string) => at(`${token}/comments/${cid}/${file}`);
    const uploadUrl = (u: Upload) => at(`${token}/uploads/${u.file}`);
    const views = withQueued(comments, outgoing, token, canvas ?? { w: 960, h: 540 }).map((c) => (unread[c.id] ? { ...c, unread: unread[c.id] } : c));
    return { comments: views, focus, setFocus, tool, setTool, ink, setInk, leaveTool, draft, editDraft, discardDraft, send, sendSlide, reply, setStatus, upload, shotUrl, uploadUrl };
  }, [comments, outgoing, canvas, focus, setFocus, tool, ink, draft, clearDraft, editDraft, say, token, store, unread]);
}

/**
 * Unread reply counts per comment, for the deck's token, kept live and
 * cleared optimistically the moment a comment is selected (the real read
 * state is recorded when its `Chat` mounts and posts `api/inbox/read`).
 *
 * @returns the counts, and a function that zeroes one locally.
 */
function useUnread(token: string): [Record<string, number>, (cid: string) => void] {
  const [unread, setUnread] = useState<Record<string, number>>({});
  useEffect(() => {
    const load = () =>
      void call<{ rows: { id: string; unread: number }[] }>(`api/inbox?scope=${encodeURIComponent(token)}`).then(
        (r) => setUnread(Object.fromEntries(r.rows.filter((x) => x.unread > 0).map((x) => [x.id, x.unread]))),
        () => {},
      );
    const stop = whenDeckDrawn(load);
    const off = subscribe([token], (m) => (m.type === "comment" || m.type === "read" || m.type === "resync" ? load() : undefined));
    return () => (stop(), off());
  }, [token]);
  const clear = useCallback((cid: string) => setUnread((u) => (u[cid] ? { ...u, [cid]: 0 } : u)), []);
  return [unread, clear];
}

/** How often the list is read again while the page is visible: a live message can be lost, and a comment may not wait for the next one. */
const REREAD_MS = 10_000;

/** A list with one comment put in: added when it is new, and never over a later state of itself. */
export function withComment(all: CommentView[], c: CommentView): CommentView[] {
  if (!all.some((x) => x.id === c.id)) return [...all, c];
  return all.map((x) => (x.id === c.id && !(x.updatedAt > c.updatedAt) ? c : x));
}

/**
 * A deck's comments, archived ones included, kept live: by the stream, by the
 * server's own answers to what was sent from here, and by a read every
 * `REREAD_MS` and when the window comes back.
 *
 * @returns the list.
 */
function useCommentList(token: string) {
  const [comments, setComments] = useState<CommentView[]>([]);
  useEffect(() => {
    let live = true;
    let reading = false;
    let changes = 0;
    const put = (c: CommentView) => ((changes += 1), setComments((prev) => withComment(prev, c)));
    /** A list read while a comment changed may be older than it: read again. */
    const read = async (): Promise<void> => {
      const before = changes;
      const { comments: next } = await call<{ comments: CommentView[] }>(`${token}/comments?archived=1`);
      if (!live) return;
      if (changes !== before) return read();
      setComments((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const load = () => {
      if (reading) return;
      reading = true;
      void read().catch(() => {}).finally(() => (reading = false));
    };
    const stop = whenDeckDrawn(load);
    const off = subscribe([token], (m) => {
      if (m.type === "resync") load();
      if (m.type === "comment") put((m.data as { comment: CommentView }).comment);
    });
    // Drawn before the queued item goes, so the message never leaves the thread in between.
    const offAnswers = outbox.onAnswer((c) => c.deck === token && flushSync(() => put(c)));
    const offTriggers = startSyncTriggers(load, window, document, REREAD_MS);
    return () => ((live = false), stop(), off(), offAnswers(), offTriggers());
  }, [token]);
  return comments;
}

/**
 * The comment in focus, named in the URL.
 *
 * @returns focus and its setter.
 */
function useFocus() {
  const [focus, setFocusState] = useState<string | null>(() => new URLSearchParams(location.search).get("comment"));
  const setFocus = useCallback((cid: string | null) => {
    setFocusState(cid);
    const url = new URL(location.href);
    if (cid) url.searchParams.set("comment", cid);
    else url.searchParams.delete("comment");
    history.replaceState(history.state, "", url);
  }, []);
  return [focus, setFocus] as const;
}

/**
 * The draft being written, saved a second after each change and restored
 * from `?draft=<id>`.
 *
 * @param leave - takes a draft with something in it that is left for another slide: it is sent, as by any press elsewhere.
 * @returns the draft, what takes it away, and `editDraft`, which edits the
 *   current slide's draft, beginning one when there is none, and marks it for saving.
 */
function useDraft(store: DeckStore, token: string, leave: (slide: string, d: DraftState) => void) {
  const [draft, setDraft] = useState<DraftState | null>(null);
  const dirty = useRef(false);
  const draftRef = useRef<DraftState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  draftRef.current = draft;

  useDraftRestore(token, setDraft, store);

  // The draft save, shared by the debounced save and the close flush.
  // `keepalive` keeps the request alive when the page is being hidden or
  // closed, so a flush in `pagehide` is not cut short.
  const save = useCallback(
    (d: DraftState, keepalive: boolean) =>
      void call(`${token}/drafts/${d.id}`, {
        method: "PUT",
        json: { ...d, uploads: d.uploads.map((u) => u.id), uploadsMeta: d.uploads },
        ...(keepalive ? { keepalive: true } : {}),
      }).catch(() => {}),
    [token],
  );

  // Save a pending draft at once, clearing the debounce timer first.
  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirty.current || !draftRef.current) return;
    dirty.current = false;
    save(draftRef.current, true);
  }, [save]);

  useEffect(() => {
    if (!draft || !dirty.current) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      dirty.current = false;
      save(draft, false);
    }, 1000);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [draft, save]);

  // Flush the pending save when the tab is hidden or closed, so the last
  // second of typing is not lost.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  const editDraft = useCallback(
    (update: (d: DraftState) => DraftState, own = false) => {
      const here = (d: DraftState) => own || d.slide === store.get().current;
      const other = draftRef.current;
      if (other && !here(other)) {
        draftRef.current = null;
        if (hasContent(other)) leave(other.slide, other);
      }
      dirty.current = true;
      setDraft((d) => withoutOldPoint(d && here(d) ? d : newDraft(store), update));
    },
    [store, leave],
  );
  const clearDraft = useCallback(() => {
    draftRef.current = null;
    dirty.current = false;
    setDraft(null);
  }, []);
  return { draft, clearDraft, editDraft };
}

/** An edited draft: a box or a mark made since it was started at a point says where it is now. */
function withoutOldPoint(before: DraftState, update: (d: DraftState) => DraftState): DraftState {
  const after = update(before);
  const placed = after.region !== before.region || after.marks !== before.marks;
  return before.point && after.point === before.point && placed ? { ...after, point: undefined } : after;
}

/** Whether a draft can go: marks and a region say enough without words. */
export const canSend = (d: DraftState): boolean => hasContent(d) || d.marks.length > 0 || !!d.region;

/** Whether a draft has words or files. */
const hasContent = (d: DraftState): boolean => !!d.text.trim() || d.uploads.length > 0;

/**
 * A new draft on the current slide.
 *
 * @returns an empty draft with a fresh id.
 */
function newDraft(store: DeckStore): DraftState {
  const s = store.get();
  const id = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  return { id, slide: s.current ?? "", slideRev: s.current ? (s.slides[s.current]?.rev ?? "") : "", region: null, marks: [], text: "", uploads: [] };
}

/**
 * Restore a draft named in the URL (`?draft=<id>`), as the inbox links it.
 */
function useDraftRestore(token: string, setDraft: (d: DraftState) => void, store: DeckStore): void {
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("draft");
    if (!id) return;
    void call<{ drafts: (DraftState & { uploadsMeta?: Upload[] })[] }>(`${token}/drafts`).then((r) => {
      const d = r.drafts.find((x) => x.id === id);
      if (!d) return;
      setDraft({ ...d, uploads: d.uploadsMeta ?? [] });
      store.set((s) => ({ ...s, current: d.slide, mode: "edit" }));
    });
  }, [token, setDraft, store]);
}

/**
 * Upload a file to the deck's staging area.
 *
 * @returns the staged upload, to send with a comment or reply.
 */
export async function uploadFile(token: string, file: File): Promise<Upload> {
  const res = await fetch(at(`${token}/uploads`), { method: "POST", headers: { "content-type": file.type || "application/octet-stream", "x-file-name": encodeURIComponent(file.name) }, body: file });
  const body = await res.json();
  if (!res.ok) throw new Error(body.detail ?? `upload failed (${res.status})`);
  return body as Upload;
}