/**
 * A layout instance: background variant, decorations, then every slot at its
 * box. This is the one component every json-render element type maps to.
 * Slots that sit `below` another are placed from the measured reach of the
 * slot above, so their boxes follow it on every render.
 */
import { useCallback, useMemo, useState } from "react";
import { backgroundOf, flowBoxes, followedSlots, fontFamilyOf, linePitch, requestedBackground, resolveAliases, slideLayout, textSlots, type Pack, type ResolvedLayout } from "@folio/core";
import { at } from "../boot";
import { useSlideEnv } from "./env";
import { BlockSlot } from "./BlockSlot";
import { FigureSlot } from "./FigureSlot";
import { ShapeSlot } from "./ShapeSlot";
import { TableSlot } from "./TableSlot";
import { TextSlot } from "./TextSlot";

/**
 * Render one layout with its slot contents.
 *
 * @param props.layout - the layout name (the element type).
 * @param props.props - slot contents, `background` and `overrides`; the
 *   slide's overrides are laid over the layout before anything is drawn or measured.
 */
export function LayoutView({ layout: layoutName, props: given }: { layout: string; props: Record<string, unknown> }) {
  const env = useSlideEnv();
  const layout = useMemo(() => slideLayout(env.pack, layoutName, given), [env.pack, layoutName, given]);
  const background = useMemo(() => requestedBackground(env.pack, layoutName, given), [env.pack, layoutName, given]);
  return layout ? <LayoutBody layout={layout} background={background} props={resolveAliases(given, layout.aliases)} /> : <UnknownLayout name={layoutName} />;
}

/** The slide of a known layout. */
function LayoutBody({ layout, background, props }: { layout: ResolvedLayout; background: string | null; props: Record<string, unknown> }) {
  const env = useSlideEnv();
  const pack = env.pack;
  const bg = backgroundOf(pack, layout, background);
  const texts = useMemo(() => new Map(textSlots(pack, layout).map((t) => [t.name, t])), [pack, layout]);
  const followed = useMemo(() => followedSlots(layout), [layout]);
  const [reach, setReach] = useState<Record<string, number>>({});
  const onReach = useCallback((name: string, pt: number) => setReach((r) => (r[name] !== undefined && Math.abs(r[name] - pt) < 0.05 ? r : { ...r, [name]: pt })), []);
  const boxes = flowBoxes(layout, reach);
  return (
    <div data-folio-layout="" style={{ position: "absolute", inset: 0, background: bg.fill, color: bg.ink }}>
      {bg.image ? <img src={at(`packs/${pack.name}/${bg.image}`)} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /> : null}
      <Decorations pack={pack} layout={layout} background={bg.name} ink={bg.ink} />
      {Object.entries(layout.slots).map(([name, slot]) => {
        const text = texts.get(name);
        const value = props[name];
        const box = boxes[name]!;
        const report = followed.has(name) ? (pt: number) => onReach(name, pt) : undefined;
        if (text) return <TextSlot key={name} text={text} box={box} value={typeof value === "string" ? value : null} ink={bg.ink} onReach={report} />;
        if (slot.role === "shape") return <ShapeSlot key={name} name={name} slot={slot} box={box} value={value ?? null} ink={bg.ink} />;
        if (slot.role === "block") return <BlockSlot key={name} name={name} slot={slot} box={box} value={value ?? null} ink={bg.ink} onReach={report} />;
        if (slot.role === "table") return <TableSlot key={name} name={name} slot={slot} box={box} value={value ?? null} ink={bg.ink} onReach={report} />;
        return slot.role === "figure" ? <FigureSlot key={name} name={name} slot={slot} box={box} value={value ?? null} /> : null;
      })}
    </div>
  );
}

/** The layout's decorations shown on this background variant. */
function Decorations({ pack, layout, background, ink }: { pack: Pack; layout: ResolvedLayout; background: string; ink: string }) {
  return layout.decorations
    .filter((d) => !d.backgrounds || d.backgrounds.includes(background))
    .map((d, i) => {
      const [x, y, w, h] = d.box;
      const box = { position: "absolute" as const, left: `${x}pt`, top: `${y}pt`, width: `${w}pt`, height: `${h}pt` };
      if (d.image) return <img key={i} src={at(`packs/${pack.name}/${d.image}`)} alt="" style={{ ...box, objectFit: "contain" }} />;
      const style = d.style ? pack.roles[d.style] : undefined;
      return style ? (
        <div key={i} style={{ ...box, fontFamily: fontFamilyOf(pack, style), fontSize: `${style.size}pt`, fontWeight: style.weight, lineHeight: `${linePitch(style)}pt`, color: style.color ?? ink, whiteSpace: "pre" }}>
          {d.text}
        </div>
      ) : null;
    });
}

/** Shown in place of a slide whose layout the pack does not have. */
function UnknownLayout({ name }: { name: string }) {
  return (
    <div data-folio-layout="" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#fff", color: "var(--color-danger)", font: "14pt var(--font-mono)" }}>
      layout {name} is not in this pack
    </div>
  );
}
