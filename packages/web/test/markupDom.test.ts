import { describe, expect, it } from 'vitest';
import { applyStyleToMarkup } from '../src/slide/markupDom';

/** The change object that "Clear formatting" applies. */
const clear = { bold: false, italic: false, underline: false, strike: false, script: 'none' as const, size: undefined, color: undefined, font: undefined, highlight: undefined };

describe('applyStyleToMarkup', () => {
  it('bolds a plain run with legacy ** markers', () => {
    expect(applyStyleToMarkup('Hello', { bold: true }, [0, 5], false)).toBe('**Hello**');
  });

  it('bolds only the selected run, splitting it out of the rest', () => {
    expect(applyStyleToMarkup('Hello world', { bold: true }, [6, 11], false)).toBe('Hello **world**');
  });

  it('writes an explicit span for size', () => {
    expect(applyStyleToMarkup('Hi', { size: 24 }, [0, 2], false)).toBe('[[size=24|Hi]]');
  });

  it('writes an explicit span for italic', () => {
    expect(applyStyleToMarkup('Hello world', { italic: true }, [0, 5], false)).toBe('[[italic|Hello]] world');
  });

  it('turns bold off back to plain text', () => {
    expect(applyStyleToMarkup('**Hi**', { bold: false }, [0, 2], false)).toBe('Hi');
  });

  it('applies a script through legacy markers', () => {
    expect(applyStyleToMarkup('H', { script: 'sub' }, [0, 1], false)).toBe('_{H}');
  });

  it('clears an explicit span back to its plain text', () => {
    expect(applyStyleToMarkup('[[size=24;bold|Hi]] there', clear, [0, 2], false)).toBe('Hi there');
  });

  it('returns the same string for a no-op size change', () => {
    expect(applyStyleToMarkup('[[size=24|Hi]]', { size: 24 }, [0, 2], false)).toBe('[[size=24|Hi]]');
  });

  it('applies a style across paragraph boundaries', () => {
    expect(applyStyleToMarkup('First\nSecond', { bold: true }, [0, 5], true)).toBe('**First**\nSecond');
  });

  it('applies a style inside list items, counting only the run text', () => {
    expect(applyStyleToMarkup('- one\n- two', { bold: true }, [0, 4], true)).toBe('- **one**\n- **t**wo');
  });
});
