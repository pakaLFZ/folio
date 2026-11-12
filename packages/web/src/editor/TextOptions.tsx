/**
 * The text box options, laid out along the Text toolbar: font, font size
 * (pt), bold and italic, text colour, alignment, background, border (colour,
 * width, dash) and padding. Fonts are the families the pack ships and those
 * its roles name; colours are `ink`, the pack's named colours or any hex, each
 * picked from a small card under its toolbar button. The same controls set the
 * next box drawn and edit a selected one; the caller decides which.
 */
import { Baseline, Bold, Italic, PaintBucket, Square, SquareSquare, TextAlignCenter, TextAlignEnd, TextAlignJustify, TextAlignStart } from "lucide-react";
import { Popover } from "radix-ui";
import type { Pack, TextStyle } from "@folio/core";
import { cn } from "../ui/cn";
import { Segmented } from "../ui/segmented";
import { Select } from "../ui/select";
import { Tip } from "../ui/tooltip";
import { colorFill, ShapeColor } from "./ShapeColors";
import { CommitField, DASHES, Row } from "./ShapeOptions";
import { fontFamilies, type TextLook } from "./textBoxModel";

const ALIGNS: { value: TextStyle["align"]; label: React.ReactNode; name: string }[] = [
  { value: "left", label: <TextAlignStart />, name: "Align left" },
  { value: "center", label: <TextAlignCenter />, name: "Align centre" },
  { value: "right", label: <TextAlignEnd />, name: "Align right" },
  { value: "justify", label: <TextAlignJustify />, name: "Justify" },
];
const DASH_LABELS: Record<(typeof DASHES)[number], string> = { solid: "Solid", dash: "Dashed", dot: "Dotted" };

/** A pressed-or-not icon button, in the segmented control's chip. */
function Toggle({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tip label={label}>
      <button type="button" aria-label={label} aria-pressed={on} onClick={onClick} className={cn("flex size-7 items-center justify-center rounded-chip text-ink-muted transition-colors duration-[120ms] hover:text-ink [&_svg]:size-4", on && "bg-raised text-ink shadow-[var(--control-shadow)]")}>
        {children}
      </button>
    </Tip>
  );
}

/**
 * A toolbar button: its icon over a bar of the colour it holds (an empty
 * outline for none or the style's own), opening a card with the swatches and
 * whatever else the colour carries. Escape there closes the card only.
 */
function ColorButton({ label, icon, fill, children }: { label: string; icon: React.ReactNode; fill: string | undefined; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Tip label={label}>
        <Popover.Trigger asChild>
          <button type="button" aria-label={label} className="flex h-7 w-8 flex-col items-center justify-center gap-0.5 rounded-chip text-ink-muted transition-colors duration-[120ms] hover:bg-whisper hover:text-ink data-[state=open]:bg-whisper data-[state=open]:text-ink [&_svg]:size-4">
            {icon}
            <span className="h-1 w-4 rounded-full border border-line" style={{ background: fill ?? "transparent" }} />
          </button>
        </Popover.Trigger>
      </Tip>
      <Popover.Portal>
        <Popover.Content data-tool-options="" data-color-card="" align="start" sideOffset={6} collisionPadding={12} aria-label={label} className="glass z-[30] w-60 space-y-1.5 rounded-menu p-2.5 outline-none">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const pt = (v: string) => (v === "" || !(Number(v) >= 0) ? undefined : Number(v));

/**
 * The controls, side by side.
 *
 * @param props.look - the box's look (or the next box's), as written.
 * @param props.base - the role style the box starts from, for the placeholders.
 * @param props.onChange - one change; a field set to undefined is removed.
 */
export function TextOptions({ look, base, pack, onChange }: { look: TextLook; base: TextStyle | undefined; pack: Pack; onChange: (change: Partial<TextLook>) => void }) {
  const border = look.border ?? null;
  const bold = (look.weight ?? base?.weight ?? 400) >= 600;
  const italic = look.italic ?? base?.italic ?? false;
  return (
    <>
      <Select label="Font" all="Role font" value={look.font ?? ""} options={fontFamilies(pack).map((f) => ({ value: f, label: f }))} onChange={(font) => onChange({ font: font || undefined })} />
      <CommitField label="Font size in pt" placeholder={base ? String(base.size) : "pt"} type="number" className="num h-8 w-14 text-right text-[12px]" value={look.size === undefined ? "" : String(look.size)} onCommit={(v) => onChange({ size: pt(v) || undefined })} />
      <div className="flex gap-0.5 rounded-control bg-sunken p-0.5">
        <Toggle label="Bold" on={bold} onClick={() => onChange({ weight: bold ? 400 : 700 })}><Bold /></Toggle>
        <Toggle label="Italic" on={italic} onClick={() => onChange({ italic: !italic })}><Italic /></Toggle>
      </div>
      <ColorButton label="Text colour" icon={<Baseline />} fill={colorFill(look.color, pack.colors)}>
        <ShapeColor label="Text colour" value={look.color} palette={pack.colors} onPick={(color) => onChange({ color: color ?? undefined })} />
      </ColorButton>
      <Segmented<TextStyle["align"]> label="Alignment" itemClassName="h-7 w-8 flex-none px-0" value={look.align ?? base?.align ?? "left"} onChange={(align) => onChange({ align })} options={ALIGNS} />
      <ColorButton label="Fill" icon={<PaintBucket />} fill={colorFill(look.fill, pack.colors)}>
        <ShapeColor label="Background" value={look.fill} palette={pack.colors} allowNone onPick={(fill) => onChange({ fill })} />
      </ColorButton>
      <ColorButton label="Border" icon={<Square />} fill={colorFill(border?.color, pack.colors)}>
        <ShapeColor label="Border" value={border ? border.color : look.border === null ? null : undefined} palette={pack.colors} allowNone onPick={(color) => onChange({ border: color === null ? null : { color, width: border?.width ?? 1, dash: border?.dash ?? "solid" } })} />
        {border ? (
          <>
            <Row label="Width">
              <CommitField label="Border width in pt" type="number" className="num h-7 w-16 text-right text-[12px]" value={String(border.width)} onCommit={(v) => onChange({ border: { ...border, width: pt(v) ?? 1 } })} />
            </Row>
            <Segmented label="Border dash" className="w-full" value={border.dash} onChange={(dash) => onChange({ border: { ...border, dash } })} options={DASHES.map((d) => ({ value: d, label: DASH_LABELS[d] }))} />
          </>
        ) : null}
      </ColorButton>
      <div className="flex items-center gap-1">
        <Tip label="Padding in pt">
          <span className="flex text-ink-muted [&_svg]:size-4"><SquareSquare aria-hidden /></span>
        </Tip>
        <CommitField label="Padding in pt" placeholder="0" type="number" className="num h-8 w-14 text-right text-[12px]" value={look.padding === undefined ? "" : String(look.padding)} onCommit={(v) => onChange({ padding: pt(v) })} />
      </div>
    </>
  );
}
