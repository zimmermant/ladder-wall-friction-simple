// The simplified variant (spec: ../friction_tutorial/docs/superpowers/specs/2026-12-01-simplified-variants-design.md):
// P is the only input, mu_A fixed at 0.40, no worked calculation, replay at the stops (as in the original), a hand
// pushing B toward the wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS } from '../src/fields.js';
import { parsePresets, describePresets } from '../src/presets.js';
import { MU_A, TH0, TH_C, TH_D, pMin, pMax, forces } from '../src/physics.js';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { createScene, sceneLadder, sceneHand, SCENE_CAPTIONS } from '../src/scene.js';
import { nb } from './nb.js';

installSvgDocument();
const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const html = readFileSync(join(src, 'index.template.html'), 'utf8');
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

test('mu-fixed: mu_A = 0.40; P is the only input; a mu in the state is ignored', () => {
  assert.equal(MU_A, 0.4);
  near(pMin({ p: 50 }, TH0), 42.65217391, 'P_min'); near(pMax({ p: 50 }, TH0), 140.14285714, 'P_max');
  near(pMin({ p: 50, mu: 0.8 }, TH0), 42.65217391, 'mu ignored');
  near(forces({ p: 20, mu: 0.1 }, { mode: 'C', th: TH_C, dir: 0, hold: null }).NC, 32.19513131, 'stop C at mu_A 0.40');
  assert.deepEqual(FIELDS.map(f => f.key), ['p']);
  assert.ok(!html.includes('mu-slider') && !html.includes('mu-mark'));
});

test('no worked calculation; the example link sets only P', () => {
  assert.ok(!html.includes('id="calc"') && !html.includes('calc-panel'));
  assert.ok(!readFileSync(join(src, '..', 'build.js'), 'utf8').includes("'panel.js'"));
  const m = html.match(/<a id="example-link"[^>]*href="\?([^"]*)"/);
  assert.deepEqual([...new URLSearchParams(m[1].replace(/&amp;/g, '&')).keys()], ['p']);
});

test('fixed-note: an old link with mu gets "Fixed here"; P still applies', () => {
  const p = parsePresets('?p=20&mu=0.6');
  assert.deepEqual(p.values, { p: 20 });
  assert.equal(describePresets(p), nb("From the link: P = 20.0~N. Fixed here: μ = 0.40 at A (the link's value is not used)."));
});

const cls = (n) => (n.attrs.class || '').split(/\s+/);
test('hand: the push replaces the scene\'s P arrow and its caption; decoration, clipped to the scene', () => {
  const svg = stubElement('svg');
  createScene(svg).render({ p: 50 }, { mode: 'rest', th: TH0, dir: 0, hold: null }, { view: 'ext' });
  assert.equal(svg.children.find(n => cls(n).includes('scene-P')), undefined, 'no scene P arrow');
  const hand = svg.children.find(n => cls(n).includes('hand'));
  assert.ok(hand && cls(hand).includes('vb') && hand.attrs['clip-path']);
  assert.equal(hand.children.find(n => n.tag === 'image').attrs.href, '{{asset:hand_push.webp}}');
  const sceneTexts = svg.children.filter(n => n.tag === 'text' && Number(n.attrs.x) < 290).map(n => n.textContent);
  assert.ok(!sceneTexts.includes('P'), 'no P caption in the scene');
});

test('hand-at-B: the palm meets B\'s foot at every angle, and the hand clears the B and C captions', () => {
  for (const th of [TH_C, TH0, TH_D]) {
    const L = sceneLadder(th), h = sceneHand(th);
    near(h.palmX, L.bx - 3, `palm at B (${th})`);
    for (const c of SCENE_CAPTIONS(th)) {
      for (const [x, y] of h.samples) assert.ok(!(x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1), `hand point ${x}, ${y} in caption ${c.text} at ${th}`);
    }
  }
});

import { presetsPinned } from '../src/presets.js';
test('fixed-note-survives-pin: a pinned P and an old mu in one link: the note still says mu is fixed', () => {
  const p = presetsPinned(parsePresets('?p=65.5&mu=0.6'), { p: 98.1 / 1.5 });
  assert.ok(describePresets(p).endsWith("Fixed here: μ = 0.40 at A (the link's value is not used)."), describePresets(p));
});

test('hand-forearm-level: the push image is turned 13 degrees about the palm, so the forearm lies level', () => {
  const svg = stubElement('svg');
  createScene(svg).render({ p: 50 }, { mode: 'rest', th: TH0, dir: 0, hold: null }, { view: 'ext' });
  const img = svg.children.find(n => cls(n).includes('hand')).children.find(n => n.tag === 'image');
  const h = sceneHand(TH0);
  assert.equal(img.attrs.transform, `rotate(13 ${Number(h.palmX.toFixed(2))} ${h.palmY})`);
});
