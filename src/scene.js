import { el, clear, text, COLORS } from './svg.js';
import { forces, W, L_M } from './physics.js';
import { forceText } from './controls.js';

// The figure, viewBox 0 0 740 340, three parts side by side:
//   x 0-310    the scene: floor (y 300) and wall (face x 290), the side-view metal ladder AB, stops C (floor curb) and
//              D (wall ledge), the push P at B;
//   x 316-372  the f_A gauge: vertical, up = up, zero mid-way, bar = f_A, green markers at +/- mu_A N_A;
//   x 380-740  the free-body diagram of AB, extended (forces where they act) or as a point.
// Texts are class t; every measured graphic is a top-level g; decoration (sky, floor, wall, the ladder rail, the slide
// arrow, leader lines, arrows over label letters) is class bg or vb. Titles are HTML above the figure.
const PX_M = 52;                 // scene units per metre
const WALL_X = 290;              // wall face
const FLOOR_Y = 300;             // floor line
const RAIL_W = 9;                // ladder rail thickness (units)
const HOLE_FIRST = 0.25;         // m: the first rung from B
const HOLE_STEP = 0.3;          // m between rungs (a hole at each)
const HOLE_END = 0.15;          // m: no hole closer than this to A
const CAPTION = 16;
const LETTER = 18;
const SUB = 13;
const SMALL = 14;

export const FBD_EXT = { bx: 420, by: 270, R: 230, k: 0.55 };   // B, rail length, units per newton
export const FBD_PT = { cx: 560, cy: 170, k: 0.75 };
export const FBD_BOX = { x0: 384, x1: 736, y0: 4, y1: 318 };    // where FBD labels and arrows may go
export const GAUGE = { x: 330, w: 28, zeroY: 180, k: 1.1, top: 36, bottom: 324 };   // +/- 130 N

export const SCENE_TRACKS = [
  { sel: 'g.force-W', measure: 'height', want: () => Number((W * FBD_EXT.k).toFixed(6)) }
];

// The ladder in the scene at angle th: B on the floor, A on the wall (axis end points), holes along the drawn rail.
export function sceneLadder(th) {
  const c = Math.cos(th), s = Math.sin(th), len = L_M * PX_M;
  const bx = WALL_X - len * c, ay = FLOOR_Y - len * s;
  return { bx, by: FLOOR_Y, ax: WALL_X, ay, holes: railHoles(bx, FLOOR_Y, WALL_X, ay, PX_M) };
}

function railHoles(x1, y1, x2, y2, perM) {
  const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, out = [];
  for (let d = HOLE_FIRST * perM; d < len - HOLE_END * perM; d += HOLE_STEP * perM) out.push({ x: x1 + ux * d, y: y1 + uy * d });
  return out;
}

export function arrowPoints(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const ux = dx / len, uy = dy / len, px = -uy, py = ux;
  const head = Math.min(16, len * 0.55), hw = 8, tw = 1.6, sw = 3.6, notch = 3;
  const bx = x2 - ux * head, by = y2 - uy * head;
  const pts = [[x1 + px * tw, y1 + py * tw], [bx + px * sw, by + py * sw], [bx + ux * notch + px * hw, by + uy * notch + py * hw],
    [x2, y2], [bx + ux * notch - px * hw, by + uy * notch - py * hw], [bx - px * sw, by - py * sw], [x1 - px * tw, y1 - py * tw]];
  return pts.map(p => p.map(c => Number(c.toFixed(2))).join(',')).join(' ');
}

function boxOfArrow(a) {
  const pts = arrowPoints(a.x1, a.y1, a.x2, a.y2).split(' ').map(q => q.split(',').map(Number));
  return { x0: Math.min(...pts.map(q => q[0])), x1: Math.max(...pts.map(q => q[0])), y0: Math.min(...pts.map(q => q[1])), y1: Math.max(...pts.map(q => q[1])) };
}

// The gauge for state (s, m): every value is a y in the figure.
export function gaugeView(s, m) {
  const F = forces(s, m), Y = (f) => GAUGE.zeroY - f * GAUGE.k, fy = Y(F.f);
  return { zeroY: GAUGE.zeroY, barY0: Math.min(GAUGE.zeroY, fy), barY1: Math.max(GAUGE.zeroY, fy),
    limUpY: Y(F.fmax), limDownY: Y(-F.fmax), kinetic: F.kinetic };
}

