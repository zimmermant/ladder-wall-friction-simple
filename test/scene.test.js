import test from 'node:test';
import assert from 'node:assert/strict';
import { stubElement, installSvgDocument } from './stub-dom.js';
import { createScene, SCENE_TRACKS, FBD_EXT, FBD_PT, FBD_BOX, GAUGE, arrowPoints, sceneLadder, gaugeView, fbdLayout } from '../src/scene.js';
import { TH0, TH_C, TH_D, W } from '../src/physics.js';

installSvgDocument();

const M = {
  rest: { mode: 'rest', th: TH0, dir: 0, hold: null },
  down: { mode: 'slip', th: TH0, dir: -1, hold: null },
  up: { mode: 'slip', th: TH0, dir: 1, hold: null },
  C: { mode: 'C', th: TH_C, dir: 0, hold: null },
  D: { mode: 'D', th: TH_D, dir: 0, hold: null }
};
function draw(s, m = M.rest, opts = { view: 'ext' }) {
  const svg = stubElement('svg');
  createScene(svg).render(s, m, opts);
  const cls = (n) => (n.attrs.class || '').split(/\s+/);
  const find = (c) => svg.children.find(n => cls(n).includes(c));
  const all = (c) => svg.children.filter(n => cls(n).includes(c));
  return { svg, find, all, cls, texts: svg.children.filter(n => n.tag === 'text') };
}
const near = (a, b, msg, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${msg}: ${a} vs ${b}`);
const ends = (g) => ({ x1: Number(g.children[0].attrs.x1), y1: Number(g.children[0].attrs.y1),
                       x2: Number(g.children[0].attrs.x2), y2: Number(g.children[0].attrs.y2) });
const len = (a) => Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
const arrow = (L, cls) => L.arrows.find(a => a.cls === cls);

test('ladder-geometry: 52 units per metre from the wall face (x 290) and the floor (y 300); a hole every 0.3 m', () => {
  const g = sceneLadder(TH0);
  near(g.bx, 82, 'B'); near(g.ay, 144, 'A'); assert.equal(g.by, 300); assert.equal(g.ax, 290);
  assert.equal(g.holes.length, 16);
  near(sceneLadder(TH_C).bx, 290 - 4.4 * 52, 'B against stop C'); near(sceneLadder(TH_D).ay, 300 - 3.5 * 52, 'A against stop D');
});

test('ladder-drawn: the rail and its holes are decoration in the scene, not a measured graphic', () => {
  const d = draw({ p: 50, mu: 0.4 });
  const rail = d.find('ladder');
  assert.ok(rail && d.cls(rail).includes('vb'), 'class vb');
  assert.equal(rail.children.filter(n => n.tag === 'circle').length, 16, '16 holes');
});

test('tip-to-tail at B: against stop C the N_C arrow starts at the tip of P, both toward the wall, in both views', () => {
  for (const view of ['ext', 'pt']) {
    const L = fbdLayout({ p: 20, mu: 0.4 }, M.C, view);
    const P = arrow(L, 'force-P'), C = arrow(L, 'force-NC');
    near(C.x1, P.x2, `${view} x`); near(C.y1, P.y2, `${view} y`); assert.ok(C.x2 > C.x1 && P.x2 > P.x1, 'toward the wall');
    near(len(C), 32.19513131 * (view === 'ext' ? FBD_EXT.k : FBD_PT.k), `${view} N_C length`);
  }
});

test('tip-to-tail at A: against stop D the N_D arrow starts at the tip of the downward f_A, in both views', () => {
  for (const view of ['ext', 'pt']) {
    const L = fbdLayout({ p: 150, mu: 0.4 }, M.D, view);
    const f = arrow(L, 'force-f'), D = arrow(L, 'force-ND');
    near(D.x1, f.x2, `${view} x`); near(D.y1, f.y2, `${view} y`); assert.ok(f.y2 > f.y1 && D.y2 > D.y1, 'both down');
  }
});

test('arrow-lengths: one scale per view, 0.55 units/N extended and 0.75 point', () => {
  near(FBD_EXT.k, 0.55, 'ext k'); near(FBD_PT.k, 0.75, 'pt k');
  const e = fbdLayout({ p: 50, mu: 0.4 }, M.rest, 'ext'), p = fbdLayout({ p: 50, mu: 0.4 }, M.rest, 'pt');
  near(len(arrow(e, 'force-P')), 27.5, 'ext P'); near(len(arrow(p, 'force-W')), 0.75 * W, 'pt W');
  near(len(arrow(e, 'force-f')), 11.55 * 0.55, 'ext f');
  const f = arrow(e, 'force-f'); assert.ok(f.y2 < f.y1, 'f up');
});

test('extended: forces act where they act: P and N_B at B, N_A and f_A at A, W at G (the rail\'s middle)', () => {
  const L = fbdLayout({ p: 50, mu: 0.4 }, M.rest, 'ext'), b = L.body;
  for (const c of ['force-P', 'force-NB']) { const a = arrow(L, c); near(a.x1, b.bx, c); near(a.y1, b.by, c); }
  for (const c of ['force-NA', 'force-f']) { const a = arrow(L, c); near(a.x1, b.ax, c); near(a.y1, b.ay, c); }
  const w = arrow(L, 'force-W'); near(w.x1, (b.bx + b.ax) / 2, 'G x'); near(w.y1, (b.by + b.ay) / 2, 'G y');
  near(b.ax - b.bx, FBD_EXT.R * Math.cos(TH0), 'rail at theta'); near(b.by - b.ay, FBD_EXT.R * Math.sin(TH0), 'rail at theta');
});

test('point: every force starts at the point or at the tip of the force before it in its direction', () => {
  const L = fbdLayout({ p: 150, mu: 0.4 }, M.D, 'pt'), { cx, cy } = L.body;
  for (const c of ['force-P', 'force-NA', 'force-NB', 'force-W']) { const a = arrow(L, c); near(a.x1, cx, c); near(a.y1, cy, c); }
  const W_ = arrow(L, 'force-W'), f = arrow(L, 'force-f');
  near(f.y1, W_.y2, 'f down after W');
});

test('no zero arrows: no P arrow at P = 0, no f arrow when f_A prints 0.0 N', () => {
  const L = fbdLayout({ p: 0, mu: 0.4 }, M.C, 'ext');
  assert.equal(arrow(L, 'force-P'), undefined);
  const z = fbdLayout({ p: 98.1 / 1.5, mu: 0.4 }, M.rest, 'pt');
  assert.equal(arrow(z, 'force-f'), undefined);
});

test('kinetic colour while slipping', () => {
  assert.equal(arrow(fbdLayout({ p: 20, mu: 0.4 }, M.down, 'ext'), 'force-f').grad, 'grad-fk');
  assert.equal(arrow(fbdLayout({ p: 50, mu: 0.4 }, M.rest, 'ext'), 'force-f').grad, 'grad-fs');
});

test('gauge: zero mid-way, 1.1 units per newton, bar from zero to f_A, green markers at +/- mu_A N_A', () => {
  near(GAUGE.k, 1.1, 'k');
  const g = gaugeView({ p: 50, mu: 0.4 }, M.rest);
  near(g.zeroY, GAUGE.zeroY, 'zero'); near(g.barY0, GAUGE.zeroY - 11.55 * 1.1, 'bar top'); near(g.barY1, GAUGE.zeroY, 'bar bottom');
  near(g.limUpY, GAUGE.zeroY - 20 * 1.1, '+mu N'); near(g.limDownY, GAUGE.zeroY + 20 * 1.1, '-mu N'); assert.equal(g.kinetic, false);
  const d = gaugeView({ p: 150, mu: 0.4 }, M.D);
  near(d.barY1, GAUGE.zeroY + 60 * 1.1, 'friction down at its limit'); near(d.limDownY, d.barY1, 'on the marker');
  assert.equal(gaugeView({ p: 20, mu: 0.4 }, M.down).kinetic, true);
});

test('gauge-fits: markers and their words stay inside the figure for every input', () => {
  for (let p = 0; p <= 150; p += 5) for (let k = 0; k <= 80; k += 5) for (const m of Object.values(M)) {
    const g = gaugeView({ p, mu: k / 100 }, m);
    assert.ok(g.limUpY - 19 >= 0 && g.limDownY + 20 <= 340, `${p} ${k} ${m.mode}`);
    assert.ok(g.barY0 >= 0 && g.barY1 <= 340);
  }
});

// The label box model shared with the placer: text anchored at its middle, letter 18 units with a 13-unit subscript.
const box = (l) => l.box;
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
function arrowBox(a) {
  const pts = arrowPoints(a.x1, a.y1, a.x2, a.y2).split(' ').map(q => q.split(',').map(Number));
  return { x0: Math.min(...pts.map(q => q[0])), x1: Math.max(...pts.map(q => q[0])), y0: Math.min(...pts.map(q => q[1])), y1: Math.max(...pts.map(q => q[1])) };
}
function railSamples(b) {
  const out = [], n = Math.ceil(Math.hypot(b.ax - b.bx, b.ay - b.by) / 4);
  for (let i = 0; i <= n; i++) { const x = b.bx + (b.ax - b.bx) * i / n, y = b.by + (b.ay - b.by) * i / n; out.push({ x0: x - 5, x1: x + 5, y0: y - 5, y1: y + 5 }); }
  return out;
}

test('labels-clear-grid: no label touches another, an arrow, the rail or the FBD edge, over every input and state, both views', () => {
  let n = 0;
  for (let p = 0; p <= 150; p += 2.5) for (let k = 0; k <= 80; k += 10) for (const m of Object.values(M)) for (const view of ['ext', 'pt']) {
    const L = fbdLayout({ p, mu: k / 100 }, m, view), tag = `${view} p ${p} mu ${k / 100} ${m.mode}`;
    const arrows = L.arrows.map(arrowBox), rail = view === 'ext' ? railSamples(L.body) : [];
    const others = [...L.labels.map(box), ...(L.body.captions || []).map(c => c.box)];
    for (const l of L.labels) {
      const b = box(l);
      assert.ok(b.x0 >= FBD_BOX.x0 && b.x1 <= FBD_BOX.x1 && b.y0 >= FBD_BOX.y0 && b.y1 <= FBD_BOX.y1, `${tag}: ${l.letter}${l.sub} outside`);
      for (const o of others) if (o !== b) assert.ok(!hit(b, o), `${tag}: ${l.letter}${l.sub} on another label`);
      for (const a of arrows) assert.ok(!hit(b, a), `${tag}: ${l.letter}${l.sub} on an arrow`);
      for (const r of rail) assert.ok(!hit(b, r), `${tag}: ${l.letter}${l.sub} on the rail`);
      n++;
    }
  }
  assert.ok(n > 10000, `only ${n} labels checked`);
});

test('nothing-outside: every arrow stays inside the FBD area (worst case N_B = 196.1 N at stop D, point view)', () => {
  for (let p = 0; p <= 150; p += 5) for (let k = 0; k <= 80; k += 10) for (const m of Object.values(M)) for (const view of ['ext', 'pt']) {
    for (const a of fbdLayout({ p, mu: k / 100 }, m, view).arrows) {
      const b = arrowBox(a);
      assert.ok(b.x0 >= FBD_BOX.x0 && b.x1 <= FBD_BOX.x1 && b.y0 >= FBD_BOX.y0 && b.y1 <= FBD_BOX.y1, `${view} ${p} ${k} ${m.mode} ${a.cls}`);
    }
  }
});

test('every text is class t, at least 14 units; every graphic is a top-level g or decoration', () => {
  for (const view of ['ext', 'pt']) for (const [s, m] of [[{ p: 20, mu: 0.4 }, M.C], [{ p: 150, mu: 0.4 }, M.D], [{ p: 50, mu: 0.4 }, M.rest]]) {
    const d = draw(s, m, { view });
    for (const t of d.texts) {
      assert.ok(d.cls(t).includes('t'), `text "${t.textContent}" has class t`);
      assert.ok(Number(t.attrs['font-size']) >= 14, `"${t.textContent}" is ${t.attrs['font-size']} units`);
    }
    for (const n of d.svg.children) if (n.tag !== 'text' && n.tag !== 'defs') {
      const c = d.cls(n);
      assert.ok(c.includes('g') || c.includes('bg') || c.includes('vb'), `${n.tag} ${n.attrs.class}`);
    }
  }
});

test('scene captions: A, B, C, D and P drawn; a slide shows its direction arrow by A', () => {
  const d = draw({ p: 20, mu: 0.4 }, M.down);
  const words = d.texts.map(t => t.textContent);
  for (const w of ['A', 'B', 'C', 'D', 'P', 'no friction at B']) assert.ok(words.includes(w), w);
  assert.ok(d.find('slide-dir'), 'direction arrow while sliding');
  assert.equal(draw({ p: 50, mu: 0.4 }).find('slide-dir'), undefined, 'none at rest');
});

test('view: the extended FBD draws the faint rail with A, B and G; the point FBD a single dark point', () => {
  const e = draw({ p: 50, mu: 0.4 }, M.rest, { view: 'ext' }), p = draw({ p: 50, mu: 0.4 }, M.rest, { view: 'pt' });
  assert.ok(e.find('fbd-rail')); assert.equal(e.find('point'), undefined);
  assert.ok(p.find('point')); assert.equal(p.find('fbd-rail'), undefined);
  assert.ok(e.texts.some(t => t.textContent === 'G'));
});

test('render clears first', () => {
  const svg = stubElement('svg'), sc = createScene(svg);
  sc.render({ p: 50, mu: 0.4 }, M.rest, { view: 'ext' });
  const n = svg.children.length;
  sc.render({ p: 50, mu: 0.4 }, M.rest, { view: 'ext' });
  assert.equal(svg.children.length, n);
});

test('arrowPoints: a 7-point polygon whose middle point is the tip; empty below 1 unit', () => {
  const pts = arrowPoints(0, 0, 50, 0).split(' ');
  assert.equal(pts.length, 7); assert.equal(pts[3], '50,0'); assert.equal(arrowPoints(0, 0, 0.5, 0), '');
});

test('SCENE_TRACKS: the extended weight arrow is always 0.55 x 98.1 units tall', () => {
  const t = SCENE_TRACKS.find(r => r.sel === 'g.force-W');
  near(t.want({ p: 10, mu: 0.2 }), 53.955, 'want');
});

test('labels-beside: a label sits beside its own arrow (no leader line) in the usual states, and leaders stay rare over the grid', () => {
  for (const view of ['ext', 'pt']) for (const [s, m] of [[{ p: 50, mu: 0.4 }, M.rest], [{ p: 20, mu: 0.4 }, M.C], [{ p: 150, mu: 0.4 }, M.D], [{ p: 20, mu: 0.4 }, M.down]]) {
    for (const l of fbdLayout(s, m, view).labels) assert.equal(l.leader, null, `${view} ${s.p} ${m.mode}: ${l.letter}${l.sub} needed a leader`);
  }
  let n = 0, lead = 0;
  for (let p = 0; p <= 150; p += 5) for (let k = 0; k <= 80; k += 10) for (const m of Object.values(M)) for (const view of ['ext', 'pt']) {
    for (const l of fbdLayout({ p, mu: k / 100 }, m, view).labels) { n++; if (l.leader) lead++; }
  }
  assert.ok(lead / n < 0.015, `${lead} of ${n} labels needed a leader`);
});
