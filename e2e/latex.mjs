// LaTeX markup in an isolated fixture deck and the shared browser renderer.
import { chromium } from 'playwright';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve, until } from './lib/server.mjs';

const server = await serve({ decks: ['example-b'] });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const file = join(server.deckDir('example-b'), 'slides/s001.json');
const base = `${server.base}/${server.token('example-b')}`;
const source = 'Barrier $E_\\mathrm{B} = 0.51$ eV, $\\Delta a$ in $\\mathrm{\\AA}$';
const check = (condition, message) => { if (!condition) throw new Error(message); console.log(`PASS  ${message}`); };

try {
  const slide = JSON.parse(readFileSync(file, 'utf8'));
  slide.elements.s.props.caption = source;
  slide.elements.s.props.note = 'Cost \\$5.\n$$\\frac{a}{b}$$';
  writeFileSync(file, JSON.stringify(slide, null, 2));
  await page.goto(`${base}/?slide=s001`, { waitUntil: 'load' });
  const caption = page.locator('main [data-slot="caption"] .folio-text');
  await caption.locator('.katex').first().waitFor();
  check(await caption.locator('.katex').count() === 3, 'inline expressions render in Edit');
  check(await page.locator('nav[aria-label="Slides"] [aria-label="Slide 1, s001"] .katex').count() >= 3, 'thumbnail uses the same math HTML');
  check((await caption.textContent()).includes('Barrier '), 'prose remains alongside equations');
  await caption.click();
  check((await caption.textContent()).includes('$E_\\mathrm{B} = 0.51$'), 'focus exposes LaTeX source');
  await page.locator('main').click({ position: { x: 5, y: 5 } });
  await caption.locator('.katex').first().waitFor();
  check(await caption.locator('.katex').count() === 3, 'blur restores rendering');
  const note = page.locator('main [data-slot="note"] .folio-text');
  check((await note.textContent()).includes('Cost $5.'), 'escaped dollar remains literal');
  check(await note.locator('.katex-display').count() === 1, 'display math uses block layout');
  await page.getByRole('radio', { name: 'View', exact: true }).click();
  check(await caption.locator('.katex').count() === 3, 'View uses the same math HTML');
  const print = await browser.newPage();
  await print.goto(`${base}/?print=1&slides=s001`, { waitUntil: 'load' });
  await print.waitForFunction(() => window.__FOLIO_READY__ === true);
  check(await print.locator('section[data-slide="s001"] [data-slot="caption"] .katex').count() === 3, 'print uses the same math HTML');
  await print.close();
  const shots = join(server.root, 'shots-latex');
  server.cli(['shot', 'decks/example-b', '--slides', 's001', '--out', shots]);
  check(existsSync(join(shots, 's001.png')), 'folio shot renders the math slide');
  await page.getByRole('radio', { name: 'Edit', exact: true }).click();
  const wide = JSON.parse(readFileSync(file, 'utf8'));
  wide.elements.s.props.caption = `$${'x'.repeat(400)}$`;
  writeFileSync(file, JSON.stringify(wide, null, 2));
  const over = await until(async () => await page.locator('main [data-slot="caption"]').getAttribute('data-overflow'));
  check(!!over, 'rendered equation raises overflow');
  const invalid = JSON.parse(readFileSync(file, 'utf8'));
  invalid.elements.s.props.caption = '$\\unknown{x}$';
  writeFileSync(file, JSON.stringify(invalid, null, 2));
  const report = server.cli(['check', 'example-b']);
  check(report.includes('FOLIO-SPEC-001') && report.includes('KaTeX parse error'), 'check reports malformed math already on disk');
} finally {
  await page.close();
  await browser.close();
  await server.stop();
}
