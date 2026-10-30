/**
 * Presenter mode, `/<deck8>/present`: one slide full-screen, speaker notes
 * from the slide's `note`-role slots, a presenter timer, and keyboard
 * navigation. It reuses the editor's `SlideView` and figure resolution — no
 * second renderer — and its chrome follows the cavitas tokens.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, StickyNote, X } from "lucide-react";
import { speakerNotes, parseLinkTarget, pageNumbersFor, type Pack } from "@folio/core";
import { api } from "../api";
import { boot, type SlideRecord } from "../boot";
import { deckFileUrl, limitsOf, staticFigure, type FigureResolver } from "../editor/slideEnv";
import { usePrintFigure } from "../extensions";
import type { SlideEnv } from "../slide/env";
import { installPackFonts } from "../slide/fonts";
import { PX_PER_PT } from "../slide/measure";
import { SlideView } from "../slide/SlideView";
import { cn } from "../ui/cn";

const PAD = 48;
const barButton = "inline-flex size-8 items-center justify-center rounded-control text-ink transition-colors duration-[120ms] hover:bg-whisper [&_svg]:size-4";

/** Load every slide of the deck, in deck order. */
function useAllSlides(token: string): SlideRecord[] | null {
  const [slides, setSlides] = useState<SlideRecord[] | null>(null);
  useEffect(() => {
    let alive = true;
    const ids = boot.deck!.slides.map((s) => s.id);
    Promise.all(ids.map((id) => api.slide(token, id))).then(
      (loaded) => alive && setSlides(loaded),
      () => alive && setSlides([]),
    );
    return () => {
      alive = false;
    };
  }, [token]);
  return slides;
}

/** Load the pack's fonts once; the presenter waits for them like the print page. */
function usePackFonts(pack: Pack | null | undefined): boolean {
  const [ready, setReady] = useState(!pack);
  useEffect(() => {
    if (!pack) return;
    let alive = true;
    void installPackFonts(pack).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [pack]);
  return ready;
}

/** The window size, for fitting the slide. */
function useViewport(): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const measure = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return size;
}

