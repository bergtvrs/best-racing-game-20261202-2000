// Boot + satu loop: input dibaca tiap frame, dunia maju dalam langkah tetap 1/60 dtk,
// renderer menggambar. Layar: title -> countdown 3-2-1-GO -> racing -> finish (+ pause).
//
// ?seed=N menetapkan seed. ?shot=title|play|drift|finish (&seed=N) men-stage scene
// itu, menggambar dua kali, lalu menyalakan window.__shotReady untuk screenshot.
import { CONFIG } from './config.js';
import { createWorld, resetWorld, startRace, stepWorld, EVENT_FINISH, EVENT_LAP, EVENT_OVERTAKE } from './world.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const STEP = CONFIG.step;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

// ---- suara WebAudio sederhana (oscillator, tanpa aset) ----
let audio = null;
function ensureAudio() {
  if (audio) return audio;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    gain.gain.value = 0.0;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    audio = { ctx, osc, gain };
  } catch { audio = null; }
  return audio;
}
function beep(freq, dur = 0.12, vol = 0.12) {
  const a = ensureAudio();
  if (!a) return;
  try {
    const o = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, a.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.ctx.currentTime + dur);
    o.connect(g).connect(a.ctx.destination);
    o.start();
    o.stop(a.ctx.currentTime + dur);
  } catch { /* suara opsional */ }
}
function engineHum(speed, drifting) {
  const a = audio;
  if (!a) return;
  try {
    a.osc.frequency.value = 55 + Math.abs(speed) * 0.16 + (drifting ? 30 : 0);
    a.gain.gain.value = 0.035;
  } catch { /* abaikan */ }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let countdownBeep = 4;

  function announce(message) { status.textContent = message; }

  function beginRace() {
    resetWorld(world, seed);
    startRace(world);
    screen = SCREEN_COUNTDOWN;
    countdownBeep = 4;
    announce('Countdown. 3, 2, 1, GO!');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const click = input.takeClick();
    const anyKey = input.consumeAnyKey();

    if (screen === SCREEN_TITLE && (input.wasPressed('Enter', 'Space') || click || anyKey)) {
      ensureAudio();
      beginRace();
    } else if (screen === SCREEN_FINISH && (input.wasPressed('Enter', 'KeyR', 'Space') || click)) {
      beginRace();
    } else if (screen === SCREEN_PLAY && input.wasPressed('KeyP', 'Escape')) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && input.wasPressed('KeyP', 'Escape', 'Enter', 'Space')) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if ((screen === SCREEN_PLAY || screen === SCREEN_PAUSED) && input.wasPressed('KeyR')) {
      beginRace();
    }

    if (screen === SCREEN_TITLE) {
      // Backdrop hidup: dunia jalan pelan tanpa balapan (demo AI parade).
      world.time += STEP;
    } else if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (screen === SCREEN_COUNTDOWN) {
          const before = Math.ceil(world.countdown);
          stepWorld(world, STEP, input.race());
          const after = Math.ceil(world.countdown);
          if (after < before && after >= 1) beep(440, 0.1);
          if (world.state === 'racing') {
            screen = SCREEN_PLAY;
            beep(880, 0.25, 0.16);
            announce('GO! Lap 1 of 3.');
          }
        } else {
          const events = stepWorld(world, STEP, input.race());
          if (events & EVENT_LAP) { beep(660, 0.15); announce(`Lap ${world.player.lap} of 3.`); }
          if (events & EVENT_OVERTAKE) beep(990, 0.07, 0.08);
          if (events & EVENT_FINISH) {
            screen = SCREEN_FINISH;
            beep(523, 0.2); setTimeout(() => beep(659, 0.2), 180); setTimeout(() => beep(784, 0.35), 360);
            announce(`Finish! Position ${world.player.position} of 6. Best lap ${world.player.bestLap.toFixed(3)}s.`);
          }
          engineHum(world.player.speed, world.player.drifting);
        }
        if (world.state === 'finished' && screen === SCREEN_PLAY) screen = SCREEN_FINISH;
      }
    } else {
      accumulator = 0;
      engineHum(0, false);
    }
    if (screen === SCREEN_COUNTDOWN && world.countdown <= 0 && world.state === 'racing') screen = SCREEN_PLAY;
    renderer.draw(world, screen);
    input.endFrame();
  }

  announce('Krakatau Ring GP. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
