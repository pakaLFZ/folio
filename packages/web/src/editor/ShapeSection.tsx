/**
 * The Shape section of the Slide tab, while a shape is selected on the slide:
 * the pack's shape style, fill (None is no paint), stroke colour and width,
 * dash, the heads of an arrow, and the text inside a rectangle or ellipse.
 * Colours are `ink`, the pack's named colours, or any hex. Only the fields
 * the shape's kind takes are offered or written. Each change is one write.
 */
import { useEffect, useState } from "react";
import { shapeStyleNames, type Pack } from "@folio/core";
import { Input } from "../ui/field";
import { Segmented } from "../ui/segmented";
import { Select } from "../ui/select";
import type { DeckState, DeckStore } from "./deckState";
import { ShapeColor } from "./ShapeColors";
import { contentOps, isLinear, propsOf, shapesOf, type ShapeContent } from "./shapeModel";
import { writeShape } from "./shapeWrites";
import { Section } from "./SlideTab";

export const DASHES = ["solid", "dash", "dot"] as const;
export const HEADS = ["none", "end", "start", "both"] as const;
const DASH_LABELS: Record<(typeof DASHES)[number], string> = { solid: "Solid", dash: "Dashed", dot: "Dotted" };
const HEAD_LABELS: Record<(typeof HEADS)[number], string> = { none: "None", end: "End", start: "Start", both: "Both" };

/** A labelled row: the name at the left, the control at the right. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <span className="text-[12px] text-ink-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

/** A labelled block: the name above, the control under it. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="block text-[12px] text-ink-muted">{label}</span>
      {children}
    </div>
  );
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
 * @param props.pack - the deck's pack, for its colours and shape styles.
 * @param props.id - the current slide.
 */
export function ShapeSection({ store, state, pack, id }: { store: DeckStore; state: DeckState; pack: Pack; id: string }) {
  const spec = state.slides[id]?.spec;
  const shape = spec ? shapesOf(propsOf(spec)).find((s) => s.name === state.selectedSlot) : undefined;
  if (!shape) return null;
  const name = shape.name;
  const c = shape.content;
  const set = (change: Partial<ShapeContent>) =>
    void writeShape(store, id, name, (now) => {
      const current = shapesOf(propsOf(now)).find((s) => s.name === name);
      return current ? contentOps(now, name, { ...current.content, ...change }) : [];
    });
  return (
    <Section title={`Shape ${name.slice("shape:".length)}`}>
      <div data-shape-section={name} className="space-y-1.5">
        <Row label="Style">
          <Select label="Shape style" all="Slot style" value={c.style ?? ""} options={shapeStyleNames(pack).map((n) => ({ value: n, label: n }))} onChange={(style) => set({ style: style || undefined })} />
        </Row>
        {isLinear(c.kind) ? null : (
          <Field label="Fill">
            <ShapeColor label="Fill" value={c.fill} palette={pack.colors} allowNone onPick={(fill) => set({ fill })} />
          </Field>
        )}
        <Field label="Stroke">
          <ShapeColor label="Stroke" value={c.stroke} palette={pack.colors} allowNone onPick={(stroke) => set({ stroke })} />
        </Field>
        <Row label="Width">
          <CommitField label="Stroke width in pt" placeholder="pt" type="number" className="num h-7 w-16 text-right text-[12px]" value={c.strokeWidth === undefined ? "" : String(c.strokeWidth)} onCommit={(v) => set({ strokeWidth: v === "" || !(Number(v) >= 0) ? undefined : Number(v) })} />
        </Row>
        <Segmented label="Dash" className="w-full" value={(c.dash as string) ?? "solid"} onChange={(dash) => set({ dash })} options={DASHES.map((d) => ({ value: d, label: DASH_LABELS[d] }))} />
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
