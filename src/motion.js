import { TH0, TH_C, TH_D, KINETIC_RATIO, MU_A, need, pMin, pMax } from './physics.js';

// The ladder's history, which the inputs alone cannot say: m = { mode: 'rest' | 'slip' | 'C' | 'D', th, dir, hold }.
// th: angle from the floor (rad); dir: sliding direction (-1 A down the wall, theta decreasing; +1 A up; 0 not
// sliding); hold: seconds spent at a stop the ladder slid into (null: no replay pending). Pure: every function returns
// a new object.
export const MOTION_START = Object.freeze({ mode: 'rest', th: TH0, dir: 0, hold: null });
export const HOLD_S = 1.5;            // s at a stop before the replay (Todd chose replay over reset-all)
const RATE_BASE = 0.15;               // rad/s
const RATE_PER_N = 0.005;             // rad/s per newton of drive beyond kinetic friction
const RATE_MAX = 0.4;                 // rad/s: even the hardest push takes about 0.3 s to reach a stop

// After an input change. At rest: P below P_min slides A down (dir -1), above P_max slides A up. At a stop: a push the
// stop cannot hold starts a slide AWAY from it. Band edges hold (inclusive).
export function motionCheck(s, m) {
  const slide = (dir) => ({ mode: 'slip', th: m.th, dir, hold: null });
  if (m.mode === 'rest') {
    if (s.p < pMin(s, m.th)) return slide(-1);
    if (s.p > pMax(s, m.th)) return slide(1);
  }
  if (m.mode === 'C' && s.p > pMax(s, m.th)) return slide(1);
  if (m.mode === 'D' && s.p < pMin(s, m.th)) return slide(-1);
  return { ...m };
}

// Angular speed of a slide: the drive beyond kinetic friction, |W/2 - P tan th| - mu_k P, sets it.
export function motionRate(s, m) {
  const excess = Math.abs(need(s, m.th)) - KINETIC_RATIO * MU_A * s.p;
  return Math.min(RATE_MAX, RATE_BASE + RATE_PER_N * excess);
}

// The replay is cancelled (a slider moved during the hold): the ladder stays at the stop.
export function motionCancelHold(m) {
  return { ...m, hold: null };
}

// One time step (dt in s). A slide advances th; it stops where it is when the drive no longer points its way or no
// longer beats kinetic friction (the caller re-checks it); a stop ends a slide moving INTO it and starts the hold.
// At a stop with a hold pending, HOLD_S later the ladder is back at 3-4-5 at rest, P and mu unchanged, and re-checked.
export function motionStep(s, m, dt) {
  if ((m.mode === 'C' || m.mode === 'D') && m.hold !== null) {
    const hold = m.hold + dt;
    return hold >= HOLD_S ? motionCheck(s, MOTION_START) : { ...m, hold };
  }
  if (m.mode !== 'slip') return { ...m };
  const nd = need(s, m.th);
  if (nd * m.dir >= 0 || Math.abs(nd) - KINETIC_RATIO * MU_A * s.p <= 0) return { mode: 'rest', th: m.th, dir: 0, hold: null };
  const th = m.th + m.dir * motionRate(s, m) * dt;
  if (m.dir < 0 && th <= TH_C) return { mode: 'C', th: TH_C, dir: 0, hold: 0 };
  if (m.dir > 0 && th >= TH_D) return { mode: 'D', th: TH_D, dir: 0, hold: 0 };
  return { mode: 'slip', th, dir: m.dir, hold: null };
}
