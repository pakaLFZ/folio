import { describe, expect, it } from 'vitest';
import { parseMarkup } from '@folio/core';
import { POWERPOINT_SIZES, runChange, selectionStyle, stepFontSize, type SelectionStyle } from '../src/slide/characterFormatting';

const style = (over: Partial<SelectionStyle> = {}): SelectionStyle => ({ bold: false, italic: false, underline: false, strike: false, sub: false, sup: false, ...over });

describe('run change mapping', () => {
  it('toggles the boolean flags off and on', () => {
    expect(runChange('bold', true, style())).toEqual({ bold: true });
    expect(runChange('bold', true, style({ bold: true }))).toEqual({ bold: false });
    expect(runChange('italic', true, style({ italic: true }))).toEqual({ italic: false });
    expect(runChange('underline', true, style())).toEqual({ underline: true });
    expect(runChange('strike', true, style({ strike: true }))).toEqual({ strike: false });
  });

  it('toggles script against the current sub and sup state', () => {
    expect(runChange('script', 'sub', style())).toEqual({ script: 'sub' });
    expect(runChange('script', 'sub', style({ sub: true }))).toEqual({ script: 'none' });
    expect(runChange('script', 'sup', style({ sup: true }))).toEqual({ script: 'none' });
    expect(runChange('script', 'sup', style())).toEqual({ script: 'sup' });
  });

  it('passes concrete values through and clears every attribute', () => {
    expect(runChange('size', 24, style())).toEqual({ size: 24 });
    expect(runChange('color', 'accent', style())).toEqual({ color: 'accent' });
    expect(runChange('font', 'Manrope', style())).toEqual({ font: 'Manrope' });
    expect(runChange('highlight', '#fff', style())).toEqual({ highlight: '#fff' });
    expect(runChange('clear', undefined, style({ bold: true }))).toEqual({ bold: false, italic: false, underline: false, strike: false, script: 'none', size: undefined, color: undefined, font: undefined, highlight: undefined });
  });
});

describe('PowerPoint font size steps', () => {
  it('uses every adjacent step in the PowerPoint list in both directions', () => {
    for (let i = 0; i < POWERPOINT_SIZES.length - 1; i++) {
      expect(stepFontSize(POWERPOINT_SIZES[i]!, 1)).toBe(POWERPOINT_SIZES[i + 1]);
      expect(stepFontSize(POWERPOINT_SIZES[i + 1]!, -1)).toBe(POWERPOINT_SIZES[i]);
    }
  });

  it('moves from off-list values to the nearest step and stops at the endpoints', () => {
    expect(stepFontSize(13, 1)).toBe(14);
    expect(stepFontSize(13, -1)).toBe(12);
    expect(stepFontSize(1, -1)).toBe(8);
    expect(stepFontSize(200, 1)).toBe(96);
  });
});

describe('selected character values', () => {
  it('shows the effective base size and only fully applied toggles', () => {
    const runs = parseMarkup('A[[size=24;color=red;bold|BC]][[size=24;color=red|D]]');
    expect(selectionStyle(runs, 1, 3, 18)).toMatchObject({ size: 24, color: 'red', bold: true });
    expect(selectionStyle(runs, 1, 4, 18)).toMatchObject({ size: 24, color: 'red', bold: false });
    expect(selectionStyle(runs, 0, 4, 18)).toMatchObject({ size: undefined, color: undefined, bold: false });
  });
});
