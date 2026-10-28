import { useLayoutEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Toolbar } from 'radix-ui';
import { Bold, Italic, Underline, Strikethrough, Superscript, Subscript, Eraser, List, ListOrdered } from 'lucide-react';
import { cssColor, type Pack, type Run } from '@folio/core';
import { domToMarkup, restore, selectedOffsets, styleSelection } from './markupDom';
import { currentSelectionStyle, type SelectionStyle } from './characterFormatting';
import { listSelectionKind, toggleList } from './listEditing';
import { toolbarPlace } from './toolbarPlace';

interface Place { x: number; y: number; above: boolean; offsets: [number, number]; style: SelectionStyle }
type Field = keyof Pick<Run, 'bold' | 'italic' | 'underline' | 'strike' | 'script' | 'size' | 'color' | 'highlight' | 'font'>;

function placeOf(root: HTMLElement, size: number, color?: string, font?: string): Place | null {
  const offsets = selectedOffsets(root);
  if (!offsets) return null;
  const sel = getSelection();
  if (!sel?.rangeCount) return null;
  const range = sel.getRangeAt(0).cloneRange();
  const place = toolbarPlace(Array.from(range.getClientRects()), innerWidth);
  if (!place) return null;
  return { ...place, offsets, style: currentSelectionStyle(root, size, color, font)! };
}

const iconClass = 'size-[28px] rounded-control flex items-center justify-center hover:bg-whisper focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus';
const controlClass = 'h-[28px] rounded-control border border-line bg-transparent px-1 text-[11px]';

function runChange(field: Field | 'clear', value: string | number | boolean | undefined, current: SelectionStyle): Partial<Run> {
  if (field === 'clear') return { bold: false, italic: false, underline: false, strike: false, script: 'none', size: undefined, color: undefined, font: undefined, highlight: undefined };
  if (field === 'script') return { script: current[value as 'sub' | 'sup'] ? 'none' : value as Run['script'] };
  if (typeof value === 'boolean') return { [field]: !current[field as 'bold'] };
  return { [field]: value };
}

function Controls({ pack, style, apply, listKind, onList }: { pack: Pack; style: SelectionStyle; apply: (field: Field | 'clear', value?: string | number | boolean) => void; listKind: string | null; onList?: (kind: 'bullet' | 'number') => void }) {
  const colors = Object.keys(pack.colors);
  const fonts = [...new Set(pack.fonts.map((f) => f.family))];
  const button = (name: string, icon: React.ReactNode, action: () => void, pressed?: boolean) => <Toolbar.Button className={iconClass} title={name} aria-label={name} aria-pressed={pressed} data-pressed={pressed || undefined} onMouseDown={(e) => e.preventDefault()} onClick={action}>{icon}</Toolbar.Button>;
  const colorSelect = (name: string, field: 'color' | 'highlight') => <label className='flex items-center gap-1 text-[11px]'>{name}<span aria-label={`${name} swatch`} className='size-[14px] border border-line' style={{ backgroundColor: style[field] ? cssColor(style[field], pack.colors, '#000000') : 'transparent' }} /><select aria-label={name} className={controlClass} value={style[field] && colors.includes(style[field]) ? style[field] : ''} onChange={(e) => apply(field, e.target.value)}><option value=''>Pick</option>{colors.map((key) => <option key={key} value={key}>{key}</option>)}</select><input aria-label={'Custom ' + name.toLowerCase()} title={'Custom ' + name.toLowerCase()} type='color' value={style[field]?.startsWith('#') ? style[field] : '#000000'} className='h-[26px] w-[24px] cursor-pointer' onChange={(e) => apply(field, e.target.value)} /></label>;
  return <>
    <label className='flex items-center gap-1 text-[11px]'>Size<input aria-label='Font size' type='number' min='1' max='400' step='0.5' value={style.size ?? ''} className={controlClass + ' w-[49px]'} onChange={(e) => Number(e.target.value) > 0 && apply('size', Number(e.target.value))} /></label>
    {button('Smaller', <span className='text-[12px]'>A−</span>, () => apply('size', Math.max(1, (style.size ?? 1) - 1)))}
    {button('Larger', <span className='text-[12px]'>A+</span>, () => apply('size', (style.size ?? 1) + 1))}
    {colorSelect('Colour', 'color')}
    {button('Bold', <Bold size={14} />, () => apply('bold', true), style.bold)}
    {button('Italic', <Italic size={14} />, () => apply('italic', true), style.italic)}
    {button('Underline', <Underline size={14} />, () => apply('underline', true), style.underline)}
    {button('Strikethrough', <Strikethrough size={14} />, () => apply('strike', true), style.strike)}
    {button('Subscript', <Subscript size={14} />, () => apply('script', 'sub'), style.sub)}
    {button('Superscript', <Superscript size={14} />, () => apply('script', 'sup'), style.sup)}
    <select aria-label='Font family' className={controlClass} value={style.font ?? ''} onChange={(e) => apply('font', e.target.value)}><option value=''>Font</option>{fonts.map((name) => <option key={name} value={name}>{name}</option>)}</select>
    {colorSelect('Highlight', 'highlight')}
    {button('Clear formatting', <Eraser size={14} />, () => apply('clear'))}
    {onList && button('Bullets', <List size={14} />, () => onList('bullet'), listKind === 'bullet')}
    {onList && button('Numbering', <ListOrdered size={14} />, () => onList('number'), listKind === 'number')}
  </>;
}

