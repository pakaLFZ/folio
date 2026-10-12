/**
 * A layout instance: background variant, decorations, then every slot at its
 * box. This is the one component every json-render element type maps to.
 */
import { backgroundOf, fontFamilyOf, linePitch, resolveAliases, textSlots } from "@folio/core";
import { at } from "../boot";
import { useSlideEnv } from "./env";
import { FigureSlot } from "./FigureSlot";
import { TextSlot } from "./TextSlot";

/**
 * Render one layout with its slot contents.
 *
 * @param props.layout - the layout name (the element type).
 * @param props.props - slot contents and `background`.
 */
export function LayoutView({ layout: layoutName, props: given }: { layout: string; props: Record<string, unknown> }) {
  const env = useSlideEnv();
  const pack = env.pack;
  const layout = pack.layouts[layoutName];
  if (!layout) return <UnknownLayout name={layoutName} />;
  const props = resolveAliases(given, layout.aliases);
  const bg = backgroundOf(pack, props.background as string | null);
  const texts = new Map(textSlots(pack, layout).map((t) => [t.name, t]));
  return (
    <div style={{ position: "absolute", inset: 0, background: bg.fill, color: bg.ink }}>
      {bg.image ? <img src={at(`packs/${pack.name}/${bg.image}`)} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} /> : null}
      {layout.decorations
        .filter((d) => !d.backgrounds || d.backgrounds.includes(bg.name))
        .map((d, i) => {
          const [x, y, w, h] = d.box;
          const box = { position: "absolute" as const, left: `${x}pt`, top: `${y}pt`, width: `${w}pt`, height: `${h}pt` };
          if (d.image) return <img key={i} src={at(`packs/${pack.name}/${d.image}`)} alt="" style={{ ...box, objectFit: "contain" }} />;
          const style = d.style ? pack.roles[d.style] : undefined;
          return style ? (
            <div key={i} style={{ ...box, fontFamily: fontFamilyOf(pack, style), fontSize: `${style.size}pt`, fontWeight: style.weight, lineHeight: `${linePitch(style)}pt`, color: style.color ?? bg.ink, whiteSpace: "pre" }}>
              {d.text}
            </div>
          ) : null;
        })}
      {Object.entries(layout.slots).map(([name, slot]) => {
        const text = texts.get(name);
        const value = props[name];
        if (text) return <TextSlot key={name} text={text} value={typeof value === "string" ? value : null} ink={bg.ink} />;
        return slot.role === "figure" ? <FigureSlot key={name} name={name} slot={slot} value={value ?? null} /> : null;
      })}
    </div>
  );
}

/** Shown in place of a slide whose layout the pack does not have. */
function UnknownLayout({ name }: { name: string }) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "#fff", color: "var(--color-danger)", font: "14pt var(--font-mono)" }}>
      layout {name} is not in this pack
    </div>
  );
}
