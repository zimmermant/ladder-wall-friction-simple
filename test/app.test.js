import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stubElement } from './stub-dom.js';
import { FIELDS, fieldShow, fieldText, fieldSnap } from '../src/fields.js';
import { nb } from './nb.js';
const useNum = (f) => (f.unit === '' ? 'use a number' : `use a number of ${f.unit}`);   // dimensionless: no unit to name
import { J } from './join.js';
import { NEEDS_SNAP, NEEDS_MARK } from './snap.js';

const template = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.template.html'), 'utf8');
const IDS = ['fig', 'controls', 'reset', 'from-link', 'status', 'f-readout', 'view-ext', 'view-pt', 'push-pin'];
for (const f of FIELDS) IDS.push(`${f.id}-slider`, `${f.id}-readout`, ...(f.snap ? [`${f.id}-zero`] : []), ...(f.mark ? [`${f.id}-mark`] : []));
let boots = 0;

// Runs src/app.js against a stub page, as the browser does on load: the module wires everything and draws once.
// Each call imports a fresh copy (the query string defeats the module cache).
async function boot(search) {
  const els = {};
  for (const id of IDS) els[id] = stubElement(id === 'fig' ? 'svg' : 'div');
  els['from-link'].hidden = true;
  globalThis.document = {
    title: '',
    getElementById: (id) => { assert.ok(els[id], `app.js looked up #${id}, which the stub page lacks`); return els[id]; },
    createElementNS: (ns, name) => stubElement(name)
  };
  globalThis.location = { search };
  await import(`../src/app.js?boot=${++boots}`);
  const texts = () => els.fig.children.filter(n => n.tag === 'text').map(n => n.textContent);
  const readout = (f) => els[`${f.id}-readout`].textContent;
  return { els, texts, readout };
}
const query = (pairs) => '?' + pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const other = (f) => (f.default === f.max ? f.min : f.max);

test('page load with no parameters: titled like the template, drawn, defaults in the controls, link note hidden', async () => {
  const { els, texts, readout } = await boot('');
  assert.equal(document.title, template.match(/<title>([^<]*)<\/title>/)[1], 'APP_TITLE and the template <title> must agree');
  assert.ok(texts().length >= 3, 'the figure has texts');
  for (const f of FIELDS) {
    assert.equal(readout(f), fieldShow(f, f.default), f.key);
    assert.equal(els[`${f.id}-slider`].value, String(f.default), f.key);
    assert.equal(els[`${f.id}-slider`].attrs['aria-valuetext'], f.unit === '' ? `${f.symbol} = ${fieldShow(f, f.default)}` : nb(`${fieldShow(f, f.default)}~${f.unitWord}`));
  }
  assert.equal(els['from-link'].hidden, true);
  assert.equal(els['from-link'].textContent, '');
});

test('page load with parameters: applied before the first draw, described in the note as text', async () => {
  const [a, b] = FIELDS;
  const pairs = [[a.key, String(other(a))]];
  if (b) pairs.push([b.key, 'abc']);
  const { els, readout } = await boot(query(pairs));
  assert.equal(readout(a), fieldShow(a, other(a)));
  if (b) assert.equal(readout(b), fieldShow(b, b.default), 'a rejected parameter leaves the default');
  assert.equal(els['from-link'].hidden, false);
  assert.equal(els['from-link'].textContent, nb(`From the link: ${a.symbol} = ${fieldShow(a, other(a))}${J(a.unit)}${a.unit}.`) +
    (b ? ` Ignored: ${b.symbol}=abc (${useNum(b)}).` : ''));
  assert.equal(els['from-link'].innerHTML, '', 'the note is written as text, never as markup');
});

test('a field with snap lights its zero label when a link sets it to 0, and only then', NEEDS_SNAP, async () => {
  for (const f of FIELDS.filter(g => g.snap)) {
    const lit = await boot(query([[f.key, '0']]));
    assert.equal(lit.els[`${f.id}-zero`].classList.contains('on'), true, f.key);
    const unlit = await boot('');
    assert.equal(unlit.els[`${f.id}-zero`].classList.contains('on'), f.default === 0, f.key);
  }
});

