/**
 * When the landing page reads its deck list in the background
 * (spec/chrome/landing.md, "Background read"): every 30 s while the page is
 * visible, and at once when the window comes back (`visibilitychange` to
 * visible, `focus`, `pageshow`, `online`). Overlap is `DeckSync`'s concern:
 * these only ask.
 */

/** How often the list is read while the page is visible, in ms. */
export const POLL_MS = 30_000;

/** Something that dispatches the window's events; `window` in the page. */
export interface EventHost {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** The document's side: its events and whether it is shown; `document` in the page. */
export interface VisibilityHost extends EventHost {
  readonly visibilityState: string;
}

const WINDOW_EVENTS = ["focus", "pageshow", "online"] as const;

/**
 * Ask for a read on a timer while visible and whenever the window comes back.
 *
 * @param refresh - asks for one read.
 * @param win - the window (focus, pageshow, online).
 * @param doc - the document (visibilitychange, visibilityState).
 * @param everyMs - the timer's period; 30 s by default.
 * @returns a function that stops every timer and listener.
 */
export function startSyncTriggers(refresh: () => void, win: EventHost, doc: VisibilityHost, everyMs = POLL_MS): () => void {
  const ifVisible = () => {
    if (doc.visibilityState === "visible") refresh();
  };
  const timer = setInterval(ifVisible, everyMs);
  doc.addEventListener("visibilitychange", ifVisible);
  for (const type of WINDOW_EVENTS) win.addEventListener(type, refresh);
  return () => {
    clearInterval(timer);
    doc.removeEventListener("visibilitychange", ifVisible);
    for (const type of WINDOW_EVENTS) win.removeEventListener(type, refresh);
  };
}
