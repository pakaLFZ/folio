// Literal scientific panel labels must not become font symbol ligatures.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lib/server.mjs';

const server = await serve({ decks: ['example-b'] });
const file = join(server.deckDir('example-b'), 'slides/s001.json');
const labels = '(c) (C) (r) (tm) ©';
const slide = JSON.parse(readFileSync(file, 'utf8'));
slide.elements.s.props.caption = labels;
writeFileSync(file, JSON.stringify(slide));
const browser = await chromium.launch();
const page = await browser.newPage();
const base = server.base + '/' + server.token('example-b');
const results = [];
const check = (name, ok) => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name); };

async function typography(target, mode) {
  const value = await target.evaluate((el) => {
    const style = getComputedStyle(el);
    return { ligatures: style.fontVariantLigatures, features: style.fontFeatureSettings, kerning: style.fontKerning, text: el.textContent };
  });
  check(mode + ' preserves labels and explicitly typed symbols', value.text === labels);
  check(mode + ' disables symbol ligatures and keeps kerning', value.ligatures === 'none'
    && ['liga', 'clig', 'calt', 'dlig', 'hlig'].every((tag) => value.features.includes('"' + tag + '" 0'))
    && value.kerning === 'normal');
}

// Optional locally available font; no font download or licensed fixture required.
async function fontShaping() {
  if (!process.env.FOLIO_TEST_LIGATURE_FONT) return;
  const font = readFileSync(process.env.FOLIO_TEST_LIGATURE_FONT).toString('base64');
  const value = await page.evaluate(async (data) => {
    document.fonts.add(await new FontFace('LabelRegression', 'url(data:font/ttf;base64,' + data + ')').load());
    const parent = document.querySelector('main .folio-slide');
    const width = (text, features) => {
      const el = document.createElement('span');
      el.textContent = text;
      el.style.cssText = 'position:absolute;white-space:nowrap;font-size:48px;font-family:LabelRegression;';
      if (features) el.style.fontFeatureSettings = features;
      parent.append(el);
      const result = el.getBoundingClientRect().width;
      el.remove();
      return result;
    };
    return { actual: width('(c)'), literal: width('(c)', '"liga" off'), substituted: width('(c)', '"liga" on'), symbol: width('©'), explicit: width('©', '"liga" on') };
  }, font);
  check('real pack font renders literal (c) and retains typed ©', value.actual === value.literal
    && value.actual !== value.substituted && value.symbol === value.explicit);
}

try {
  await page.goto(base + '/?slide=s001', { waitUntil: 'load' });
  const slot = page.locator('main [data-slot="caption"] .folio-text');
  await typography(slot, 'Edit');
  check('chrome retains its existing ligature setting', await page.locator('body').evaluate((el) => getComputedStyle(el).fontFeatureSettings.includes('"liga"')));
  await fontShaping();
  await page.getByRole('radio', { name: 'View', exact: true }).click();
  await typography(slot, 'View');
  await page.goto(base + '/?print=1&slides=s001', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__FOLIO_READY__ === true);
  await typography(page.locator('section[data-slide="s001"] [data-slot="caption"] .folio-text'), 'Print');
  check('source string is unchanged', JSON.parse(readFileSync(file, 'utf8')).elements.s.props.caption === labels);
} finally {
  await browser.close();
  await server.stop();
}
console.log(results.filter(Boolean).length + '/' + results.length + ' passed');
process.exit(results.every(Boolean) ? 0 : 1);
