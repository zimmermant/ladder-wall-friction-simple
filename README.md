# Ladder AB against a wall (simplified)

**Live:** https://zimmermant.github.io/ladder-wall-friction-simple/dist/ladder_wall_friction_simple.html

A simplified version of [Ladder AB against a wall](https://zimmermant.github.io/ladder-wall-friction/dist/ladder_wall_friction.html) for students: **the push P is the only control**. A hand pushes the foot B toward the wall; μ_A is fixed at 0.40, there is no worked calculation, and a slide replays.

B stands on a smooth floor; friction at A is whatever equilibrium needs, f_A = ½W − P tan θ (up the wall while P < 65.4 N, down it beyond). At 3-4-5 the ladder holds for 42.7 N ≤ P ≤ 140.1 N. Too small a push slides A down into stop C; too large slides A up into stop D. At a stop it holds 1.5 s, then starts again from 3-4-5 with P unchanged.

**At a stop the forces are statically indeterminate** (four unknowns, three equations). The sim assumes static friction takes the load first, up to μ_A N_A, and the stop takes the rest, the same rule as the other friction sims. The full version's worked calculation states this; here only this README does.

## Controls

| Control | What it does |
|---|---|
| **Push P** | 0 to 150 N, step 0.5 N. Within 0.75 N of 65.4 N (zero friction at 3-4-5) it lands exactly on it. Moving it during the hold cancels the replay. |
| **Extended / Point** | The free-body diagram's view. |
| **Reset** | The ladder back to 3-4-5, P back to its loaded value. |

URL preset: `?p=20` (too small a push). An old link with `mu=` gets a "Fixed here: μ = 0.40 at A" note.

Open `dist/ladder_wall_friction_simple.html` in any browser: one self-contained file, no server, no network.

## Building and checking

- `npm test` (Node 22): physics, motion and replay, the scene and the hand, the presets note, unit lints, the template, the build.
- `node build.js`: writes `dist/ladder_wall_friction_simple.html` (one offline file, byte-reproducible, ≤ 250 KB).
- `tools/browser-harness.js`: layout checks in a real browser at 1280×720 and 800×750 (see the file's header).
- `node tools/mutations.mjs --coverage --strict`: the mutation audit (cap memory: `NODE_OPTIONS=--max-old-space-size=2048`).

The hand image was generated with Codex image generation; its source is in `assets/source/`.

## License

MIT (see `LICENSE`).
