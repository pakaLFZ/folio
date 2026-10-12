/**
 * The deck editor page at `/<deck8>/`: scene, rail, panel and the floating
 * control row, wired to the live stream.
 */
import { ChevronLeft, ChevronRight, LayoutGrid, MousePointer2, PanelRight, PencilLine, MessageSquarePlus, Rows3 } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Pack } from "@folio/core";
import { at, boot } from "../boot";
import { subscribe, onStatus } from "../stream/client";
import { installPackFonts } from "../slide/fonts";
import { Button } from "../ui/button";
import { Notice } from "../ui/notice";
import { Segmented } from "../ui/segmented";
import { Tip } from "../ui/tooltip";
import { DeckStore, useDeck, type EditorMode } from "./deckState";
import { Panel, TAB_ICONS, type PanelTab, type Totals } from "./Panel";
import { Rail } from "./Rail";
import { Scene } from "./Scene";
import { SlideTab } from "./SlideTab";
import { staticFigure, type FigureResolver } from "./slideEnv";

/**
 * Create the store from the bootstrap.
 *
 * @returns the deck store with the manifest and first slides already in it.
 */
function initialStore(): DeckStore {
  const deck = boot.deck!;
  const params = new URLSearchParams(location.search);
  const slides = Object.fromEntries((boot.slides ?? []).map((s) => [s.id, s]));
  const wanted = params.get("slide");
  const current = wanted && deck.slides.some((s) => s.id === wanted) ? wanted : (deck.slides[0]?.id ?? null);
  return new DeckStore({ token: deck.token, title: deck.title, manifest: deck.slides, slides, current, mode: (params.get("mode") as EditorMode) ?? "edit", selectedSlot: null, overflow: {}, conflicts: {}, connected: false, notice: null });
}

