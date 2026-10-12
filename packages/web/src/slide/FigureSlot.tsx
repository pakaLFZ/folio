/**
 * A figure slot: a picture drawn at exactly its box, from a deck file or a hook.
 * While a hook draws, the last good figure stays with a quiet "drawing" mark; a
 * failed hook keeps the last good figure and shows a danger badge. In View,
 * print and thumbnails nothing but the picture is drawn.
 */
import type { Slot } from "@folio/core";
import { useSlideEnv } from "./env";

const LABEL: Record<string, string> = { drawing: "drawing", failed: "hook failed", paused: "hook paused", stale: "stale", missing: "file missing" };

/**
 * Render a figure slot.
 *
 * @param props.name - the slot name, e.g. `fig:a`.
 * @param props.slot - the slot's declaration.
 * @param props.value - a deck-relative path, a hook call, or null.
 */
export function FigureSlot({ name, slot, value }: { name: string; slot: Slot; value: unknown }) {
  const env = useSlideEnv();
  const [x, y, w, h] = slot.box;
  const figure = env.figure(name, value);
  const chrome = env.mode === "edit" || env.mode === "comment";
  const selected = env.selectedSlot === name;
  const danger = figure.state === "failed" || figure.state === "paused" || figure.state === "stale" || figure.state === "missing";
  return (
    <div
      className="folio-slot"
      data-slot={name}
      onClick={() => chrome && env.onSelectSlot?.(name)}
      style={{ left: `${x}pt`, top: `${y}pt`, width: `${w}pt`, height: `${h}pt`, outline: chrome && (selected || danger) ? `1px solid ${danger ? "var(--color-danger)" : "rgb(0 0 0 / 0.35)"}` : undefined, outlineOffset: 2 }}
    >
      {figure.url ? (
        <img src={figure.url} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", opacity: figure.state === "drawing" ? 0.55 : 1 }} />
      ) : chrome ? (
        <div className="num" style={{ width: "100%", height: "100%", border: "1px dashed rgb(0 0 0 / 0.18)", display: "grid", placeItems: "center", color: "#616161", font: "9pt var(--font-mono)" }}>
          {name} {w} x {h} pt
        </div>
      ) : null}
      {chrome && figure.state !== "ok" && figure.state !== "none" ? (
        <span
          title={figure.message}
          className="num"
          style={{ position: "absolute", right: 4, top: 4, font: `500 ${11 / (env.scale ?? 1)}px var(--font-mono)`, padding: `${1 / (env.scale ?? 1)}px ${6 / (env.scale ?? 1)}px`, borderRadius: `calc(var(--radius-chip) / ${env.scale ?? 1})`, background: danger ? "var(--color-danger)" : "rgb(255 255 255 / 0.85)", color: danger ? "#fff" : "#000", border: danger ? "none" : "1px solid rgb(0 0 0 / 0.12)" }}
        >
          {LABEL[figure.state] ?? figure.state}
        </span>
      ) : null}
    </div>
  );
}
