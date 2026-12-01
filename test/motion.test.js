import test from 'node:test';
import assert from 'node:assert/strict';
import { MOTION_START, HOLD_S, motionCheck, motionStep, motionCancelHold, motionRate } from '../src/motion.js';
import { TH0, TH_C, TH_D } from '../src/physics.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
// Steps a state until it leaves 'slip' (or n steps), the way the app's animation loop does (1/60 s frames).
function run(s, m, n = 2000) {
  for (let i = 0; i < n && m.mode === 'slip'; i++) {
    m = motionStep(s, m, 1 / 60);
    if (m.mode === 'rest') m = motionCheck(s, m);
  }
  return m;
}

test('start: the ladder starts at 3-4-5 at rest; holds for 1.5 s at a stop', () => {
  assert.deepEqual({ ...MOTION_START }, { mode: 'rest', th: TH0, dir: 0, hold: null });
  assert.ok(Object.isFrozen(MOTION_START));
  assert.equal(HOLD_S, 1.5);
});

test('start-down / start-up / holds: P 20 N slides A down, P 150 N slides A up, P 50 N holds (mu 0.40)', () => {
  const d = motionCheck({ p: 20, mu: 0.4 }, MOTION_START), u = motionCheck({ p: 150, mu: 0.4 }, MOTION_START);
  assert.equal(d.mode, 'slip'); assert.equal(d.dir, -1); near(d.th, TH0, 'starts where it is');
  assert.equal(u.mode, 'slip'); assert.equal(u.dir, 1);
  assert.equal(motionCheck({ p: 50, mu: 0.4 }, MOTION_START).mode, 'rest');
});

test('band edges are inclusive: P exactly P_min or P_max holds', () => {
  assert.equal(motionCheck({ p: 98.1 / 2.3, mu: 0.4 }, MOTION_START).mode, 'rest');
  assert.equal(motionCheck({ p: 98.1 / 0.7, mu: 0.4 }, MOTION_START).mode, 'rest');
});

test('no jam at mu_A 0.40: P 150 N slides A up from 3-4-5 (tan 36.9 deg = 0.75 > 0.40)', () => {
  assert.equal(motionCheck({ p: 150 }, MOTION_START).mode, 'slip');
});

test('reaches-C / reaches-D: an unchanged push slides all the way to the stop, which starts the hold', () => {
  const c = run({ p: 20, mu: 0.4 }, motionCheck({ p: 20, mu: 0.4 }, MOTION_START));
  assert.deepEqual(c, { mode: 'C', th: TH_C, dir: 0, hold: 0 });
  const d = run({ p: 150, mu: 0.4 }, motionCheck({ p: 150, mu: 0.4 }, MOTION_START));
  assert.deepEqual(d, { mode: 'D', th: TH_D, dir: 0, hold: 0 });
});

test('replay: after HOLD_S at the stop the ladder goes back to 3-4-5 with P and mu unchanged, and slides again', () => {
  const s = { p: 20, mu: 0.4 };
  let m = { mode: 'C', th: TH_C, dir: 0, hold: 0 };
  m = motionStep(s, m, 1.49);
  assert.equal(m.mode, 'C'); near(m.hold, 1.49, 'hold counts up');
  m = motionStep(s, m, 0.02);
  assert.equal(m.mode, 'slip'); assert.equal(m.dir, -1); near(m.th, TH0, 'back at 3-4-5'); assert.equal(m.hold, null);
});

test('replay that holds: if the push now holds at 3-4-5 the ladder comes back to rest', () => {
  const m = motionStep({ p: 50, mu: 0.4 }, { mode: 'D', th: TH_D, dir: 0, hold: 1.4 }, 0.2);
  assert.deepEqual(m, { mode: 'rest', th: TH0, dir: 0, hold: null });
});

test('hold-cancel: a cancelled hold never replays; the ladder stays at the stop', () => {
  const s = { p: 20, mu: 0.4 };
  let m = motionCancelHold({ mode: 'C', th: TH_C, dir: 0, hold: 0.7 });
  assert.equal(m.hold, null);
  for (let i = 0; i < 300; i++) m = motionStep(s, m, 1 / 60);
  assert.deepEqual(m, { mode: 'C', th: TH_C, dir: 0, hold: null });
});