test('a field with mark lights its mark label when the slider sits on the marked value, and only then', NEEDS_MARK, async () => {
  for (const f of FIELDS.filter(g => g.mark)) {
    const on = await boot(query([[f.key, String(f.mark.value)]]));
    assert.equal(on.els[`${f.id}-mark`].classList.contains('on'), true, f.key);
    const off = await boot(query([[f.key, String(f.mark.value === f.max ? f.min : f.max)]]));
    assert.equal(off.els[`${f.id}-mark`].classList.contains('on'), false, f.key);
  }
});

test('a hostile parameter reaches the page only as text, capped at 40 characters', async () => {
  const bad = '<img src=x onerror=alert(1)>' + 'z'.repeat(60);
  const { els } = await boot(query([[FIELDS[0].key, bad]]));
  assert.equal(els['from-link'].innerHTML, '');
  assert.ok(els['from-link'].textContent.includes('<img src=x onerror=alert(1)>zzzzzzzzzzzz…'), els['from-link'].textContent);
});

test('each parameter on its own is applied, the others keep their defaults; unknown keys leave the note hidden', async () => {
  for (const f of FIELDS) {
    const b = await boot(query([[f.key, String(other(f))]]));
    for (const g of FIELDS) assert.equal(b.readout(g), fieldShow(g, g === f ? other(f) : g.default), `${f.key} -> ${g.key}`);
  }
  const f0 = FIELDS[0];
  const near = f0.min + f0.step * 0.4;
  const off = fieldShow(f0, near) !== fieldShow(f0, f0.min) ? near : f0.max + 5 * f0.step;   // off-grid, by an amount the decimals show
  const adj = await boot(query([[f0.key, String(off)]]));
  assert.ok(adj.els['from-link'].textContent.includes('Adjusted: '), adj.els['from-link'].textContent);
  assert.equal(adj.readout(FIELDS[0]), fieldShow(FIELDS[0], fieldSnap(FIELDS[0], off)));
  const none = await boot('?unknown=1');
  assert.equal(none.els['from-link'].hidden, true);
});

test('moving a slider or pressing reset redraws the figure and the controls', async () => {
  const { els, texts, readout } = await boot('');
  // The figure carries no numbers: compare its drawing (every element's attributes), not just its texts.
  const drawing = () => JSON.stringify(els.fig.children.map(n => [n.attrs, n.children.map(c => c.attrs)]));
  const before = { drawing: drawing() };
  for (const f of FIELDS) {
    els[`${f.id}-slider`].value = String(other(f));
    els[`${f.id}-slider`].fire('input');
    assert.equal(readout(f), fieldShow(f, other(f)), f.key);
  }
  assert.notEqual(drawing(), before.drawing, 'the figure changed');
  els.reset.fire('click');
  for (const f of FIELDS) assert.equal(readout(f), fieldShow(f, f.default), f.key);
  assert.equal(drawing(), before.drawing, 'reset redraws the default figure');
});

test('the example link text in the template names the values its URL sets', () => {
  const m = template.match(/<a id="example-link"[^>]*href="\?([^"]*)"[^>]*>([\s\S]*?)<\/a>/);
  assert.ok(m, 'no <a id="example-link" href="?...">');
  const params = new URLSearchParams(m[1].replace(/&amp;/g, '&'));
  const shown = m[2].replace(/&nbsp;/g, nb('~'));
  for (const f of FIELDS) {
    if (params.get(f.key) === null) continue;
    const v = fieldSnap(f, Number(params.get(f.key)));
    const sym = f.symbolHtml ?? f.symbol;
    assert.ok(shown.includes(`${sym} = ` + fieldText(f, v)), `the link text lacks "${sym} = ${fieldText(f, v)}": ${shown}`);
  }
});

// ---- ladder: readout and status, slides, replay, Reset keeps mu, the view buttons -------------------------------------
// A fake animation clock: the app schedules frames; frames(n, ms) runs n of them, ms apart.
let raf = [], clock = 0;
globalThis.requestAnimationFrame = (cb) => { raf.push(cb); return raf.length; };
function frames(n, ms = 1000 / 60) {
  for (let i = 0; i < n; i++) { clock += ms; const cbs = raf.splice(0); for (const cb of cbs) cb(clock); }
}
const slider = (els, key) => els[`${FIELDS.find(f => f.key === key).id}-slider`];
const setInput = (els, key, v) => { const sl = slider(els, key); sl.value = String(v); sl.fire('input'); };

