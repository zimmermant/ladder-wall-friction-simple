import { FIELDS, unitText } from './fields.js';
import { createState } from './state.js';
import { createScene } from './scene.js';
import { createControls, statusView, controlsView, forceText } from './controls.js';
import { parsePresets, describePresets, presetsPinned } from './presets.js';
import { forces } from './physics.js';
import { MOTION_START, motionCheck, motionStep, motionCancelHold } from './motion.js';

const APP_TITLE = 'Ladder AB against a wall';
const ANIM_DT_MAX = 0.05;      // s of real time per frame at most (a hidden tab resumes without a jump)

// Everything is looked up by id here, once. The inputs live in the store; the ladder's history (rest, sliding, at a
// stop, a replay pending) lives in `motion`, stepped by an animation frame loop while it slides or holds at a stop.
function appStart() {
  document.title = APP_TITLE;
  const $ = (id) => document.getElementById(id);

  // Presets from the link: the store starts from (and Reset returns P to) the link's values over the defaults.
  const presets = parsePresets(location.search);
  const state = createState();
  state.set(presets.values);
  const loaded = state.getState();
  const store = createState(loaded);
  const note = describePresets(presetsPinned(presets, loaded));   // the note shows the values the page uses
  const link = $('from-link');
  link.textContent = note;            // text only: the link's own text can never become markup
  link.hidden = note === '';

  const scene = createScene($('fig'));
  const parts = { reset: $('reset'), sliders: {}, readouts: {}, zeros: {}, marks: {} };
  for (const f of FIELDS) {
    parts.sliders[f.key] = $(`${f.id}-slider`);
    parts.readouts[f.key] = $(`${f.id}-readout`);
    if (f.snap) parts.zeros[f.key] = $(`${f.id}-zero`);
    if (f.mark) parts.marks[f.key] = $(`${f.id}-mark`);
  }
  // Reset is handled here, not by the controls: it puts the ladder back at 3-4-5 (P back to its loaded value).
  const controls = createControls($('controls'), { ...store, reset: () => {} }, parts);
  const readout = $('f-readout'), status = $('status'), pin = $('push-pin');
  const viewBtn = { ext: $('view-ext'), pt: $('view-pt') };
  let view = 'ext';                     // a view choice (not an input, not a preset)

  let motion = motionCheck(loaded, MOTION_START);
  let frame = null, last = null;
  const moving = () => motion.mode === 'slip' || ((motion.mode === 'C' || motion.mode === 'D') && motion.hold !== null);

  function draw() {
    const s = store.getState(), F = forces(s, motion), st = statusView(motion);
    scene.render(s, motion, { view });
    controls.render(s);
    const shown = forceText(F.f), zero = Number(shown.replace('−', '-')) === 0;
    const txt = zero ? unitText('0.0', 'N') : `${unitText(forceText(Math.abs(F.f)), 'N')} ${F.f > 0 ? 'up' : 'down'} the wall`;
    if (readout.textContent !== txt) readout.textContent = txt;
    pin.classList.toggle('on', controlsView(s).atPin.p === true);
    if (status.textContent !== st.text) status.textContent = st.text;
    status.setAttribute('class', `status ${st.cls}`);
    // While the ladder moves (a slide, or a hold before a replay that can loop forever) the live regions are busy, so a
    // screen reader announces the state it settles in, not every frame and every replay.
    const busy = String(moving());
    status.setAttribute('aria-busy', busy);
    for (const v of ['ext', 'pt']) {
      viewBtn[v].classList.toggle('on', v === view);
      viewBtn[v].setAttribute('aria-pressed', String(v === view));
    }
  }

  function tick(now) {
    frame = null;
    if (!moving()) { last = null; return; }
    const dt = last === null ? 0 : Math.min(ANIM_DT_MAX, (now - last) / 1000);
    last = now;
    motion = motionStep(store.getState(), motion, dt);
    if (motion.mode === 'rest') motion = motionCheck(store.getState(), motion);   // stopped mid-slide: may go again at once
    if (!moving()) last = null;
    draw();
    schedule();
  }
  function schedule() {
    if (moving() && frame === null && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
  }
  function onInput() {
    motion = motionCheck(store.getState(), motionCancelHold(motion));   // a slider moved: no replay; the ladder stays put
    draw();
    schedule();
  }

  store.subscribe(onInput);
  for (const v of ['ext', 'pt']) viewBtn[v].addEventListener('click', () => { view = v; draw(); });
  parts.reset.addEventListener('click', () => {
    motion = MOTION_START;
    store.reset();
    onInput();                         // also when Reset changed no input: the ladder goes back to 3-4-5
  });

  // Test hook (tests and the browser harness only): run a slide to its end at once, in fixed 1/60 s steps. It stops at
  // a stop with the replay still pending (it does not run the hold), so a test sees the stop state.
  globalThis.__friction = {
    settle() {
      for (let i = 0; i < 100000 && motion.mode === 'slip'; i++) {
        motion = motionStep(store.getState(), motion, 1 / 60);
        if (motion.mode === 'rest') motion = motionCheck(store.getState(), motion);
      }
      draw();
    }
  };

  draw();
  schedule();
}

appStart();
