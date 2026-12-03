// Scene screenshot di balik ?shot=title|play|drift|finish (&seed=1).
// Tiap scene memainkan aturan asli maju dari world fresh dengan autopilot
// (player dikemudikan autopilot yang sama seperti AI) selama N detik tetap,
// jadi frame-nya sama tiap run dengan seed yang sama.
import { CONFIG } from './config.js';
import { autopilotInput, createWorld, stepWorld, startRace } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = CONFIG.step;

// Jalankan langkah tetap sampai predikat terpenuhi atau batas langkah habis.
function runUntil(world, pred, maxSteps, drivePlayer = true) {
  let n = 0;
  while (n < maxSteps && !pred(world)) {
    const ctrl = drivePlayer ? autopilotInput(world, world.player, STEP) : { throttle: false, brake: false, steer: 0, drift: false, boost: false };
    stepWorld(world, STEP, ctrl);
    n++;
  }
  return n;
}

// Scene title: grid di garis start, kamera zoom penuh (diatur renderer).
function stageTitle(world) {
  return { screen: SCREEN_TITLE };
}

// Scene play: balapan sampai player masuk lap 2 DAN pack 6 mobil merapat
// (selisih s ujung-ke-ujung < 650 unit) saat pack melaju di straight bawah,
// supaya keenam mobil terlihat dalam satu frame, tidak tertutup tower.
function stagePlay(world) {
  const L = world.track.length;
  startRace(world);
  runUntil(world, (w) => w.state === 'racing', 400); // lewati countdown
  runUntil(world, (w) => w.player.lap >= 2, 14000);
  const spread = (w) => {
    const ss = w.cars.map((c) => c.s);
    return Math.max(...ss) - Math.min(...ss);
  };
  const onStraight = (w) => {
    const s = ((w.player.s % L) + L) % L;
    return s > 150 && s < 1300;
  };
  runUntil(world, (w) => w.player.lap >= 2 && spread(w) < 650 && onStraight(w), 12000);
  return { screen: SCREEN_PLAY };
}

// Scene drift: antar player ke hairpin dengan autopilot, lalu bekukan frame
// tepat saat mobil sedang drift di atas aspal dengan kecepatan tinggi.
function stageDrift(world) {
  startRace(world);
  runUntil(world, (w) => w.state === 'racing', 400);
  // Cari hairpin: kurvatura terbesar.
  let best = 0; let bestK = 0;
  const samples = world.track.samples;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i].curv) > bestK) { bestK = Math.abs(samples[i].curv); best = i; }
  }
  const hairpinS = samples[best].cum;
  runUntil(world, (w) => w.player.s > hairpinS - 500, 14000);
  // Tunggu momen drift: autopilot otomatis drift di hairpin.
  runUntil(world, (w) => {
    const p = w.player;
    return p.drifting && p.speed > 420 && Math.abs(p.d) < 55 && p.s > hairpinS - 500;
  }, 9000);
  // Lanjutkan sebentar dengan autopilot (maks 8 langkah) supaya jejak ban
  // terbentuk — tapi bekukan SELAGI masih drift supaya label DRIFT tampil.
  for (let i = 0; i < 8 && world.player.drifting; i++) {
    stepWorld(world, STEP, autopilotInput(world, world.player, STEP));
  }
  return { screen: SCREEN_PLAY };
}

// Scene finish: balapan penuh sampai player finish (klasemen akhir).
function stageFinish(world) {
  startRace(world);
  runUntil(world, (w) => w.state === 'racing', 400);
  runUntil(world, (w) => w.state === 'finished', 30000);
  // Jaga-jaga: bila autopilot belum finish dalam batas, paksa garis finish.
  if (world.state !== 'finished') {
    world.player.lap = CONFIG.laps + 1;
    world.player.finished = true;
    world.player.finishTime = world.raceTime;
    world.player.totalTime = world.raceTime;
    world.state = 'finished';
  }
  return { screen: SCREEN_FINISH };
}

/**
 * Siapkan `world` (fresh, seed 1) ke scene bernama dan kembalikan layar yang digambar.
 * Nama tak dikenal => title.
 */
export function stageShot(name, world) {
  if (name === 'play') return stagePlay(world);
  if (name === 'drift') return stageDrift(world);
  if (name === 'finish') return stageFinish(world);
  return stageTitle(world);
}
