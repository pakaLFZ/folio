import { useLayoutEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Toolbar } from 'radix-ui';
import { Bold, Italic, Underline, Strikethrough, Superscript, Subscript, Eraser, List, ListOrdered, Link as LinkIcon, Unlink } from 'lucide-react';
import { cssColor, type Pack } from '@folio/core';
import { domToMarkup, restore, selectedLink, selectedOffsets, styleSelection } from './markupDom';
import { currentSelectionStyle, runChange, type Field, type SelectionStyle } from './characterFormatting';
import { listSelectionKind, toggleList } from './listEditing';
import { toolbarPlace } from './toolbarPlace';

interface Place { x: number; y: number; above: boolean; offsets: [number, number]; style: SelectionStyle }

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

function Controls({ pack, style, apply, listKind, onList, onLink, linked }: { pack: Pack; style: SelectionStyle; apply: (field: Field | 'clear', value?: string | number | boolean) => void; listKind: string | null; onList?: (kind: 'bullet' | 'number') => void; onLink?: () => void; linked?: boolean }) {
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
    {onLink && button('Link', linked ? <Unlink size={14} /> : <LinkIcon size={14} />, onLink, linked)}
  </>;
}

/** A toolbar for a range in one slot; buttons restore the saved range before changing it. */
export function RichTextToolbar({ root, pack, size, color, font, allowLists, slides, onChange, onDone }: { root: RefObject<HTMLDivElement | null>; pack: Pack; size: number; color?: string; font?: string; allowLists?: boolean; slides?: { id: string; title: string }[]; onChange: (value: string) => void; onDone?: () => void }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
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
    if (styleSelection(el, runChange(field, value, currentSelectionStyle(el, size, color, font)!), pack.colors)) onChange(domToMarkup(el));
    // Keep the toolbar open while its own control has focus: the document
    // selection may be briefly out of the slot during the edit, and a null
    // place would unmount the toolbar before the next control can be used.
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  const onList = (kind: 'bullet' | 'number') => {
    const el = root.current;
    if (!el || !place) return;
    restore(el, ...place.offsets);
    if (toggleList(el, kind)) onChange(domToMarkup(el));
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  const applyLink = (target: string | undefined) => {
    const el = root.current;
    if (!el || !place) return;
    restore(el, ...place.offsets);
    if (styleSelection(el, { link: target }, pack.colors)) onChange(domToMarkup(el));
    setLinkOpen(false);
    setUrl('');
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  if (!place) return null;
  const linked = root.current ? selectedLink(root.current) : undefined;
  return createPortal(
    <Toolbar.Root data-rich-text-toolbar='' aria-label='Character formatting' className='fixed z-[100] flex max-w-[min(96vw,720px)] flex-wrap items-center gap-1 rounded-control border border-line bg-raised p-[5px] font-sans text-[13px] text-ink shadow-[var(--sheet-lift)]' style={{ left: place.x, top: place.y, transform: `translate(-50%, ${place.above ? '-100%' : '0'})` }} onBlurCapture={(e) => { if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest('[data-rich-text-toolbar]'))) onDone?.(); }} onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) e.preventDefault(); }}>
      <Controls pack={pack} style={place.style} apply={apply} listKind={allowLists && root.current ? listSelectionKind(root.current) : null} onList={allowLists ? onList : undefined} onLink={slides ? () => setLinkOpen((v) => !v) : undefined} linked={linked !== undefined} />
      {linkOpen ? <LinkMenu linked={linked} slides={slides ?? []} url={url} onUrl={setUrl} onPick={(target) => applyLink(target)} onClear={() => applyLink(undefined)} /> : null}
    </Toolbar.Root>, document.body,
  );
}

/** The "go to" control: pick a slide from the deck's titles, or type a URL. */
function LinkMenu({ linked, slides, url, onUrl, onPick, onClear }: { linked: string | undefined; slides: { id: string; title: string }[]; url: string; onUrl: (value: string) => void; onPick: (target: string) => void; onClear: () => void }) {
  return (
    <div className='absolute left-0 top-full z-[101] mt-1 flex max-h-[280px] w-[220px] flex-col gap-1 overflow-auto rounded-control border border-line bg-raised p-2 font-sans text-[12px] text-ink shadow-[var(--sheet-lift)]' onMouseDown={(e) => e.stopPropagation()}>
      <span className='section-title'>Go to slide</span>
      {slides.length ? slides.map((s) => (
        <button key={s.id} type='button' className='flex items-center gap-2 rounded-control px-2 py-1 text-left hover:bg-whisper' onClick={() => onPick(`#${s.id}`)}>
          <span className='num text-ink-muted'>{s.id}</span>
          <span className='truncate'>{s.title || '(untitled)'}</span>
        </button>
      )) : <span className='text-ink-faint'>No other slides</span>}
      <label className='mt-1 flex items-center gap-1'>
        <span className='text-ink-muted'>URL</span>
        <input className={controlClass + ' flex-1'} placeholder='https://...' value={url} onChange={(e) => onUrl(e.target.value)} />
      </label>
      <div className='flex items-center gap-1'>
        <button type='button' className='rounded-control border border-line px-2 py-1 hover:bg-whisper' onClick={() => url.trim() && onPick(url.trim())}>Link URL</button>
        {linked !== undefined ? <button type='button' className='rounded-control border border-line px-2 py-1 hover:bg-whisper' onClick={onClear}>Remove</button> : null}
      </div>
    </div>
  );
}