// ---- label placement ------------------------------------------------------------------------------------------------
// A label is anchored at its middle: letter LETTER units, optional subscript SUB, the arrow-over-letter above it.
function labelBox(x, y, sub) {
  const half = (13 + (sub ? 9 : 0)) / 2 + 2;
  return { x0: x - half, x1: x + half + (sub ? 2 : 0), y0: y - 22, y1: y + 8 };
}
const hits = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
function overlap(b, boxes) {
  let t = (b.x0 < FBD_BOX.x0 || b.x1 > FBD_BOX.x1 || b.y0 < FBD_BOX.y0 || b.y1 > FBD_BOX.y1) ? 1e6 : 0;
  for (const o of boxes) if (hits(b, o)) t += (Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)) * (Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0));
  return t;
}
// Spots beside an axis-aligned arrow at several points along it, then past its tip and tail, then a second ring.
function labelCandidates(a) {
  const out = [], ts = [0.5, 0.35, 0.65, 0.2, 0.8, 1, 0], P = (t) => [a.x1 + (a.x2 - a.x1) * t, a.y1 + (a.y2 - a.y1) * t];
  if (Math.abs(a.y2 - a.y1) < 1) {
    const sx = Math.sign(a.x2 - a.x1) || 1;
    for (const dy of [-17, 31]) for (const t of ts) out.push([P(t)[0], a.y1 + dy]);
    for (const dy of [-17, 31]) out.push([a.x2 + sx * 14, a.y1 + dy], [a.x1 - sx * 14, a.y1 + dy]);   // above/below, just past an end
    out.push([a.x2 + sx * 22, a.y1 + 7], [a.x1 - sx * 22, a.y1 + 7]);
    for (const dy of [-35, 49, -53]) for (const t of ts) out.push([P(t)[0], a.y1 + dy]);
  } else {
    const sy = Math.sign(a.y2 - a.y1);
    for (const dx of [25, -25]) for (const t of ts) out.push([a.x1 + dx, P(t)[1] + 7]);
    for (const dx of [25, -25]) out.push([a.x1 + dx, a.y2 + sy * 14 + 7], [a.x1 + dx, a.y1 - sy * 14 + 7]);   // beside, just past an end
    out.push([a.x2, sy > 0 ? a.y2 + 30 : a.y2 - 12], [a.x1, sy > 0 ? a.y1 - 12 : a.y1 + 30]);
    for (const dx of [42, -42, 60, -60]) for (const t of ts) out.push([a.x1 + dx, P(t)[1] + 7]);
  }
  return out;
}
// Places each arrow's label where its box touches nothing already placed; failing that (a very short arrow in a crowd),
// on a ring further out with a thin leader line to the arrow's middle; failing that, where it touches least.
function placeLabels(arrows, boxes) {
  const labels = [];
  for (const a of arrows) {
    const [letter, sub, color] = a.label;
    let best = null, bestScore = Infinity;
    for (const [x, y] of labelCandidates(a)) {
      const sc = overlap(labelBox(x, y, sub), boxes);
      if (sc < bestScore) { best = [x, y]; bestScore = sc; if (sc === 0) break; }
    }
    let leader = null;
    if (bestScore > 0) {
      const mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2;
      for (const r of [46, 62, 80, 100]) {
        for (let k = 0; k < 16 && bestScore > 0; k++) {
          const ang = k * Math.PI / 8, x = mx + r * Math.cos(ang), y = my + r * Math.sin(ang) + 7;
          const sc = overlap(labelBox(x, y, sub), boxes);
          if (sc === 0) { best = [x, y]; bestScore = 0; leader = [mx, my, x, y - 7]; }
        }
        if (bestScore === 0) break;
      }
    }
    const [x, y] = best.map(v => Number(v.toFixed(2)));
    const box = labelBox(x, y, sub);
    boxes.push(box);
    labels.push({ x, y, letter, sub, color, box, leader });
  }
  return labels;
}

