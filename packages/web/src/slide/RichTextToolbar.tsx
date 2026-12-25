/**
 * Character formatting for the selected characters, or for the whole text
 * while the caret stands in it with nothing selected: one row in the top row's own
 * place, right of its left buttons (in the desktop app a second row under the
 * window's top row), so it never lies over the text it changes
 * (spec/slides/rich-text.md). Selected text that sits under the row is
 * scrolled clear of it once, when the row opens. A text box and a block have
 * options of their own for the whole of them (TextTools.tsx), which keep the
 * row until characters are selected.
 */
import { useLayoutEffect, useRef, useState, type FocusEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Toolbar } from 'radix-ui';
import { Bold, Italic, Underline, Strikethrough, Superscript, Subscript, Eraser, List, ListOrdered, Link as LinkIcon, Unlink } from 'lucide-react';
import { cssColor, type Pack, type Run } from '@folio/core';
import { inItsBox } from '../comments/bubblePlace';
import { caretOffset, domToMarkup, restore, selectedLink, selectedOffsets, settle, styleSelection, textLength } from './markupDom';
import { currentSelectionStyle, runChange, type Field, type SelectionStyle } from './characterFormatting';
import { listSelectionKind, toggleList } from './listEditing';
import { widestRect } from './measure';

interface Place {
  /** The selection to come back to; a caret has two equal ends. */
  offsets: [number, number];
  /** The characters a control changes: the selected ones, or with a caret all of them. */
  over: [number, number];
  style: SelectionStyle;
}

/** Whether a slot has a row of options for the whole of it. */
const hasOwnRow = (root: HTMLElement): boolean => /^(text|block):/.test(root.closest<HTMLElement>('[data-slot]')?.dataset.slot ?? '');

/** What the row is about in a slot: its selected characters, or all of them with a caret in it; null when the user is not in it. */
function placeOf(root: HTMLElement, size: number, color?: string, font?: string): Place | null {
  const selected = selectedOffsets(root);
  const caret = selected || document.activeElement !== root || hasOwnRow(root) ? null : caretOffset(root);
  const offsets: [number, number] | null = selected && selectedRect() ? selected : caret === null ? null : [caret, caret];
  if (!offsets) return null;
  const over: [number, number] = caret === null ? offsets : [0, textLength(root)];
  return over[1] ? { offsets, over, style: currentSelectionStyle(root, size, color, font, over)! } : null;
}

/** The selection's widest line on screen. */
function selectedRect(): DOMRect | undefined {
  const sel = getSelection();
  return sel?.rangeCount ? widestRect(Array.from(sel.getRangeAt(0).getClientRects())) : undefined;
}

/** Room kept between the row and the text it changes, in px. */
const CLEAR = 12;

/** Scroll the page column so that text under the row comes out below it. */
function clearOfRow(root: HTMLElement, row: HTMLElement): void {
  const range = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0).getBoundingClientRect() : null;
  // A caret may have no rectangle of its own.
  const text = range?.height ? range : root.getBoundingClientRect();
  const under = text ? row.getBoundingClientRect().bottom + CLEAR - text.top : 0;
  if (under <= 0) return;
  for (let el = root.parentElement; el; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return void el.scrollBy({ top: -under });
  }
}

/** The top row's place for a tool's options. */
const rowPlace = (): HTMLElement => document.querySelector<HTMLElement>('[data-chrome="mode"]') ?? document.body;

const iconClass = 'size-[28px] flex-none rounded-control flex items-center justify-center hover:bg-whisper focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus';
const controlClass = 'h-[28px] flex-none rounded-control border border-line bg-transparent px-1 text-[12px]';
const divider = <span aria-hidden className='mx-1 h-4 w-px flex-none bg-line' />;