/** A toolbar for a range in one slot; buttons restore the saved range before changing it. */
export function RichTextToolbar({ root, pack, size, color, font, allowLists, onChange, onDone }: { root: RefObject<HTMLDivElement | null>; pack: Pack; size: number; color?: string; font?: string; allowLists?: boolean; onChange: (value: string) => void; onDone?: () => void }) {
  const [place, setPlace] = useState<Place | null>(null);
  useLayoutEffect(() => {
    const update = () => {
      if (document.activeElement?.closest('[data-rich-text-toolbar]')) return;
      setPlace(root.current ? placeOf(root.current, size, color, font) : null);
    };
    document.addEventListener('selectionchange', update);
    document.addEventListener('mouseup', update);
    document.addEventListener('keyup', update);
    return () => { document.removeEventListener('selectionchange', update); document.removeEventListener('mouseup', update); document.removeEventListener('keyup', update); };
  }, [root, size, color, font]);
  const apply = (field: Field | 'clear', value?: string | number | boolean) => {
    const el = root.current;
    if (!el || !place) return;
    // Restore the saved selection by character offset, not by the DOM Range
    // it was captured as: a previous apply rewrote innerHTML, detaching the
    // Range's boundary nodes, so a Range restore would fail and the change
    // would be dropped. Offsets re-resolve against the current DOM.
    restore(el, ...place.offsets);
    // The place's style was read from the same offsets it restores, so it is
    // still the current selection style; styleSelection returns the new markup
    // so the save does not have to walk the DOM again.
    const next = styleSelection(el, runChange(field, value, place.style), pack.colors);
    if (next !== null) onChange(next);
    // Keep the toolbar open while its own control has focus: the document
    // selection may be briefly out of the slot during the edit, and a null
    // place would unmount the toolbar before the next control can be used.
    const place2 = placeOf(el, size, color, font);
    if (place2) setPlace(place2);
  };
  const onList = (kind: 'bullet' | 'number') => {
    const el = root.current;
    if (!el || !place) return;
    restore(el, ...place.offsets);
    if (toggleList(el, kind)) onChange(domToMarkup(el));
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  if (!place) return null;
  return createPortal(
    <Toolbar.Root data-rich-text-toolbar='' aria-label='Character formatting' className='fixed z-[100] flex max-w-[min(96vw,720px)] flex-wrap items-center gap-1 rounded-control border border-line bg-raised p-[5px] font-sans text-[13px] text-ink shadow-[var(--sheet-lift)]' style={{ left: place.x, top: place.y, transform: `translate(-50%, ${place.above ? '-100%' : '0'})` }} onBlurCapture={(e) => { if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest('[data-rich-text-toolbar]'))) onDone?.(); }} onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) e.preventDefault(); }}>
      <Controls pack={pack} style={place.style} apply={apply} listKind={allowLists && root.current ? listSelectionKind(root.current) : null} onList={allowLists ? onList : undefined} />
    </Toolbar.Root>, document.body,
  );
}