test('leave-C / leave-D: a push the stop cannot hold starts a slide away from it', () => {
  // At mu_A 0.40 no push on the slider leaves C (P_max(theta_C) = 351 N > 150 N); a small one leaves D.
  for (const p of [0, 75, 150]) assert.equal(motionCheck({ p }, { mode: 'C', th: TH_C, dir: 0, hold: null }).mode, 'C', `P ${p}`);
  const d = motionCheck({ p: 30 }, { mode: 'D', th: TH_D, dir: 0, hold: null });  // P_min(theta_D) = 35.54 N
  assert.equal(d.mode, 'slip'); assert.equal(d.dir, -1);
  // and a slide away from D is not stopped by D itself
  const away = motionStep({ p: 30 }, d, 1 / 60);
  assert.equal(away.mode, 'slip'); assert.ok(away.th < TH_D);
});

test('stays-at-stop: a push within the band at the stop keeps the ladder there', () => {
  assert.equal(motionCheck({ p: 60, mu: 0.4 }, { mode: 'C', th: TH_C, dir: 0, hold: null }).mode, 'C');
  assert.equal(motionCheck({ p: 60, mu: 0.4 }, { mode: 'D', th: TH_D, dir: 0, hold: null }).mode, 'D');
});

test('mid-slide-rest: a slide stops where it is once the drive no longer beats kinetic friction', () => {
  const m = { mode: 'slip', th: 0.6, dir: -1, hold: null };
  const keep = motionStep({ p: 48, mu: 0.4 }, m, 1 / 60);           // need 16.21 N > mu_k P = 14.4 N
  assert.equal(keep.mode, 'slip'); assert.ok(keep.th < 0.6);
  assert.deepEqual(motionStep({ p: 50, mu: 0.4 }, m, 1 / 60), { mode: 'rest', th: 0.6, dir: 0, hold: null });   // 14.84 < 15.0
  // a push that now drives the other way also stops it (then motionCheck decides)
  assert.equal(motionStep({ p: 150, mu: 0.4 }, m, 1 / 60).mode, 'rest');
});

test('rate: 0.15 rad/s + 0.005 per newton of drive beyond kinetic friction', () => {
  near(motionRate({ p: 20, mu: 0.4 }, { mode: 'slip', th: TH0, dir: -1, hold: null }), 0.29025, 'rate');
  const s = { p: 20, mu: 0.4 }, m0 = { mode: 'slip', th: TH0, dir: -1, hold: null };
  near(motionStep(s, m0, 0.1).th, TH0 - 0.029025, 'one step');
});

test('slide time: from 3-4-5 to a stop takes between 0.3 s and 1.5 s over the slider range', () => {
  for (const [p, mu] of [[0, 0], [20, 0.4], [40, 0.8], [150, 0], [150, 0.4], [145, 0.7]]) {
    const s = { p, mu };
    let m = motionCheck(s, MOTION_START), t = 0;
    if (m.mode !== 'slip') continue;
    while (m.mode === 'slip' && t < 10) { m = motionStep(s, m, 1 / 60); t += 1 / 60; }
    assert.ok(t >= 0.3 && t <= 1.5, `P ${p}, mu ${mu}: ${t.toFixed(2)} s`);
  }
});

test('pure: no function changes the state it is given', () => {
  const m = Object.freeze({ mode: 'slip', th: TH0, dir: -1, hold: null }), h = Object.freeze({ mode: 'C', th: TH_C, dir: 0, hold: 0.2 });
  motionStep({ p: 20, mu: 0.4 }, m, 0.1); motionStep({ p: 20, mu: 0.4 }, h, 0.1); motionCheck({ p: 20, mu: 0.4 }, m); motionCancelHold(h);
});

test('first-frame: a slide leaving a stop is not ended by that stop, even on a zero-length first frame (the app\'s first dt is 0)', () => {
  const d = motionStep({ p: 0 }, { mode: 'slip', th: TH_D, dir: -1, hold: null }, 0);
  assert.equal(d.mode, 'slip');
});