function Controls({ pack, style, apply, listKind, onList, onLink, linked }: { pack: Pack; style: SelectionStyle; apply: (field: Field | 'clear', value?: string | number | boolean) => void; listKind: string | null; onList?: (kind: 'bullet' | 'number') => void; onLink?: () => void; linked?: boolean }) {
  const colors = Object.keys(pack.colors);
  const fonts = [...new Set(pack.fonts.map((f) => f.family))];
  const button = (name: string, icon: React.ReactNode, action: () => void, pressed?: boolean) => <Toolbar.Button className={iconClass} title={name} aria-label={name} aria-pressed={pressed} data-pressed={pressed || undefined} onMouseDown={(e) => e.preventDefault()} onClick={action}>{icon}</Toolbar.Button>;
  // One square shows the colour in force and, pressed, picks any other; the list beside it holds the pack's own.
  const colorSelect = (name: string, field: 'color' | 'highlight') => <label className='flex flex-none items-center gap-1.5 text-[12px]'>{name}<span aria-label={`${name} swatch`} className='relative size-[16px] flex-none rounded-[4px] border border-line' style={{ backgroundColor: style[field] ? cssColor(style[field], pack.colors, '#000000') : 'transparent' }}><input aria-label={'Custom ' + name.toLowerCase()} title={'Custom ' + name.toLowerCase()} type='color' value={style[field]?.startsWith('#') ? style[field] : '#000000'} className='absolute inset-0 size-full cursor-pointer opacity-0' onChange={(e) => apply(field, e.target.value)} /></span><select aria-label={name} className={controlClass} value={style[field] && colors.includes(style[field]) ? style[field] : ''} onChange={(e) => apply(field, e.target.value)}><option value=''>Pick</option>{colors.map((key) => <option key={key} value={key}>{key}</option>)}</select></label>;
  return <>
    <select aria-label='Font family' className={controlClass} value={style.font ?? ''} onChange={(e) => apply('font', e.target.value)}><option value=''>Font</option>{fonts.map((name) => <option key={name} value={name}>{name}</option>)}</select>
    <input aria-label='Font size' title='Font size in pt' type='number' min='1' max='400' step='0.5' value={style.size ?? ''} className={controlClass + ' num w-[52px]'} onChange={(e) => Number(e.target.value) > 0 && apply('size', Number(e.target.value))} />
    {button('Smaller', <span className='text-[12px]'>A−</span>, () => apply('size', Math.max(1, (style.size ?? 1) - 1)))}
    {button('Larger', <span className='text-[12px]'>A+</span>, () => apply('size', (style.size ?? 1) + 1))}
    {divider}
    {button('Bold', <Bold size={14} />, () => apply('bold', true), style.bold)}
    {button('Italic', <Italic size={14} />, () => apply('italic', true), style.italic)}
    {button('Underline', <Underline size={14} />, () => apply('underline', true), style.underline)}
    {button('Strikethrough', <Strikethrough size={14} />, () => apply('strike', true), style.strike)}
    {button('Subscript', <Subscript size={14} />, () => apply('script', 'sub'), style.sub)}
    {button('Superscript', <Superscript size={14} />, () => apply('script', 'sup'), style.sup)}
    {divider}
    {colorSelect('Colour', 'color')}
    {colorSelect('Highlight', 'highlight')}
    {divider}
    {onList && button('Bullets', <List size={14} />, () => onList('bullet'), listKind === 'bullet')}
    {onList && button('Numbering', <ListOrdered size={14} />, () => onList('number'), listKind === 'number')}
    {onLink && button('Link', linked ? <Unlink size={14} /> : <LinkIcon size={14} />, onLink, linked)}
    {button('Clear formatting', <Eraser size={14} />, () => apply('clear'))}
  </>;
}