/** Follow the window width. */
function useWide(): boolean {
  const [wide, setWide] = useState(() => innerWidth >= 900);
  useEffect(() => {
    const on = () => setWide(innerWidth >= 900);
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return wide;
}

export interface EditorExtensions {
  figure?: FigureResolver;
  tabs?: PanelTab[];
  totals?: Totals;
  warned?: Set<string>;
  overlay?: ReactNode;
  unread?: number;
  /** Floating chrome drawn over the scene (the comment toolbar). */
  chrome?: ReactNode;
  /** A tab to switch to, as `tab` or `tab:reason`; a new value switches the panel. */
  focusTab?: string | null;
}

/** A hook that builds the editor's extensions from the live deck state. */
export type UseExtensions = (store: DeckStore, pack: Pack | null) => EditorExtensions;

/**
 * The page.
 *
 * @param props.useExtensions - the services built on the editor (warnings,
 *   comments, hooks) plug their tabs, overlays and figure resolution in here.
 */
export function DeckEditor({ useExtensions }: { useExtensions: UseExtensions }) {
  const store = useMemo(initialStore, []);
  const state = useDeck(store);
  const pack = boot.pack ?? null;
  const ext = useExtensions(store, pack);
  const wide = useWide();
  const [tab, setTab] = useState("slide");
  const [railOpen, setRailOpen] = useState(wide);
  const [panelOpen, setPanelOpen] = useState(wide);
  const fontsReady = useDeckLive(store, pack);
  useEffect(() => {
    if (!ext.focusTab) return;
    setTab(ext.focusTab.split(":")[0]!);
    setPanelOpen(true);
  }, [ext.focusTab]);
  if (!pack) return <p className="p-6 text-danger">The pack {boot.deck?.template} is not installed in this workspace.</p>;
  if (!fontsReady) return null;
  const figure = ext.figure ?? ((_id: string, _slot: string, value: unknown) => staticFigure(state.token, value));
  const tabs: PanelTab[] = [{ value: "slide", label: "Slide", icon: TAB_ICONS.slide, body: <SlideTab store={store} state={state} pack={pack} /> }, ...(ext.tabs ?? [])];
  return (
    <>
      <Scene store={store} state={state} pack={pack} figure={figure} insetLeft={railOpen && wide ? 200 : 0} insetRight={panelOpen && wide ? 340 : 0} insetBottom={panelOpen && !wide ? innerHeight * 0.45 : 0} overlay={ext.overlay} />
      <TopBar store={store} state={state} railOpen={railOpen} onRail={() => setRailOpen(!railOpen)} panelOpen={panelOpen} onPanel={() => setPanelOpen(!panelOpen)} />
      {railOpen ? <Rail store={store} state={state} pack={pack} figure={figure} warned={ext.warned ?? new Set()} className={wide ? "fixed bottom-[var(--gutter)] left-[var(--gutter)] top-[var(--chrome-top)] z-[20] w-fit" : "fixed left-[var(--gutter)] right-[var(--gutter)] top-[var(--chrome-top)] z-[25] max-h-[40vh]"} /> : null}
      {panelOpen ? <Panel state={state} totals={ext.totals ?? { error: 0, warning: 0, note: 0 }} tabs={tabs} tab={tab} onTab={setTab} unread={ext.unread ?? 0} className={wide ? "fixed bottom-[var(--gutter)] right-[var(--gutter)] top-[var(--chrome-top)] z-[20] w-[328px]" : "fixed inset-x-0 bottom-0 z-[25] h-[45vh] rounded-b-none"} /> : null}
      {ext.chrome}
      <Notice notice={state.notice} />
    </>
  );
}

/**
 * Keep the deck live: fonts, the event stream, the connection state, the
 * current slide loaded and named in the URL, and the keyboard.
 *
 * @returns true once the pack fonts have loaded and slides may be measured.
 */
function useDeckLive(store: DeckStore, pack: Pack | null): boolean {
  const state = useDeck(store);
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => void (pack && installPackFonts(pack).then(() => setFontsReady(true))), [pack]);
  useEffect(() => subscribe([state.token], (m) => store.apply(m)), [store, state.token]);
  useEffect(() => {
    const off = onStatus((connected) => store.set((s) => ({ ...s, connected })));
    return () => void off();
  }, [store]);
  useEffect(() => {
    if (state.current) void store.ensure(state.current);
    const url = new URL(location.href);
    if (state.current) url.searchParams.set("slide", state.current);
    history.replaceState(null, "", url);
  }, [state.current, state.manifest, store]);
  useKeys(store);
  return fontsReady;
}

/** The floating row at the top: decks, rail, mode, slide position, panel. */
function TopBar({ store, state, railOpen, onRail, panelOpen, onPanel }: { store: DeckStore; state: ReturnType<DeckStore["get"]>; railOpen: boolean; onRail: () => void; panelOpen: boolean; onPanel: () => void }) {
  const index = state.manifest.findIndex((e) => e.id === state.current);
  const go = (d: number) => store.set((s) => ({ ...s, current: s.manifest[Math.max(0, Math.min(s.manifest.length - 1, index + d))]?.id ?? s.current, selectedSlot: null }));
  return (
    <div className="fixed left-[var(--gutter)] right-[var(--gutter)] top-[var(--gutter)] z-[20] flex items-center gap-1.5">
      <div className="glass flex items-center gap-0.5 rounded-full p-0.5">
        <Tip label="Every deck"><Button asChild size="icon" aria-label="Every deck"><a href={at("")}><LayoutGrid /></a></Button></Tip>
        <Tip label={railOpen ? "Hide slides" : "Show slides"}><Button size="icon" onClick={onRail} aria-label="Toggle slides"><Rows3 /></Button></Tip>
      </div>
      <Segmented label="Mode" className="glass" value={state.mode} onChange={(mode) => store.set((s) => ({ ...s, mode }))} options={[
        { value: "edit", label: <><PencilLine /><span className="hidden md:inline">Edit</span></>, title: "Type into any text slot" },
        { value: "comment", label: <><MessageSquarePlus /><span className="hidden md:inline">Comment</span></>, title: "Select a region or draw, then write a comment" },
        { value: "view", label: <><MousePointer2 /><span className="hidden md:inline">View</span></>, title: "Look without changing anything" },
      ]} />
      <div className="glass flex items-center gap-0.5 rounded-full p-0.5">
        <Button size="icon" onClick={() => go(-1)} disabled={index <= 0} aria-label="Previous slide"><ChevronLeft /></Button>
        <span className="num min-w-12 text-center text-[12px]">{index + 1} / {state.manifest.length}</span>
        <Button size="icon" onClick={() => go(1)} disabled={index >= state.manifest.length - 1} aria-label="Next slide"><ChevronRight /></Button>
      </div>
      <div className="flex-1" />
      <Tip label={panelOpen ? "Hide panel" : "Show panel"}><Button size="icon" className="glass" onClick={onPanel} aria-label="Toggle panel"><PanelRight /></Button></Tip>
    </div>
  );
}

/**
 * Keyboard: PageUp/PageDown always move between slides; arrows do when no text
 * is being edited.
 */
function useKeys(store: DeckStore): void {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName);
      const step = e.key === "PageDown" || (!typing && (e.key === "ArrowRight" || e.key === "ArrowDown")) ? 1 : e.key === "PageUp" || (!typing && (e.key === "ArrowLeft" || e.key === "ArrowUp")) ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      store.set((s) => {
        const i = s.manifest.findIndex((m) => m.id === s.current);
        return { ...s, current: s.manifest[Math.max(0, Math.min(s.manifest.length - 1, i + step))]?.id ?? s.current, selectedSlot: null };
      });
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [store]);
}
