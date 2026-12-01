import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, UNIT_JOIN, fieldShow } from '../src/fields.js';
import { parsePresets } from '../src/presets.js';
import { NEEDS_MARK } from './snap.js';

// The template and the stylesheet are text, so their conventions are pinned as text. The markup of the sliders is
// written by hand (it is the part you lay out); these tests make sure every entry of FIELDS has all its parts.
const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const html = readFileSync(join(src, 'index.template.html'), 'utf8');
const css = readFileSync(join(src, 'styles.css'), 'utf8');
const count = (s, re) => (s.match(re) || []).length;
// What the template writes between a number and its unit: &nbsp;, or nothing for a unit in UNIT_JOIN ("40°").
const sepHtml = (unit) => (unit === '' ? '' : Object.hasOwn(UNIT_JOIN, unit) ? UNIT_JOIN[unit] : '&nbsp;');   // '': dimensionless

test('the template has each inline marker exactly once', () => {
  assert.equal(count(html, /<!--INLINE_CSS-->/g), 1);
  assert.equal(count(html, /<!--INLINE_JS-->/g), 1);
});

test('every id app.js looks up literally exists in the template', () => {
  const app = readFileSync(join(src, 'app.js'), 'utf8');
  const ids = [...app.matchAll(/(?:getElementById|\$)\('([\w-]+)'\)/g)].map(m => m[1]);   // $ is app.js's lookup shorthand
  assert.ok(ids.length >= 4, `only ${ids.length} ids found in app.js`);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `#${id} is missing from the template`);
});

test('every FIELDS entry has its slider with the table\'s range and default, a labelled readout, and a unit after it', () => {
  for (const f of FIELDS) {
    const slider = html.match(new RegExp(`<input type="range" id="${f.id}-slider" min="([^"]*)" max="([^"]*)" step="([^"]*)" value="([^"]*)"`));
    assert.ok(slider, `${f.key}: no <input type="range" id="${f.id}-slider" min max step value> in the template`);
    assert.deepEqual(slider.slice(1).map(Number), [f.min, f.max, f.step, f.default], `${f.key}: the template's range differs from FIELDS`);
    const sym = f.symbolHtml ?? f.symbol;   // the page's symbol (μ<sub>A</sub>); aria and link notes use the plain one
    assert.ok(html.includes(`<label for="${f.id}-slider"><b>${f.label}</b></label> ${sym} = <b id="${f.id}-readout" class="readout">${fieldShow(f, f.default)}</b>${sepHtml(f.unit)}${f.unit}`),
      `${f.key}: the heading line must read <label for="${f.id}-slider"><b>${f.label}</b></label> ${sym} = <b id="${f.id}-readout" class="readout">${fieldShow(f, f.default)}</b>${sepHtml(f.unit)}${f.unit}`);
  }
});

test('every FIELDS entry\'s scale labels show its two ends with the unit', () => {
  for (const f of FIELDS) {
    for (const end of [f.min, f.max]) {
      const shown = (end > 0 && f.snap ? '+' : '') + fieldShow(f, end);
      const label = f.unit === '' ? `<span>${f.symbolHtml ?? f.symbol} = ${shown}` : `<span>${shown}${sepHtml(f.unit)}${f.unit}`;   // dimensionless: "μ = 0.10"
      assert.ok(html.includes(label), `${f.key}: no scale label "${label}"`);
    }
  }
});

test('the marked zero: a tick and a lit label for each field with snap, and for no other', () => {
  const snapFields = FIELDS.filter(f => f.snap);
  assert.equal(count(html, /<i class="zt"><\/i>/g), snapFields.length, 'one zero tick per snap field');
  assert.equal(count(html, /class="zero-label"/g), snapFields.length, 'one zero label per snap field');
  for (const f of snapFields) {
    assert.ok(html.includes(`id="${f.id}-zero" class="zero-label"`), `${f.key}: no #${f.id}-zero label`);
    const block = html.slice(html.indexOf(`id="${f.id}-slider"`) - 400, html.indexOf(`id="${f.id}-slider"`) + 600);
    assert.ok(block.includes('<i class="zt"></i>'), `${f.key}: the zero tick is not in the same block as its slider`);
  }
  for (const f of FIELDS.filter(g => !g.snap)) {
    assert.ok(!html.includes(`id="${f.id}-zero"`), `${f.key} has no snap, so it has no zero label`);
  }
});

test('every field with mark has its label at the marked value\'s place on the scale, with the value and unit, and no other field has one', NEEDS_MARK, () => {
  const marked = FIELDS.filter(f => f.mark);
  assert.equal(count(html, /class="mark-label"/g), marked.length, 'one mark label per mark field');
  for (const f of marked) {
    const m = html.match(new RegExp(`<span id="${f.id}-mark" class="mark-label" style="left:([\\d.]+)%">([\\s\\S]*?)</span>`));
    assert.ok(m, `${f.key}: no <span id="${f.id}-mark" class="mark-label" style="left:P%">...</span>`);
    const pct = 100 * (f.mark.value - f.min) / (f.max - f.min);
    assert.ok(Math.abs(Number(m[1]) - pct) < 0.01, `${f.key}: the mark sits at ${m[1]}% but ${f.mark.value} is at ${pct.toFixed(2)}% of the scale`);
    const val = f.unit === '' ? `${f.symbolHtml ?? f.symbol} = ${fieldShow(f, f.mark.value)}` : `${fieldShow(f, f.mark.value)}${sepHtml(f.unit)}${f.unit}`;   // dimensionless: "μ = 0.75"
    assert.equal(m[2], `${val} (${f.mark.label})`, `${f.key}: the mark's text`);
  }
  for (const f of FIELDS.filter(g => !g.mark)) assert.ok(!html.includes(`id="${f.id}-mark"`), `${f.key} has no mark`);
});

