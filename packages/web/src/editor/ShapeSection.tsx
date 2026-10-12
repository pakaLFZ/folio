/**
 * The Shape section of the Slide tab, while a shape is selected on the slide:
 * fill (None is no paint), stroke colour and width, dash, the heads of an arrow, and the
 * text inside a rectangle or ellipse. Each change is one write.
 */
import { useEffect, useRef, useState } from "react";
import { Input } from "../ui/field";
import { Segmented } from "../ui/segmented";
import { Button } from "../ui/button";
import type { DeckState, DeckStore } from "./deckState";
import { contentOps, isLinear, propsOf, shapesOf, type ShapeContent } from "./shapeModel";
import { writeShape } from "./shapeWrites";
import { Section } from "./SlideTab";

export const DASHES = ["solid", "dash", "dot"] as const;
export const HEADS = ["none", "end", "start", "both"] as const;
const DASH_LABELS: Record<(typeof DASHES)[number], string> = { solid: "Solid", dash: "Dashed", dot: "Dotted" };
const HEAD_LABELS: Record<(typeof HEADS)[number], string> = { none: "None", end: "End", start: "Start", both: "Both" };
const FALLBACK_INK = "#000000";

/** A labelled row: the name at the left, the control at the right. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <span className="text-[12px] text-ink-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

/** A colour well that writes once the picker closes, not on every drag through it. */
function ColorWell({ label, value, onCommit }: { label: string; value: string | undefined; onCommit: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;
  useEffect(() => {
    const el = ref.current;
    const on = () => el && latest.current(el.value);
    el?.addEventListener("change", on);
    return () => el?.removeEventListener("change", on);
  }, []);
  return <input ref={ref} type="color" aria-label={label} defaultValue={value ?? FALLBACK_INK} key={value ?? "none"} className="h-7 w-9 cursor-pointer rounded-control border border-line bg-raised p-0.5" />;
}

/** A one-line field that writes on Enter or when it loses focus. */
function CommitField({ label, value, onCommit, type = "text", className, placeholder }: { label: string; value: string; onCommit: (v: string) => void; type?: string; className?: string; placeholder?: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && onCommit(draft);
  return <Input aria-label={label} placeholder={placeholder} type={type} value={draft} className={className} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()} />;
}

/**
 * The section.
 *
 * @param props.id - the current slide.
 */
export function ShapeSection({ store, state, id }: { store: DeckStore; state: DeckState; id: string }) {
  const spec = state.slides[id]?.spec;
  const shape = spec ? shapesOf(propsOf(spec)).find((s) => s.name === state.selectedSlot) : undefined;
  if (!shape) return null;
  const name = shape.name;
  const c = shape.content;
  const set = (change: Partial<ShapeContent>) =>
    void writeShape(store, id, name, (now) => {
      const current = shapesOf(propsOf(now)).find((s) => s.name === name);
      return current ? contentOps(now, name, cleaned({ ...current.content, ...change })) : [];
    });
  return (
    <Section title={`Shape ${name.slice("shape:".length)}`}>
      <div data-shape-section={name} className="space-y-1">
        {isLinear(c.kind) ? null : (
          <Row label="Fill">
            <Button variant="ghost" size="sm" aria-pressed={c.fill === null} className="h-7 px-2 text-[12px] aria-pressed:bg-ash" onClick={() => set({ fill: null })}>None</Button>
            <ColorWell label="Fill colour" value={c.fill ?? undefined} onCommit={(fill) => set({ fill })} />
          </Row>
        )}
        <Row label="Stroke">
          <CommitField label="Stroke width in pt" placeholder="pt" type="number" className="num h-7 w-16 text-right text-[12px]" value={c.strokeWidth === undefined ? "" : String(c.strokeWidth)} onCommit={(v) => set({ strokeWidth: v === "" || !(Number(v) >= 0) ? undefined : Number(v) })} />
          <ColorWell label="Stroke colour" value={c.stroke ?? undefined} onCommit={(stroke) => set({ stroke })} />
        </Row>
        <Segmented label="Dash" className="w-full" value={(c.dash as string) ?? "solid"} onChange={(dash) => set({ dash: dash === "solid" ? undefined : dash })} options={DASHES.map((d) => ({ value: d, label: DASH_LABELS[d] }))} />
        {c.kind === "arrow" ? <Segmented label="Heads" className="w-full" value={(c.heads as string) ?? "end"} onChange={(heads) => set({ heads })} options={HEADS.map((h) => ({ value: h, label: HEAD_LABELS[h] }))} /> : null}
        {isLinear(c.kind) ? null : (
          <Row label="Text">
            <CommitField label="Text in the shape" value={c.text ?? ""} className="h-7 w-40 text-[12px]" onCommit={(text) => set({ text: text || undefined })} />
          </Row>
        )}
      </div>
    </Section>
  );
}

/** The content without the fields set back to their default. */
function cleaned(content: ShapeContent): ShapeContent {
  return Object.fromEntries(Object.entries(content).filter(([, v]) => v !== undefined)) as ShapeContent;
}
