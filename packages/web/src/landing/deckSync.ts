/**
 * Reads of the landing page's deck list, one at a time (spec/chrome/landing.md,
 * "Background read" and "Refresh"). A timer tick or a return to the window
 * while a read runs is dropped; a click while one runs waits for it and reads
 * once more. A change made while a read is in flight (a workspace event, or the
 * page's own archive or move) is applied again on top of the read's answer, so
 * an answer taken before the change never undoes it. After `stop` no answer is
 * applied.
 */
import type { DeckRow } from "./DeckRows";

/** One read's answer: the decks, and the folder names (null when that read failed). */
export interface DeckList {
  decks: DeckRow[];
  folders: string[] | null;
}

/** A change to the list, replayable on a fresher list. */
export type ListChange = (decks: DeckRow[]) => DeckRow[];

export interface DeckSyncHandlers {
  /** Reads the list from the server. */
  read: () => Promise<DeckList>;
  /** Receives each read's answer, with the changes made during it applied. */
  onList: (list: DeckList) => void;
  /** Receives the message of a failed read. */
  onError: (message: string) => void;
  /** Told whether a click's read is waiting or running (the button's spin). */
  onBusy?: (busy: boolean) => void;
}

export class DeckSync {
  private running = false;
  private stopped = false;
  /** Changes made while the current read runs. */
  private during: ListChange[] = [];
  /** A click came in and no read started after it yet. */
  private clickWaiting = false;
  /** The running read was started for a click. */
  private clickRunning = false;

  /** @param handlers - the read and where its answer goes. */
  constructor(private readonly handlers: DeckSyncHandlers) {}

  /** Whether a read is in flight. */
  get busy(): boolean {
    return this.running;
  }

  /**
   * Read the list, unless a read is already in flight.
   *
   * @param click - true for the Refresh button: queued behind a running read instead of dropped.
   */
  refresh(click = false): void {
    if (this.stopped) return;
    if (click && !this.clickWaiting) {
      this.clickWaiting = true;
      this.handlers.onBusy?.(true);
    }
    if (this.running) return;
    this.running = true;
    this.clickRunning = this.clickWaiting;
    this.clickWaiting = false;
    this.during = [];
    void this.handlers
      .read()
      .then((list) => this.answer(list), (error: unknown) => this.failed(error))
      .finally(() => this.settle());
  }

  /**
   * Note a change the caller has just applied to its own list; it is replayed
   * on the answer of the read in flight, if any.
   *
   * @param change - the change, e.g. one workspace event applied with `applyDeckEvent`.
   */
  note(change: ListChange): void {
    if (this.running) this.during.push(change);
  }

  /** Apply no further answers and start no further reads. */
  stop(): void {
    this.stopped = true;
    this.during = [];
  }

  private answer(list: DeckList): void {
    if (this.stopped) return;
    this.handlers.onList({ decks: this.during.reduce((decks, change) => change(decks), list.decks), folders: list.folders });
  }

  private failed(error: unknown): void {
    if (!this.stopped) this.handlers.onError(error instanceof Error ? error.message : String(error));
  }

  private settle(): void {
    this.running = false;
    this.during = [];
    const wasClick = this.clickRunning;
    this.clickRunning = false;
    if (this.stopped) return;
    if (this.clickWaiting) this.refresh();
    else if (wasClick) this.handlers.onBusy?.(false);
  }
}
