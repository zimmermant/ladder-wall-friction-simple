// The physics of a uniform ladder AB: B on a smooth floor (mu_B = 0), A against a vertical wall with friction mu_A,
// pushed at B toward the wall by a horizontal force P. Pure functions of the inputs s = { p, mu } (N, static
// coefficient at A) and of the motion state m = { mode, th, dir, hold } (motion.js): th is the ladder's angle from the
// floor in radians. No DOM.
// Signs: x toward the wall, f_A > 0 UP the wall. Every force is evaluated at the ladder's CURRENT angle.
export const W = 98.1;               // weight of AB in N (m = 10 kg), fixed
export const MASS = 10;              // kg
export const L_M = 5;                // ladder length in m
export const KINETIC_RATIO = 0.75;   // mu_k = 0.75 mu, fixed
export const FORCE_DP = 1;           // decimals printed for every force
export const RAD = Math.PI / 180;    // degrees to radians (one name for every module)

export const TH0 = Math.atan2(3, 4);         // the figure: 4 m along the floor, 3 m up the wall
export const TH_C = Math.acos(4.4 / L_M);    // stop C on the floor: B at most 4.4 m from the wall
export const TH_D = Math.asin(3.5 / L_M);    // stop D on the wall: A at most 3.5 m up
export const P_ZERO = W / (2 * 0.75);        // the push for which f_A = 0 at 3-4-5 (65.4 N)
export const MU_A = 0.4;                     // friction at A, fixed in this simplified variant (no slider)

// The friction at A (+ up) that equilibrium needs with no stop force, from the moment about B:
// N_A L sin th + f_A L cos th - W (L/2) cos th = 0 with N_A = P.
export function need(s, th) {
  return W / 2 - s.p * Math.tan(th);
}

// The pushes static friction can hold at angle th: |W/2 - P tan th| <= mu P.
export function pMin(s, th) {
  return W / (2 * (Math.tan(th) + MU_A));
}
export function pMax(s, th) {
  const d = Math.tan(th) - MU_A;
  return d > 0 ? W / (2 * d) : Infinity;   // mu >= tan th: no push is too big, the ladder jams
}

// Every force on AB. rest: N_A = P, f_A = need. slip: kinetic friction against A's motion (dir -1: A slides down).
// Against stop C (B can go no further from the wall; the stop pushes B toward it, N_C) or stop D (A can go no higher;
// the stop pushes A down, N_D): static friction takes the load first, up to mu N_A, and the stop takes the excess.
// That split is an ASSUMPTION (4 unknowns, 3 equations), the same rule as the earlier friction sims.
export function forces(s, m) {
  const P = s.p, th = m.th, t = Math.tan(th), nd = need(s, th);
  const out = (o) => ({ P, th, NC: 0, ND: 0, kinetic: false, ...o, NB: W - o.f + (o.ND || 0) });
  if (m.mode === 'slip') return out({ NA: P, f: -m.dir * KINETIC_RATIO * MU_A * P, fmax: MU_A * P, kinetic: true });
  if (m.mode === 'C' && nd > MU_A * P) {
    const NA = W / (2 * (t + MU_A));
    return out({ NA, f: MU_A * NA, fmax: MU_A * NA, NC: NA - P });
  }
  if (m.mode === 'D' && nd < -MU_A * P) return out({ NA: P, f: -MU_A * P, fmax: MU_A * P, ND: -nd - MU_A * P });
  return out({ NA: P, f: nd, fmax: MU_A * P });
}