// ---- the free-body diagram as data ---------------------------------------------------------------------------------
// fbdLayout(s, m, view) -> { arrows: [{ cls, grad, x1, y1, x2, y2, label }], labels: [...], body }. Pure.
// Same-direction forces at one point are tip-to-tail: N_C after P at B; N_D after a downward f_A at A (and in the point
// view the vertical chains: up N_B then an upward f_A; down W then a downward f_A then N_D).
export function fbdLayout(s, m, view) {
  const F = forces(s, m), fGrad = F.kinetic ? 'grad-fk' : 'grad-fs', fCol = (F.kinetic ? COLORS.fk : COLORS.fs)[1];
  const fShown = Number(forceText(F.f).replace('−', '-')) !== 0;
  const arrows = [], add = (cls, grad, x1, y1, x2, y2, label) => {
    if (Math.hypot(x2 - x1, y2 - y1) >= 1) arrows.push({ cls, grad, x1, y1, x2, y2, label });
  };
  const boxes = [], captions = [];
  let body;
  if (view === 'pt') {
    const { cx, cy, k } = FBD_PT;
    body = { kind: 'pt', cx, cy, captions };
    boxes.push({ x0: cx - 9, x1: cx + 9, y0: cy - 9, y1: cy + 9 });
    add('force-P', 'grad-T', cx, cy, cx + F.P * k, cy, ['P', '', COLORS.T[1]]);
    add('force-NC', 'grad-NC', cx + F.P * k, cy, cx + (F.P + F.NC) * k, cy, ['N', 'C', COLORS.NC[1]]);
    add('force-NA', 'grad-N', cx, cy, cx - F.NA * k, cy, ['N', 'A', COLORS.N[1]]);
    const up = cy - F.NB * k;
    let dn = cy + W * k;
    add('force-NB', 'grad-N', cx, cy, cx, up, ['N', 'B', COLORS.N[1]]);
    add('force-W', 'grad-W', cx, cy, cx, dn, ['W', '', COLORS.W[1]]);
    if (fShown && F.f > 0) add('force-f', fGrad, cx, up, cx, up - F.f * k, ['f', 'A', fCol]);
    if (fShown && F.f < 0) { add('force-f', fGrad, cx, dn, cx, dn - F.f * k, ['f', 'A', fCol]); dn -= F.f * k; }
    add('force-ND', 'grad-NC', cx, dn, cx, dn + F.ND * k, ['N', 'D', COLORS.NC[1]]);
  } else {
    const { bx, by, R, k } = FBD_EXT, c = Math.cos(F.th), sn = Math.sin(F.th);
    const ax = bx + R * c, ay = by - R * sn, gx = (bx + ax) / 2, gy = (by + ay) / 2;
    const cap = (txt, x, y) => captions.push({ text: txt, x, y, box: { x0: x - 8, x1: x + 8, y0: y - 15, y1: y + 4 } });
    cap('B', bx - 4, by + 24); cap('A', ax + 18, ay + 5); cap('G', gx - 22 * sn, gy - 22 * c + 5);
    body = { kind: 'ext', bx, by, ax, ay, gx, gy, captions, holes: railHoles(bx, by, ax, ay, R / L_M) };
    for (const q of captions) boxes.push(q.box);
    const n = Math.ceil(R / 4);
    for (let i = 0; i <= n; i++) { const x = bx + (ax - bx) * i / n, y = by + (ay - by) * i / n; boxes.push({ x0: x - 7, x1: x + 7, y0: y - 7, y1: y + 7 }); }
    add('force-P', 'grad-T', bx, by, bx + F.P * k, by, ['P', '', COLORS.T[1]]);
    add('force-NC', 'grad-NC', bx + F.P * k, by, bx + (F.P + F.NC) * k, by, ['N', 'C', COLORS.NC[1]]);
    add('force-NB', 'grad-N', bx, by, bx, by - F.NB * k, ['N', 'B', COLORS.N[1]]);
    add('force-NA', 'grad-N', ax, ay, ax - F.NA * k, ay, ['N', 'A', COLORS.N[1]]);
    const f2 = ay - F.f * k;
    if (fShown) add('force-f', fGrad, ax, ay, ax, f2, ['f', 'A', fCol]);
    const d0 = fShown && F.f < 0 ? f2 : ay;
    add('force-ND', 'grad-NC', ax, d0, ax, d0 + F.ND * k, ['N', 'D', COLORS.NC[1]]);
    add('force-W', 'grad-W', gx, gy, gx, gy + W * k, ['W', '', COLORS.W[1]]);
  }
  for (const a of arrows) boxes.push(boxOfArrow(a));
  return { arrows, labels: placeLabels(arrows, boxes), body };
}

