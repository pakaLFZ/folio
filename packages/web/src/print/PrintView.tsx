/**
 * The print view, `/<deck8>/?print=1`: every slide at 1:1 on its own page, in
 * the same renderer and fonts as the live view. `folio check` reads the line
 * measurements it publishes; `folio pdf` prints it.
 *
 * With `&comment=<cid>` it draws that comment's sketch for its screenshots,
 * never the selection border: corner ticks alone locate the region.
 *
 * When everything is laid out it sets `window.__FOLIO_READY__ = true` and
 * `window.__FOLIO_MEASURE__ = {slideId: {rev, slots: MeasuredSlot[], renderError?}}`;
 * `renderError` says why a slide threw or drew no layout (FOLIO-RND-001).
 * Until then `window.__FOLIO_PENDING__()` names what it is still waiting for.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { cssColor, fitProps, fontFamilyOf, pageNumbersFor, speakerNotes, type FolioComment, type MeasuredSlot, type Pack, type SlideMeasurement, type SlideSpec, type TextStyle } from "@folio/core";
import { api, call } from "../api";
import { pointOnly } from "../comments/commentPoint";
import { MarksLayer, RegionCorners } from "../comments/marks";
import { boot, type SlideRecord } from "../boot";
import type { SlideEnv } from "../slide/env";
import { installPackFonts } from "../slide/fonts";
import { SlideView } from "../slide/SlideView";
import { deckFileUrl, limitsOf, staticFigure, type FigureResolver } from "../editor/slideEnv";
import { pendingItems } from "./pending";

declare global {
  interface Window {
    __FOLIO_READY__?: boolean;
    __FOLIO_MEASURE__?: Record<string, SlideMeasurement>;
    __FOLIO_ERROR__?: string;
  }
}

/**
 * Load every slide named in the URL (all by default).
 *
 * @returns the slide records in deck order, or null while loading.
 */
function useAllSlides(): SlideRecord[] | null {
  const [slides, setSlides] = useState<SlideRecord[] | null>(null);
  useEffect(() => {
    const only = new URLSearchParams(location.search).get("slides")?.split(",");
    const ids = boot.deck!.slides.map((s) => s.id).filter((id) => !only || only.includes(id));
    Promise.all(ids.map((id) => api.slide(boot.deck!.token, id))).then(setSlides, (e: Error) => (window.__FOLIO_ERROR__ = e.message));
  }, []);
  return slides;
}

/**
 * The comment a screenshot is taken for (`&comment=<cid>`).
 *
 * @returns the comment, null when none is named, undefined while loading.
 */
function useShotComment(): FolioComment | null | undefined {
  const cid = new URLSearchParams(location.search).get("comment");
  const [comment, setComment] = useState<FolioComment | null | undefined>(cid ? undefined : null);
  useEffect(() => {
    if (cid) void call<FolioComment>(`${boot.deck!.token}/comments/${cid}`).then(setComment, () => setComment(null));
  }, [cid]);
  return comment;
}

/**
 * Publish readiness once fonts, slides, hook states, every hooked figure and
 * the comment are in and every image has loaded; the measurements are read
 * from `measured` then. A hooked slot still drawing has no image to wait for,
 * so `pending` gates it explicitly or the shot would capture a blank box.
 *
 * @returns true once the fonts have loaded and the slides may be drawn.
 */
function usePrintReady(pack: Pack, slides: SlideRecord[] | null, figure: FigureResolver | null, pending: string[], comment: FolioComment | null | undefined, measured: RefObject<Record<string, Record<string, MeasuredSlot>>>, failed: RefObject<Record<string, string>>): boolean {
  const [fonts, setFonts] = useState(false);
  useEffect(() => void installPackFonts(pack).then(() => setFonts(true)), [pack]);
  useEffect(() => {
    if (!slides || !fonts || !figure || pending.length || comment === undefined) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => ((img.onload = r), (img.onerror = r))))));
        await tablesLoaded();
        window.__FOLIO_MEASURE__ = Object.fromEntries(slides.map((s) => [s.id, measurementOf(s, measured.current[s.id] ?? {}, failed.current[s.id])]));
        window.__FOLIO_READY__ = true;
      }),
    );
  }, [slides, fonts, figure, pending, comment, measured, failed]);
  return fonts;
}

/**
 * The slide as rendered against a target layout (`&layout=`): the same spec
 * with the root's type replaced and its own `overrides` laid aside, so the
 * target layout is measured by its own geometry.
 */
function fitSpecOf(spec: SlideSpec | null, layout: string): SlideSpec | null {
  if (!spec) return null;
  const clone = structuredClone(spec);
  const root = clone.elements[clone.root];
  if (root) {
    root.type = layout;
    root.props = fitProps(root.props);
  }
  return clone;
}

/**
 * One slide's published measurement, with why it did not render: the error
 * it threw, or a slide whose root element exists but drew no layout.
 */
function measurementOf(s: SlideRecord, slots: Record<string, MeasuredSlot>, thrown: string | undefined): SlideMeasurement {
  const drawn = !s.spec?.elements[s.spec.root] || !!document.querySelector(`section[data-slide="${s.id}"] [data-folio-layout]`);
  const renderError = thrown ?? (drawn ? undefined : "the renderer drew nothing for this slide");
  return { rev: s.rev, slots: Object.values(slots), complete: true, ...(renderError ? { renderError } : {}) };
}