/** `m:ss`, or `h:mm:ss` past an hour. */
function formatClock(seconds: number): string {
  const s = Math.floor(seconds) % 60;
  const m = Math.floor(seconds / 60) % 60;
  const h = Math.floor(seconds / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/**
 * The page.
 */
export function Present() {
  const token = boot.deck!.token;
  const pack = boot.pack;
  const slides = useAllSlides(token);
  const fonts = usePackFonts(pack);
  const { figure } = usePrintFigure();
  const size = useViewport();
  const [index, setIndex] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const [showNumber, setShowNumber] = useState(false);
  const [timer, setTimer] = useState({ seconds: 0, running: false });
  const numberTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const count = slides?.length ?? 0;
  const next = useCallback(() => setIndex((i) => Math.min(i + 1, count - 1)), [count]);
  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), [count]);
  const flashNumber = useCallback(() => {
    setShowNumber(true);
    if (numberTimer.current) clearTimeout(numberTimer.current);
    numberTimer.current = setTimeout(() => setShowNumber(false), 2000);
  }, []);

  useEffect(() => {
    if (!timer.running) return;
    const id = setInterval(() => setTimer((t) => ({ ...t, seconds: t.seconds + 1 })), 1000);
    return () => clearInterval(id);
  }, [timer.running]);

  useEffect(() => () => {
    if (numberTimer.current) clearTimeout(numberTimer.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const onControl = !!el && (el.tagName === "BUTTON" || el.tagName === "A" || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === " ") {
        if (onControl) return;
        e.preventDefault();
        next();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        prev();
      } else if (e.key === "Home") {
        e.preventDefault();
        setIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setIndex(Math.max(0, count - 1));
      } else if (e.key === "n" || e.key === "N") {
        setNotesOpen((v) => !v);
      } else if (e.key === "s" || e.key === "S") {
        flashNumber();
      } else if (e.key === "Escape") {
        setNotesOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, count, flashNumber]);

  const resolve = useMemo<FigureResolver>(() => figure ?? ((_id, _slot, value) => staticFigure(token, value)), [figure, token]);

  if (!pack) return <Empty message="This deck's pack is not installed, so its slides cannot be shown." />;
  if (!slides || !fonts || !size.w || !size.h) return null;
  if (!slides.length) return <Empty message="This deck has no slides yet." />;

  const i = Math.min(index, slides.length - 1);
  const record = slides[i]!;
  const rootEl = record.spec?.elements[record.spec.root];
  const pageSpec = rootEl?.type ? pageNumbersFor(pack, rootEl.type, boot.deck!.pageNumbers ?? false) : null;
  const env: SlideEnv = {
    pack,
    slideId: record.id,
    mode: "view",
    pageNumber: pageSpec ? { spec: pageSpec, n: i + 1, total: slides.length } : null,
    overflow: {},
    limits: limitsOf(pack, rootEl?.type ?? null, rootEl?.props ?? {}),
    selectedSlot: null,
    figure: (slot, value) => resolve(record.id, slot, value),
    fileUrl: (path) => deckFileUrl(token, path),
    openLink: (target) => {
      const parsed = parseLinkTarget(target);
      if (parsed?.kind !== "slide") return;
      const idx = slides.findIndex((s) => s.id === parsed.id);
      if (idx >= 0) setIndex(idx);
    },
  };
  const fit = Math.min((size.w - PAD * 2) / (pack.canvas.w * PX_PER_PT), (size.h - PAD * 2) / (pack.canvas.h * PX_PER_PT));
  const notes = speakerNotes(pack, record.spec);

  return (
    <main className="fixed inset-0 z-0 flex overflow-hidden bg-canvas">
      <div className="m-auto flex-none bg-paper shadow-[var(--sheet-lift)] outline outline-1 outline-line">
        <SlideView spec={record.spec} error={record.error} scale={fit} env={env} />
      </div>
      {showNumber ? (
        <div className="pointer-events-none fixed left-[var(--panel-inset)] top-[var(--panel-inset)] z-30">
          <span className="glass inline-block rounded-control px-3 py-1.5 num text-[13px]">{i + 1} / {slides.length}</span>
        </div>
      ) : null}
      <NotesPanel open={notesOpen} notes={notes} onClose={() => setNotesOpen(false)} />
      <ControlBar
        index={i}
        total={slides.length}
        onPrev={prev}
        onNext={next}
        seconds={timer.seconds}
        running={timer.running}
        onToggleTimer={() => setTimer((t) => ({ seconds: t.seconds, running: !t.running }))}
        onReset={() => setTimer({ seconds: 0, running: false })}
        notesOpen={notesOpen}
        onToggleNotes={() => setNotesOpen((v) => !v)}
      />
    </main>
  );
}

/** A full-page message for a deck that cannot be presented. */
function Empty({ message }: { message: string }) {
  return (
    <main className="fixed inset-0 grid place-items-center bg-canvas">
      <p className="text-ink-faint">{message}</p>
    </main>
  );
}

/** The speaker-notes pane: a frosted glass sheet that slides in from the right. */
function NotesPanel({ open, notes, onClose }: { open: boolean; notes: string[]; onClose: () => void }) {
  return (
    <aside
      data-testid="present-notes"
      className="glass fixed bottom-[var(--panel-inset)] right-[var(--panel-inset)] top-[var(--panel-inset)] z-20 flex w-[340px] max-w-[calc(100vw-2*var(--panel-inset))] flex-col rounded-pane transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
      style={{ transform: open ? "none" : "translateX(calc(100% + var(--panel-inset) + var(--gutter)))" }}
      aria-hidden={!open}
      inert={!open}
    >
      <header className="flex flex-none items-center justify-between px-[var(--panel-pad)] py-2">
        <span className="section-title">Speaker notes</span>
        <button type="button" onClick={onClose} aria-label="Close speaker notes" className={barButton}>
          <X />
        </button>
      </header>
      <div className="scroll-stable min-h-0 flex-1 px-[var(--panel-pad)] pb-[var(--panel-pad)]">
        {notes.length ? notes.map((note, k) => <p key={k} className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{note}</p>) : <p className="text-ink-faint">No speaker notes</p>}
      </div>
    </aside>
  );
}

/** The bottom control bar: counter, prev/next, timer, and the notes toggle. */
function ControlBar({ index, total, onPrev, onNext, seconds, running, onToggleTimer, onReset, notesOpen, onToggleNotes }: { index: number; total: number; onPrev: () => void; onNext: () => void; seconds: number; running: boolean; onToggleTimer: () => void; onReset: () => void; notesOpen: boolean; onToggleNotes: () => void }) {
  return (
    <div className="fixed bottom-[var(--panel-inset)] left-1/2 z-30 -translate-x-1/2">
      <div className="glass flex items-center gap-1 rounded-pane p-1.5">
        <button type="button" onClick={onPrev} aria-label="Previous slide" className={barButton}>
          <ChevronLeft />
        </button>
        <span className="num px-2 text-[12px] text-ink-muted">{index + 1} / {total}</span>
        <button type="button" onClick={onNext} aria-label="Next slide" className={barButton}>
          <ChevronRight />
        </button>
        <span className="mx-1 h-5 w-px bg-line" />
        <span data-testid="present-timer" className="num px-2 text-[13px]">{formatClock(seconds)}</span>
        <button type="button" onClick={onToggleTimer} aria-label={running ? "Pause timer" : "Start timer"} className={barButton}>
          {running ? <Pause /> : <Play />}
        </button>
        <button type="button" onClick={onReset} aria-label="Reset timer" className={barButton}>
          <RotateCcw />
        </button>
        <span className="mx-1 h-5 w-px bg-line" />
        <button type="button" onClick={onToggleNotes} aria-label="Toggle speaker notes" aria-pressed={notesOpen} className={cn(barButton, notesOpen && "bg-ash")}>
          <StickyNote />
        </button>
      </div>
    </div>
  );
}