test('the figure has a viewBox and a label; the status is a polite live region; the title matches the heading', () => {
  assert.match(html, /<svg id="fig" viewBox="0 0 \d+ \d+" role="img" aria-label="[^"]+"/);
  assert.match(html, /<span id="status" class="status rest" aria-live="polite">/);
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(html.match(/<h1>([^<]*)<\/h1>/)[1], title, '<title> and <h1> differ');
});

test('the example link is a valid preset: every value is on the grid, nothing is adjusted or ignored', () => {
  const m = html.match(/<a id="example-link"[^>]*href="\?([^"]*)"/);
  assert.ok(m, 'no <a id="example-link" href="?...">');
  const p = parsePresets('?' + m[1].replace(/&amp;/g, '&'));
  assert.deepEqual(p.adjusted, []);
  assert.deepEqual(p.ignored, []);
  assert.ok(Object.keys(p.values).length >= 1, 'the link sets nothing');
});

test('the page is one 740 px centred column at every width (figure, controls, then the calculation)', () => {
  assert.match(css, /\.page \{ max-width: 740px; margin: 0 auto; \}/);
  assert.match(css, /\.fig-col \{ max-width: 740px;/);
  assert.match(css, /\.side \{[^}]*grid-template-columns: 1fr;/);
  assert.equal(/@media \(min-width: 700px\)/.test(css), false, 'no side-by-side layout');
});

test('fig-head: the titles above the figure line up with its three parts (scene 0-316, gauge 316-380, FBD 380-740 of 740)', () => {
  assert.match(css, /\.fig-head \{ display: grid; grid-template-columns: 316fr 64fr 360fr;/);
  const i = html.indexOf('class="fig-head"'), j = html.indexOf('id="fig"');
  assert.ok(i > 0 && j > i, 'the header comes right before the figure');
  for (const id of ['status', 'view-ext', 'view-pt']) assert.ok(html.slice(i, j).includes(`id="${id}"`), `#${id} in the header`);
});

test('view buttons: a two-button group, one pressed, each with hover, active, focus-visible and pressed styles', () => {
  assert.match(html, /<button type="button" id="view-ext" class="seg-btn on" aria-pressed="true">Extended<\/button>/);
  assert.match(html, /<button type="button" id="view-pt" class="seg-btn" aria-pressed="false">Point<\/button>/);
  for (const st of [':hover', ':active', ':focus-visible']) assert.ok(css.includes(`.seg-btn${st} {`), `.seg-btn${st}`);
  assert.ok(css.includes('.seg-btn.on {'), 'pressed look');
});

test('two coefficients, two names: the wall\'s is μ<sub>A</sub> everywhere on the page, never a bare "μ ="', () => {
  assert.ok(html.includes('<div class="fixed-note">μ<sub>A</sub> = 0.40 (fixed)</div>'), 'the fixed mu_A is named on the page');
  const body = html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/aria-label="[^"]*"/g, '');
  assert.equal((body.match(/μ = /g) || []).length, 0, 'a bare "μ = " on the page');
});

test('the P pin label sits at 65.4 N on the push scale and can light up', () => {
  const m = html.match(/<span id="push-pin" class="pin-label" style="left:([\d.]+)%">([^<]*)<\/span>/);
  assert.ok(m, 'no #push-pin label');
  assert.ok(Math.abs(Number(m[1]) - 100 * 65.4 / 150) < 0.01, m[1]);
  assert.equal(m[2], '65.4&nbsp;N (zero friction at θ₀)');
  assert.ok(css.includes('.pin-label.on'));
});

test('every interactive element visibly responds: hover, active and focus-visible rules exist', () => {
  for (const sel of ['.btn', '.more']) {
    for (const state of [':hover', ':active', ':focus-visible']) {
      assert.ok(css.includes(`${sel}${state} {`), `${sel}${state} has no rule`);
    }
  }
  for (const state of [':hover', ':active', ':focus-visible']) {
    assert.ok(css.includes(`input[type=range]${state}::-webkit-slider-thumb`), `slider thumb ${state}`);
    assert.ok(css.includes(`input[type=range]${state}::-moz-range-thumb`), `slider thumb ${state} (Firefox)`);
  }
  assert.ok(css.includes('.zero-label.on'), 'the zero label lights up');
  assert.ok(css.includes('.mark-label.on'), 'the mark label lights up');
});

test('a subscript in the calculation or the controls keeps the 12 px floor (the browser default is 83% of the parent)', () => {
  assert.match(css, /#controls sub \{ font-size: 12px;/);
});