/** Resolve once no table is still reading its `.table.json` file (at most 10 s), and two frames have painted. */
async function tablesLoaded(): Promise<void> {
  const end = performance.now() + 10000;
  while (document.querySelector("[data-folio-loading]") && performance.now() < end) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

/**
 * The page.
 *
 * @param props.figure - resolves figure slots, including hooked ones.
 * @param props.pending - hooked slots still drawing, which the page waits for.
 */
const NOTES_W = 540;
const NOTES_H = 720;

export function PrintView({ figure, pending }: { figure: FigureResolver | null; pending: string[] }) {
  const pack = boot.pack!;
  const query = new URLSearchParams(location.search);
  const showDrafts = query.get("drafts") === "1";
  const fitLayout = query.get("layout");
  const notes = query.get("print") === "notes";
  const pageW = notes ? NOTES_W : pack.canvas.w;
  const pageH = notes ? NOTES_H : pack.canvas.h;
  const slideScale = notes ? NOTES_W / pack.canvas.w : 1;
  const noteStyle = pack.roles.note ?? pack.roles.body;
  const slides = useAllSlides();
  const comment = useShotComment();
  const measured = useRef<Record<string, Record<string, MeasuredSlot>>>({});
  const failed = useRef<Record<string, string>>({});
  const fonts = usePrintReady(pack, slides, figure, pending, comment, measured, failed);
  useEffect(() => void (window.__FOLIO_PENDING__ = () => pendingItems({ "the slide files": !!slides, "the pack fonts": fonts, "the hook states": !!figure, "the hook figures": pending.length === 0, "the comment": comment !== undefined })), [slides, fonts, figure, pending, comment]);
  const resolve = useMemo<FigureResolver>(() => figure ?? ((_id, _slot, value) => staticFigure(boot.deck!.token, value)), [figure]);
  if (!slides || !fonts || !figure || comment === undefined) return null;
  const order = boot.deck!.slides;
  const indexOf = new Map(order.map((e, i) => [e.id, i]));
  const setting = boot.deck!.pageNumbers ?? false;
  return (
    <div className="folio-print">
      <style>{`@page{size:${pageW}pt ${pageH}pt;margin:0}html,body{overflow:visible;background:#fff}.folio-print-page{break-after:page;width:${pageW}pt;height:${pageH}pt;overflow:hidden}`}</style>
      {slides.map((s) => {
        const spec = fitLayout ? fitSpecOf(s.spec, fitLayout) : s.spec;
        const layout = fitLayout ?? (s.spec ? (s.spec.elements[s.spec.root]?.type ?? null) : null);
        const index = indexOf.get(s.id);
        const pageSpec = layout ? pageNumbersFor(pack, layout, setting) : null;
        const env: SlideEnv = {
          pack,
          slideId: s.id,
          mode: "print",
          showDrafts,
          pageNumber: pageSpec && index !== undefined ? { spec: pageSpec, n: index + 1, total: order.length } : null,
          overflow: {},
          limits: limitsOf(pack, layout, spec?.elements[spec.root]?.props),
          selectedSlot: null,
          figure: (slot, value) => resolve(s.id, slot, value),
          fileUrl: (path) => deckFileUrl(boot.deck!.token, path),
          onSlotMeasured: (m) => void ((measured.current[s.id] ??= {})[m.slot] = m),
          onRenderError: (message) => void (failed.current[s.id] ??= message),
        };
        return (
          <section key={s.id} id={`slide-${s.id}`} className="folio-print-page" data-slide={s.id}>
            <SlideView spec={spec} error={s.error} scale={slideScale} env={env} overlay={comment && comment.slide === s.id ? <ShotOverlay canvas={pack.canvas} comment={comment} /> : undefined} />
            {notes && noteStyle ? <NotesArea text={speakerNotes(pack, s.spec).join("\n")} pack={pack} style={noteStyle} /> : null}
          </section>
        );
      })}
    </div>
  );
}

/** The note text below a notes-page slide, styled by the pack's note role. */
function NotesArea({ text, pack, style }: { text: string; pack: Pack; style: TextStyle }) {
  const ink = "#000000";
  return (
    <div style={{
      fontFamily: fontFamilyOf(pack, style),
      fontSize: `${style.size}pt`,
      lineHeight: style.lineHeight,
      fontWeight: style.weight,
      fontStyle: style.italic ? "italic" : "normal",
      color: style.color ? cssColor(style.color, pack.colors, ink) : ink,
      textAlign: style.align,
      textTransform: style.transform === "uppercase" ? "uppercase" : "none",
      whiteSpace: "pre-wrap",
      wordBreak: "break-word",
      paddingTop: "14pt",
    }}>{text}</div>
  );
}

/** A comment as its screenshots show it: the sketch and the region's corner ticks, no selection rectangle or tint. */
function ShotOverlay({ canvas, comment }: { canvas: { w: number; h: number }; comment: FolioComment }) {
  return (
    <>
      <RegionCorners canvas={canvas} region={comment.region} />
      <MarksLayer canvas={canvas} region={null} point={pointOnly(comment, canvas)} marks={comment.marks} />
    </>
  );
}