// ---- drawing -------------------------------------------------------------------------------------------------------
function sceneDefs(svg) {
  const defs = el('defs', {}, svg);
  const clip = el('clipPath', { id: 'scene-clip' }, defs);
  el('rect', { x: 0, y: 0, width: WALL_X, height: FLOOR_Y }, clip);
  for (const k of ['T', 'fs', 'fk', 'N', 'W', 'NC']) {
    const lg = el('linearGradient', { id: `grad-${k}`, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': COLORS[k][0] }, lg);
    el('stop', { offset: 1, 'stop-color': COLORS[k][1] }, lg);
  }
  const f = el('filter', { id: 'arrow-shadow', x: '-30%', y: '-30%', width: '160%', height: '160%' }, defs);
  el('feDropShadow', { dx: 0, dy: 1.5, stdDeviation: 1.2, 'flood-opacity': 0.3 }, f);
  // Codex images (assets/): the smooth floor seen edge-on, the plaster wall.
  const fl = el('pattern', { id: 'floor-img', patternUnits: 'userSpaceOnUse', x: 0, y: FLOOR_Y, width: 310, height: 40 }, defs);
  el('image', { href: '{{asset:floor_smooth.webp}}', x: 0, y: 0, width: 310, height: 40, preserveAspectRatio: 'none' }, fl);
  const wl = el('pattern', { id: 'wall-img', patternUnits: 'userSpaceOnUse', x: WALL_X, y: 0, width: 20, height: 340 }, defs);
  el('image', { href: '{{asset:wall.webp}}', x: 0, y: 0, width: 20, height: 340, preserveAspectRatio: 'none' }, wl);
}

function sceneArrow(svg, a, extra = '') {
  const pts = arrowPoints(a.x1, a.y1, a.x2, a.y2);
  if (!pts) return null;
  const g = el('g', { class: `g force ${a.cls}${extra}`, filter: 'url(#arrow-shadow)' }, svg);
  el('line', { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, stroke: 'none' }, g);
  el('polygon', { points: pts, fill: `url(#${a.grad})`, stroke: 'rgba(0,0,0,0.25)', 'stroke-width': 0.6, 'stroke-linejoin': 'round' }, g);
  return g;
}

function caption(svg, x, y, str, opts = {}) {
  const t = text(svg, x, y, str, { size: CAPTION, ...opts });
  t.setAttribute('class', 't');
  return t;
}

function drawLabel(svg, l) {
  if (l.leader) {
    const g = el('g', { class: 'vb leader' }, svg);
    el('line', { x1: l.leader[0], y1: l.leader[1], x2: l.leader[2], y2: l.leader[3], stroke: l.color, 'stroke-width': 1, 'stroke-dasharray': '2 2' }, g);
  }
  const t = text(svg, l.x, l.y, l.letter, { size: LETTER, italic: true, serif: true, fill: l.color, anchor: 'middle' });
  t.setAttribute('class', 't');
  if (l.sub) { const ts = el('tspan', { 'font-size': SUB, 'font-style': 'normal', dy: 4 }, t); ts.textContent = l.sub; }
  const g = el('g', { class: 'vb' }, svg);
  el('path', { d: `M${l.x - 7} ${l.y - 16} h12 m-3 -3 l3 3 l-3 3`, stroke: l.color, 'stroke-width': 1.4, fill: 'none' }, g);
}

// The side-view metal ladder: dark edge, light face, a highlight, a hole at each rung. Decoration (vb): its diagonal
// bounding box would swallow every label near it; labels are kept off it by placement (tests).
function drawRail(svg, x1, y1, x2, y2, holes, bg, cls, opacity = 1) {
  const g = el('g', { class: `vb ${cls}`, opacity }, svg);
  const len = Math.hypot(x2 - x1, y2 - y1), px = -(y2 - y1) / len, py = (x2 - x1) / len, o = RAIL_W * 0.22;
  const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  // The brushed-aluminium image (Codex), laid along the rail: brushing runs with the ladder.
  const pat = el('pattern', { id: `alu-${cls}`, patternUnits: 'userSpaceOnUse', width: Number(len.toFixed(2)), height: RAIL_W,
    patternTransform: `translate(${x1} ${y1}) rotate(${Number(ang.toFixed(4))}) translate(0 ${-RAIL_W / 2})` }, el('defs', {}, g));
  el('image', { href: '{{asset:aluminum.webp}}', x: 0, y: 0, width: Number(len.toFixed(2)), height: RAIL_W, preserveAspectRatio: 'none' }, pat);
  el('line', { x1, y1, x2, y2, stroke: '#5f6670', 'stroke-width': RAIL_W, 'stroke-linecap': 'round' }, g);
  el('line', { x1, y1, x2, y2, stroke: `url(#alu-${cls})`, 'stroke-width': RAIL_W - 2.4, 'stroke-linecap': 'round' }, g);
  el('line', { x1: x1 + px * o, y1: y1 + py * o, x2: x2 + px * o, y2: y2 + py * o, stroke: '#e9edf1', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, g);
  for (const h of holes) el('circle', { cx: Number(h.x.toFixed(2)), cy: Number(h.y.toFixed(2)), r: 2, fill: bg, stroke: '#4a5059', 'stroke-width': 1 }, g);
  return g;
}

// The hand pushing B toward the wall (Codex, flat palm, mirrored so the palm faces right): 80 units tall, its palm edge
// (the image's right edge, 72% down) against B's foot at (bx - 3, 288), turned 13 degrees so the forearm is level.
// Clipped to the scene; decoration (vb). It replaces the original's P arrow in the scene (P stays in the FBD).
const HAND_H = 80;
const HAND_CROP = { w: 312, h: 360, palmY: 0.72 };
export function sceneHand(th) {
  const L = sceneLadder(th), h = HAND_H, w = h * HAND_CROP.w / HAND_CROP.h, px = L.bx - 3, py = 288, a = 13 * Math.PI / 180;
  const x = px - w, y = py - HAND_CROP.palmY * h, c = Math.cos(a), sn = Math.sin(a);
  const rot = (u, v) => [px + (u - px) * c - (v - py) * sn, py + (u - px) * sn + (v - py) * c];
  const samples = [];
  for (let u = x; u <= px; u += 3) for (let v = y; v <= y + h; v += 3) {
    const p = rot(u, v);
    if (p[0] >= 0 && p[1] <= FLOOR_Y) samples.push(p);              // only what the clip lets through
  }
  return { palmX: px, palmY: py, x, y, w, h, samples };
}
function drawHand(svg, th) {
  const hb = sceneHand(th);
  const g = el('g', { class: 'vb hand', 'clip-path': 'url(#scene-clip)' }, svg);
  el('image', { href: '{{asset:hand_push.webp}}', x: Number(hb.x.toFixed(2)), y: Number(hb.y.toFixed(2)), width: Number(hb.w.toFixed(2)), height: hb.h,
    preserveAspectRatio: 'none', transform: `rotate(13 ${Number(hb.palmX.toFixed(2))} ${hb.palmY})` }, g);
}
// The scene's captions as boxes (16-unit text; the floor note 14), for the hand test.
export function SCENE_CAPTIONS(th) {
  const L = sceneLadder(th), cx = WALL_X - 4.4 * PX_M - RAIL_W / 2, dy = FLOOR_Y - 3.5 * PX_M - RAIL_W / 2;
  return [
    { text: 'C', x0: cx - 32, x1: cx - 20, y0: 309, y1: 326 },
    { text: 'B', x0: L.bx - 6, x1: L.bx + 6, y0: 309, y1: 326 },
    { text: 'no friction at B', x0: 170, x1: 284, y0: 323, y1: 338 },
    { text: 'A', x0: WALL_X - 34, x1: WALL_X - 22, y0: L.ay - 9, y1: L.ay + 8 },
    { text: 'D', x0: WALL_X - 16, x1: WALL_X - 4, y0: dy - 27, y1: dy - 10 }
  ];
}

function sceneWorld(svg, s, m) {
  el('rect', { class: 'bg sky', x: 0, y: 0, width: WALL_X, height: FLOOR_Y, fill: COLORS.sky }, svg);
  el('rect', { class: 'bg floor', x: 0, y: FLOOR_Y, width: 310, height: 40, fill: 'url(#floor-img)' }, svg);
  el('rect', { class: 'bg wall', x: WALL_X, y: 0, width: 20, height: 340, fill: 'url(#wall-img)' }, svg);
  const edge = el('g', { class: 'bg edges' }, svg);
  el('line', { x1: 0, y1: FLOOR_Y, x2: WALL_X, y2: FLOOR_Y, stroke: '#5b616b', 'stroke-width': 1.5 }, edge);
  el('line', { x1: WALL_X, y1: 0, x2: WALL_X, y2: FLOOR_Y, stroke: '#5b616b', 'stroke-width': 1.5 }, edge);
  // Stop C: a low curb on the floor where B is 4.4 m from the wall; stop D: a ledge on the wall where A is 3.5 m up.
  const cx = WALL_X - 4.4 * PX_M - RAIL_W / 2;
  drawHand(svg, m.th);   // under the curb and the ladder: the palm meets B's foot
  el('rect', { class: 'g stop-C', x: Number((cx - 16).toFixed(2)), y: FLOOR_Y - 9, width: 16, height: 9, rx: 2, fill: COLORS.NC[0], stroke: '#6b5205', 'stroke-width': 0.8 }, svg);
  caption(svg, Number((cx - 20).toFixed(2)), 322, 'C', { weight: 700, anchor: 'end', fill: '#6b5205' });
  caption(svg, 284, 334, 'no friction at B', { size: SMALL, anchor: 'end', fill: COLORS.muted });   // mu_B = 0
  const dy = FLOOR_Y - 3.5 * PX_M - RAIL_W / 2;
  el('rect', { class: 'g stop-D', x: WALL_X - 20, y: Number((dy - 10).toFixed(2)), width: 20, height: 10, rx: 2, fill: COLORS.NC[0], stroke: '#6b5205', 'stroke-width': 0.8 }, svg);
  caption(svg, WALL_X - 10, Number((dy - 14).toFixed(2)), 'D', { weight: 700, anchor: 'middle', fill: '#6b5205' });

  const L = sceneLadder(m.th), r = RAIL_W / 2;
  // The rail's end centres sit half a rail above the floor and half a rail off the wall, so the rail rests ON them.
  const b = [L.bx, FLOOR_Y - r], a = [WALL_X - r, L.ay];
  // Holes at the rung positions of the 5 m ladder, carried onto the drawn rail by their fraction of the length.
  const holes = L.holes.map(h => { const t = (h.x - L.bx) / (L.ax - L.bx); return { x: b[0] + (a[0] - b[0]) * t, y: b[1] + (a[1] - b[1]) * t }; });
  drawRail(svg, Number(b[0].toFixed(2)), b[1], a[0], Number(a[1].toFixed(2)), holes, COLORS.sky, 'ladder');
  caption(svg, Number((L.bx).toFixed(2)), 322, 'B', { italic: true, serif: true, anchor: 'middle' });
  caption(svg, WALL_X - 28, Number((L.ay + 4).toFixed(2)), 'A', { italic: true, serif: true, anchor: 'middle' });
  if (m.mode === 'slip') {
    const g = el('g', { class: 'vb slide-dir' }, svg), y0 = L.ay + (m.dir < 0 ? 6 : -6), y1 = y0 + (m.dir < 0 ? 26 : -26), h = m.dir < 0 ? -7 : 7;
    el('path', { d: `M300 ${y0.toFixed(2)} V${y1.toFixed(2)} M295 ${(y1 + h).toFixed(2)} L300 ${y1.toFixed(2)} L305 ${(y1 + h).toFixed(2)}`,
      fill: 'none', stroke: COLORS.fs[1], 'stroke-width': 2 }, g);
  }
}

function sceneGauge(svg, s, m) {
  const g = gaugeView(s, m), X = GAUGE.x;
  el('rect', { class: 'bg gauge-track', x: X, y: GAUGE.top, width: GAUGE.w, height: GAUGE.bottom - GAUGE.top, rx: 14, fill: '#eceff3', stroke: '#cfd5dd' }, svg);
  el('rect', { class: 'bg gauge-zone', x: X, y: g.limUpY, width: GAUGE.w, height: Number((g.limDownY - g.limUpY).toFixed(3)), fill: 'rgba(42,143,60,0.16)' }, svg);
  el('line', { class: 'bg gauge-zero', x1: X - 4, y1: g.zeroY, x2: X + GAUGE.w + 4, y2: g.zeroY, stroke: COLORS.ink, 'stroke-width': 1 }, svg);
  if (g.barY1 - g.barY0 > 0.05) {
    el('rect', { class: `g gauge-bar${g.kinetic ? ' kinetic' : ''}`, x: X + 6, y: Number(g.barY0.toFixed(3)), width: GAUGE.w - 12,
      height: Number((g.barY1 - g.barY0).toFixed(3)), rx: 5, fill: `url(#${g.kinetic ? 'grad-fk' : 'grad-fs'})` }, svg);
  }
  for (const [cls, y] of [['lim-up', g.limUpY], ['lim-down', g.limDownY]]) {
    el('rect', { class: `g gauge-${cls}`, x: X - 4, y: Number((y - 2).toFixed(3)), width: GAUGE.w + 8, height: 4, rx: 2, fill: '#2a8f3c' }, svg);
  }
  caption(svg, X + GAUGE.w / 2, Number((g.limUpY - 6).toFixed(3)), 'up', { size: SMALL, anchor: 'middle', fill: '#1e6b2e' });
  caption(svg, X + GAUGE.w / 2, Number((g.limDownY + 17).toFixed(3)), 'down', { size: SMALL, anchor: 'middle', fill: '#1e6b2e' });
}

function sceneFbd(svg, s, m, view) {
  const L = fbdLayout(s, m, view);
  el('rect', { class: 'bg fbd-area', x: 380, y: 0, width: 360, height: 340, fill: '#fbfcfd', stroke: '#e3e6ea' }, svg);
  if (L.body.kind === 'ext') {
    const b = L.body;
    drawRail(svg, b.bx, b.by, Number(b.ax.toFixed(2)), Number(b.ay.toFixed(2)), b.holes, '#fbfcfd', 'fbd-rail', 0.7);
    const gp = el('g', { class: 'vb g-point' }, svg);
    el('circle', { cx: Number(b.gx.toFixed(2)), cy: Number(b.gy.toFixed(2)), r: 3, fill: COLORS.ink }, gp);
    for (const q of b.captions) caption(svg, Number(q.x.toFixed(2)), Number(q.y.toFixed(2)), q.text, { italic: true, serif: true, anchor: 'middle' });
  } else {
    const guide = el('g', { class: 'vb axes' }, svg);
    el('line', { x1: 388, y1: L.body.cy, x2: 732, y2: L.body.cy, stroke: '#d5dae1', 'stroke-dasharray': '4 4' }, guide);
    el('line', { x1: L.body.cx, y1: 6, x2: L.body.cx, y2: 316, stroke: '#d5dae1', 'stroke-dasharray': '4 4' }, guide);
  }
  for (const a of L.arrows) sceneArrow(svg, a);
  for (const l of L.labels) drawLabel(svg, l);
  if (L.body.kind === 'pt') {
    const p = el('g', { class: 'g point' }, svg);
    el('circle', { cx: L.body.cx, cy: L.body.cy, r: 7, fill: COLORS.ink, stroke: '#ffffff', 'stroke-width': 2 }, p);
  }
  caption(svg, 560, 334, 'All forces drawn to the same scale', { size: SMALL, anchor: 'middle', fill: COLORS.muted });
}

// render(s, m, opts) clears the figure and redraws it. opts.view: 'ext' (default) or 'pt' (a view choice, not an input).
export function createScene(svg) {
  return {
    render(s, m, opts = {}) {
      clear(svg);
      sceneDefs(svg);
      sceneWorld(svg, s, m);
      sceneGauge(svg, s, m);
      sceneFbd(svg, s, m, opts.view === 'pt' ? 'pt' : 'ext');
    }
  };
}
