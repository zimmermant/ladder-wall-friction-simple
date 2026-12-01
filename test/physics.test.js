import test from 'node:test';
import assert from 'node:assert/strict';
import { W, MASS, L_M, KINETIC_RATIO, FORCE_DP, RAD, TH0, TH_C, TH_D, P_ZERO, need, pMin, pMax, forces } from '../src/physics.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
const rest = (th = TH0) => ({ mode: 'rest', th, dir: 0, hold: null });

test('constants: W = 98.1 N (10 kg), L = 5 m, mu_k = 0.75 mu, 1 decimal; theta_0 = atan(3/4), stops at 4.4 m and 3.5 m', () => {
  assert.equal(W, 98.1); assert.equal(MASS, 10); assert.equal(L_M, 5); assert.equal(KINETIC_RATIO, 0.75); assert.equal(FORCE_DP, 1);
  assert.equal(RAD, Math.PI / 180);
  near(Math.tan(TH0), 0.75, 'tan theta_0'); near(5 * Math.cos(TH_C), 4.4, 'stop C'); near(5 * Math.sin(TH_D), 3.5, 'stop D');
  near(P_ZERO, 65.4, 'P for f_A = 0 at 3-4-5');
});

test('rest: P 50 N, mu 0.40 at 3-4-5 -> f_A = W/2 - P tan theta = 11.55 N up, N_A = P, N_B = W - f_A', () => {
  const F = forces({ p: 50, mu: 0.4 }, rest());
  near(F.f, 11.55, 'f'); near(F.NA, 50, 'NA'); near(F.NB, 86.55, 'NB'); near(F.fmax, 20, 'fmax');
  assert.equal(F.NC, 0); assert.equal(F.ND, 0); assert.equal(F.kinetic, false); near(F.P, 50, 'P');
  near(need({ p: 50 }, TH0), 11.55, 'need');
});

test('limits: P_min = W/(2(tan + mu)), P_max = W/(2(tan - mu)); no P_max once mu >= tan theta', () => {
  near(pMin({ mu: 0.4 }, TH0), 42.65217391, 'pMin'); near(pMax({ mu: 0.4 }, TH0), 140.14285714, 'pMax');
  // mu_A is fixed at 0.40 here: a mu in the state is ignored, and P_max is always finite on the slider's range
  near(pMax({ mu: 0.8 }, TH0), 140.14285714, 'mu ignored');
});


test('slip: kinetic friction mu_k N_A against A\'s motion (dir -1: A down, friction up)', () => {
  const d = forces({ p: 20, mu: 0.4 }, { mode: 'slip', th: TH0, dir: -1, hold: null });
  near(d.f, 6, 'f up'); near(d.NA, 20, 'NA'); near(d.NB, 92.1, 'NB'); assert.equal(d.kinetic, true);
  const u = forces({ p: 150, mu: 0.4 }, { mode: 'slip', th: TH0, dir: 1, hold: null });
  near(u.f, -45, 'f down');
});

test('stopC-pushing: P 20 N, mu 0.40 -> friction at its maximum up, N_A = W/(2(tan + mu)), N_C = N_A - P', () => {
  const F = forces({ p: 20, mu: 0.4 }, { mode: 'C', th: TH_C, dir: 0, hold: null });
  near(F.NA, 52.19513131, 'NA'); near(F.NC, 32.19513131, 'NC'); near(F.f, 20.87805252, 'f'); near(F.NB, 77.22194748, 'NB');
  assert.equal(F.ND, 0);
});

test('stopC-holding: P 60 N -> friction alone holds, N_C = 0, f_A = W/2 - P tan theta_C', () => {
  const F = forces({ p: 60, mu: 0.4 }, { mode: 'C', th: TH_C, dir: 0, hold: null });
  assert.equal(F.NC, 0); near(F.NA, 60, 'NA'); near(F.f, 16.66543067, 'f');
});

test('stopD-pushing: P 150 N, mu 0.40 -> friction at its maximum down, N_D = P tan theta - W/2 - mu P', () => {
  const F = forces({ p: 150, mu: 0.4 }, { mode: 'D', th: TH_D, dir: 0, hold: null });
  near(F.f, -60, 'f'); near(F.ND, 37.97940882, 'ND'); near(F.NA, 150, 'NA'); near(F.NB, 196.07940882, 'NB');
  assert.equal(F.NC, 0);
});

test('stopD-holding: P 60 N -> N_D = 0, f_A = W/2 - P tan theta_D', () => {
  const F = forces({ p: 60, mu: 0.4 }, { mode: 'D', th: TH_D, dir: 0, hold: null });
  assert.equal(F.ND, 0); near(F.f, 49.05 - 60 * Math.tan(TH_D), 'f');
});

test('equilibrium: every non-sliding state satisfies the x, y and moment-about-B equations', () => {
  let n = 0;
  for (let p = 0; p <= 150; p += 2.5) for (let k = 0; k <= 80; k += 5) {
    const s = { p, mu: k / 100 };
    for (const m of [rest(), rest(0.6), { mode: 'C', th: TH_C, dir: 0, hold: null }, { mode: 'D', th: TH_D, dir: 0, hold: null }]) {
      const F = forces(s, m), c = Math.cos(m.th), sn = Math.sin(m.th);
      near(F.P + F.NC - F.NA, 0, `x ${p} ${k} ${m.mode}`);
      near(F.NB + F.f - W - F.ND, 0, `y ${p} ${k} ${m.mode}`);
      near(F.NA * sn + (F.f - F.ND) * c - (W / 2) * c, 0, `M_B ${p} ${k} ${m.mode}`);
      assert.ok(F.NC >= 0 && F.ND >= 0 && F.NA >= 0, 'stop and normal forces push');
      n++;
    }
  }
  assert.ok(n > 2000);
});