test('on load: f_A readout up the wall, status At rest, extended view pressed', async () => {
  raf = [];
  const { els } = await boot('');
  assert.equal(els['f-readout'].textContent, nb('11.6~N up the wall'));
  assert.equal(els.status.textContent, 'At rest');
  assert.equal(els['view-ext'].attrs['aria-pressed'], 'true'); assert.equal(els['view-pt'].attrs['aria-pressed'], 'false');
});

test('friction flips down the wall past 65.4 N while the ladder stays at rest; at the pin it reads 0.0 N and the pin lights', async () => {
  const { els } = await boot('?p=100');
  assert.equal(els['f-readout'].textContent, nb('26.0~N down the wall'));
  assert.equal(els.status.textContent, 'At rest');
  const z = await boot('?p=65.5');
  assert.equal(z['els']['f-readout'].textContent, nb('0.0~N'));
  assert.equal(z.els['push-pin'].classList.contains('on'), true);
  assert.equal(els['push-pin'].classList.contains('on'), false);
});

test('too small a push slides A down into stop C; settle stops there with the replay pending', async () => {
  const { els } = await boot('?p=20');
  assert.equal(els.status.textContent, 'Slipping: A slides down');
  globalThis.__friction.settle();
  assert.equal(els.status.textContent, 'Hit stop C: replaying');
  const b = await boot('?p=150');
  globalThis.__friction.settle();
  assert.equal(b.els.status.textContent, 'Hit stop D: replaying');
});

test('replay: 1.5 s after hitting the stop the ladder is back at 3-4-5 and slides again, P and mu unchanged', async () => {
  raf = [];
  const { els, readout } = await boot('?p=20');
  let n = 0;
  while (els.status.textContent !== 'Hit stop C: replaying' && n++ < 600) frames(1);
  assert.equal(els.status.textContent, 'Hit stop C: replaying');
  frames(80);                                       // 1.33 s: still holding
  assert.equal(els.status.textContent, 'Hit stop C: replaying');
  frames(15);                                       // past 1.5 s
  assert.equal(els.status.textContent, 'Slipping: A slides down');
  assert.equal(readout(FIELDS.find(f => f.key === 'p')), '20.0');
});

test('endpoint-always-resets: changing P while the ladder holds at a stop does not stop the auto-reset (Todd)', async () => {
  raf = [];
  const { els } = await boot('?p=20');
  globalThis.__friction.settle();
  setInput(els, 'p', 50);                                   // P now holds at 3-4-5: the ladder still goes back
  assert.equal(els.status.textContent, 'Hit stop C: replaying');
  frames(120);
  assert.equal(els.status.textContent, 'At rest');
});


test('view buttons: one click switches the FBD; the pressed state follows; a view is not part of a link', async () => {
  const { els } = await boot('?view=pt');
  assert.equal(els['from-link'].hidden, true, 'an unknown key leaves the note hidden');
  const has = (c) => els.fig.children.some(n => (n.attrs.class || '').split(/\s+/).includes(c));
  assert.ok(has('fbd-rail') && !has('point'));
  els['view-pt'].fire('click');
  assert.ok(has('point') && !has('fbd-rail'));
  assert.equal(els['view-pt'].attrs['aria-pressed'], 'true'); assert.equal(els['view-ext'].attrs['aria-pressed'], 'false');
  assert.ok(els['view-pt'].classList.contains('on')); assert.ok(!els['view-ext'].classList.contains('on'));
  els['view-ext'].fire('click');
  assert.ok(has('fbd-rail'));
});


test('reset-cancels-hold: Reset puts the ladder back at 3-4-5 with P at its first value; no replay fires', async () => {
  raf = [];
  const d = await boot('');
  setInput(d.els, 'p', 20); globalThis.__friction.settle();
  d.els.reset.fire('click');
  assert.equal(d.readout(FIELDS[0]), '50.0');
  frames(200);
  assert.equal(d.els.status.textContent, 'At rest');
});

test('quiet while moving: the status is aria-busy while the ladder slides or holds, so a replay loop is not read out', async () => {
  raf = [];
  const { els } = await boot('?p=20');
  assert.equal(els.status.attrs['aria-busy'], 'true');
  globalThis.__friction.settle(); assert.equal(els.status.attrs['aria-busy'], 'true');
  setInput(els, 'p', 50); assert.equal(els.status.attrs['aria-busy'], 'true', 'still holding: the auto-reset is coming');
  frames(120); assert.equal(els.status.attrs['aria-busy'], 'false');   // back at the start, at rest
});
