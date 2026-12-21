/**
 * The wait for a drawn deck (spec/live/deck-open.md): loads the first slide
 * does not need (warnings, comments, drafts, questionnaires, the unread
 * count, the hook queue, the other packs) start only once the deck editor has
 * drawn its current slide and the browser is idle, so they never compete with
 * the open for the network or the server. Outside an opening deck (the board,
 * the print page) the gate is open and nothing waits.
 */

/** The longest a deferred load waits after the deck is drawn for the browser to go idle. */
const IDLE_WAIT_MS = 2000;
/** The longest a deferred load waits for a deck that never draws (no pack, no slides, a render failure). */
const DRAW_WAIT_MS = 8000;

let gate: Promise<void> = Promise.resolve();
let release: (() => void) | null = null;

/**
 * Close the gate for a deck that is being opened. Called once per mounted
 * deck editor; a gate still closed from an earlier deck is opened first.
 *
 * @returns a function that marks the deck drawn (idempotent).
 */
export function openingDeck(): () => void {
  release?.();
  let done = false;
  gate = new Promise<void>((resolve) => {
    const open = () => {
      if (done) return;
      done = true;
      if (release === open) release = null;
      resolve();
    };
    release = open;
    setTimeout(open, DRAW_WAIT_MS);
  });
  const opened = release!;
  return () => afterPaint(opened);
}

/** Run `fn` after the next two frames are painted and the browser is idle (or `IDLE_WAIT_MS` has passed). */
function afterPaint(fn: () => void): void {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout: IDLE_WAIT_MS });
      else setTimeout(fn, 0);
    }),
  );
}

/**
 * Wait for the deck being opened to be drawn.
 *
 * @returns a promise that settles at once when no deck is opening.
 */
export function afterDeckDrawn(): Promise<void> {
  return gate;
}

/**
 * Start a load once the deck is drawn, unless the caller has gone by then.
 *
 * @param load - the load to start.
 * @returns a function that cancels the load if it has not started yet.
 */
export function whenDeckDrawn(load: () => void): () => void {
  let live = true;
  void afterDeckDrawn().then(() => live && load());
  return () => void (live = false);
}