/** The row for a range in one slot; buttons restore the saved range before changing it. */
export function RichTextToolbar({ root, pack, size, color, font, allowLists, slides, onChange, onDone }: { root: RefObject<HTMLDivElement | null>; pack: Pack; size: number; color?: string; font?: string; allowLists?: boolean; slides?: { id: string; title: string }[]; onChange: (value: string) => void; onDone?: () => void }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const row = useRef<HTMLDivElement>(null);
  const open = place !== null;
  useLayoutEffect(() => {
    if (!open || !row.current || !root.current) return;
    const holder = rowPlace();
    holder.setAttribute('data-formatting', '');
    clearOfRow(root.current, row.current);
    return () => holder.removeAttribute('data-formatting');
  }, [open, root]);
  useLayoutEffect(() => {
    let pressed = false;
    const update = () => {
      if (document.activeElement?.closest('[data-rich-text-toolbar]')) return;
      const next = root.current ? placeOf(root.current, size, color, font) : null;
      // The row opens once the press is over: it may scroll the page, which would move the text under a drag.
      setPlace((now) => (pressed && !now ? null : next));
    };
    const down = (e: MouseEvent) => void (pressed = e.button === 0);
    const up = () => ((pressed = false), update());
    // Focus leaves without a change of selection: ask again once it has settled.
    const left = () => void setTimeout(update);
    const on: [string, EventListener, boolean?][] = [['selectionchange', update], ['mousedown', down as EventListener, true], ['mouseup', up], ['keyup', update], ['focusout', left]];
    for (const [type, fn, capture] of on) document.addEventListener(type, fn, capture);
    return () => { for (const [type, fn, capture] of on) document.removeEventListener(type, fn, capture); };
  }, [root, size, color, font]);
  /** Change the characters the row is about, and put the selection or the caret back. */
  const change = (el: HTMLElement, at: Place, run: Partial<Run>) => {
    settle(el, pack.colors);
    restore(el, ...at.over);
    if (styleSelection(el, run, pack.colors)) onChange(domToMarkup(el));
    if (at.offsets[0] === at.offsets[1]) restore(el, ...at.offsets);
  };
  const apply = (field: Field | 'clear', value?: string | number | boolean) => {
    const el = root.current;
    if (!el || !place) return;
    // Restore the saved selection by character offset, not by the DOM Range
    // it was captured as: a previous apply rewrote innerHTML, detaching the
    // Range's boundary nodes, so a Range restore would fail and the change
    // would be dropped. Offsets re-resolve against the current DOM.
    change(el, place, runChange(field, value, currentSelectionStyle(el, size, color, font, place.over)!));
    // Keep the toolbar open while its own control has focus: the document
    // selection may be briefly out of the slot during the edit, and a null
    // place would unmount the toolbar before the next control can be used.
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  const onList = (kind: 'bullet' | 'number') => {
    const el = root.current;
    if (!el || !place) return;
    settle(el, pack.colors);
    restore(el, ...place.offsets);
    if (toggleList(el, kind)) onChange(domToMarkup(el));
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  const applyLink = (target: string | undefined) => {
    const el = root.current;
    if (!el || !place) return;
    change(el, place, { link: target });
    setLinkOpen(false);
    setUrl('');
    const next = placeOf(el, size, color, font);
    if (next) setPlace(next);
  };
  if (!place) return null;
  const linked = root.current ? selectedLink(root.current) : undefined;
  const leave = (e: FocusEvent<HTMLElement>) => { if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.closest('[data-rich-text-toolbar]'))) onDone?.(); };
  return <>
    {createPortal(
      <Toolbar.Root ref={row} data-rich-text-toolbar='' data-format-options='' aria-label='Character formatting' className='glass pointer-events-auto flex h-[var(--corner-btn)] min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden rounded-control px-1.5 font-sans text-[13px] text-ink [scrollbar-width:none]' onBlurCapture={leave} onMouseDown={(e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) e.preventDefault(); }}>
        <Controls pack={pack} style={place.style} apply={apply} listKind={allowLists && root.current ? listSelectionKind(root.current) : null} onList={allowLists ? onList : undefined} onLink={slides ? () => setLinkOpen((v) => !v) : undefined} linked={linked !== undefined} />
      </Toolbar.Root>, rowPlace(),
    )}
    {linkOpen ? <LinkMenu row={row} onBlur={leave} linked={linked} slides={slides ?? []} url={url} onUrl={setUrl} onPick={(target) => applyLink(target)} onClear={() => applyLink(undefined)} /> : null}
  </>;
}

/** The "go to" control: pick a slide from the deck's titles, or type a URL. A card under the row's Link button, outside the row, whose sideways scrolling would clip it. */
function LinkMenu({ row, onBlur, linked, slides, url, onUrl, onPick, onClear }: { row: RefObject<HTMLElement | null>; onBlur: (e: FocusEvent<HTMLElement>) => void; linked: string | undefined; slides: { id: string; title: string }[]; url: string; onUrl: (value: string) => void; onPick: (target: string) => void; onClear: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = card.current;
    const button = row.current?.querySelector('[aria-label="Link"]')?.getBoundingClientRect();
    if (!el || !button) return;
    const at = inItsBox(el, { side: 'below', x: Math.max(8, Math.min(button.left, innerWidth - el.offsetWidth - 8)), y: button.bottom + 8 });
    Object.assign(el.style, { left: `${at.x}px`, top: `${at.y}px` });
  }, [row]);
  return createPortal(
    <div ref={card} data-rich-text-toolbar='link' role='dialog' aria-label='Link' onBlurCapture={onBlur} className='fixed z-[101] flex max-h-[280px] w-[220px] flex-col gap-1 overflow-auto rounded-menu border border-line bg-raised p-2 font-sans text-[12px] text-ink shadow-[var(--sheet-lift)]' onMouseDown={(e) => e.stopPropagation()}>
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
    </div>, document.body,
  );
}
