// Aturan balap tanpa gambar & tanpa browser: trek, mobil, fisika, AI, lap.
// world.step(dt, playerInput) memajukan satu langkah tetap; dunia tidak tahu layar/suara.
import { CONFIG } from './config.js';
import { mulberry32, range } from './random.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_OVERTAKE = 4;
export const EVENT_OFFTRACK = 8;

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrapAngle = (a) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

// ---- trek: Catmull-Rom tertutup, disample rapat + jarak kumulatif + kurvatura ----
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(points) {
  const n = points.length;
  const per = 28; // sample per segmen
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < per; k++) raw.push(catmull(p0, p1, p2, p3, k / per));
  }
  // Jarak kumulatif + tangen + normal + kurvatura per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    samples.push({ x: a[0], y: a[1], tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, cum: total, curv: 0 });
    total += len;
  }
  const m = samples.length;
  for (let i = 0; i < m; i++) {
    const p = samples[(i - 1 + m) % m];
    const c = samples[i];
    const q = samples[(i + 1) % m];
    const a1 = Math.atan2(c.ty, c.tx) - Math.atan2(p.ty, p.tx);
    const a2 = Math.atan2(q.ty, q.tx) - Math.atan2(c.ty, c.tx);
    const ds = Math.max(1, (c.cum - p.cum + total) % total || 1);
    c.curv = clamp((wrapAngle(a1) + wrapAngle(a2)) / 2 / ds, -0.05, 0.05);
  }
  // Batas dunia dari trek + margin.
  let minX = 1e9; let minY = 1e9; let maxX = -1e9; let maxY = -1e9;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return {
    samples, length: total,
    bounds: { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 },
    sectorLen: total / CONFIG.sectors,
  };
}

// Titik trek pada jarak s (dibungkus ke panjang trek).
export function pointAt(track, s) {
  const L = track.length;
  let t = ((s % L) + L) % L;
  const samples = track.samples;
  // Pencarian biner pada cum (monoton naik).
  let lo = 0; let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].cum <= t) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const span = (b.cum - a.cum + L) % L || 1;
  const f = clamp((t - a.cum) / span, 0, 1);
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    angle: Math.atan2(a.ty, a.tx), curv: a.curv, index: lo,
  };
}

// Sample terdekat dari (x, y), dicari di jendela sekitar indeks terakhir (murah).
function nearestSample(track, x, y, hint) {
  const samples = track.samples;
  const m = samples.length;
  let best = hint; let bestD = Infinity;
  // Jendela kecil sudah cukup: mobil bergerak ~10 unit/langkah.
  for (let k = -14; k <= 14; k++) {
    const i = (((hint + k) % m) + m) % m;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  // Bila mobil jauh dari trek (terlempar), cari penuh supaya tidak nyangkut di leg salah.
  if (bestD > 90000) {
    for (let i = 0; i < m; i++) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return best;
}

// ---- dunia ----
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const track = buildTrack(CONFIG.trackPoints);
  const cars = CONFIG.cars.map((def, i) => {
    // Grid: 2 kolom, player paling belakang (posisi 6) supaya ada yang dikejar.
    const row = Math.floor(i / 2);
    const col = i % 2;
    const s0 = -26 - row * 46;
    const d0 = col === 0 ? -26 : 26;
    const p = pointAt(track, s0);
    return {
      id: i, def, name: def.name, color: def.color, accent: def.accent,
      isPlayer: !!def.player, skill: def.skill,
      x: p.x + p.nx * d0, y: p.y + p.ny * d0,
      angle: p.angle, speed: 0, s: s0, d: d0, sample: p.index,
      lap: 1, lapStart: 0, lapTimes: [], bestLap: 0, totalTime: 0,
      finished: false, finishTime: 0, position: i + 1,
      boost: 0, drifting: false, boosting: false, offTrack: false,
      slipstream: false, sectors: 0, sectorIdx: 0,
      targetD: -34 + i * 13.6 + (rng() - 0.5) * 8,
      wobble: rng() * TAU, prevRank: i + 1,
    };
  });
  // Player di belakang: urutkan grid supaya player start P6.
  cars.sort((a, b) => a.id - b.id);
  const player = cars.find((c) => c.isPlayer);
  // Dekorasi infield (pohon + tribun) — posisi tetap dari seed.
  const trees = [];
  const tribunes = [];
  for (let i = 0; i < 90; i++) {
    const x = range(rng, 120, CONFIG.worldW - 120);
    const y = range(rng, 120, CONFIG.worldH - 120);
    const idx = nearestSample(track, x, y, 0);
    const s = track.samples[idx];
    const dd = Math.hypot(s.x - x, s.y - y);
    if (dd < CONFIG.roadHalf + 90) continue; // jangan di atas aspal
    if (dd < CONFIG.roadHalf + 190 && rng() < 0.6) continue; // jarang dekat trek
    trees.push({ x, y, r: 9 + rng() * 12, tone: rng() });
  }
  for (let i = 0; i < 5; i++) {
    const s = range(rng, 0, track.length);
    const p = pointAt(track, s);
    const side = rng() < 0.5 ? 1 : -1;
    tribunes.push({ x: p.x + p.nx * side * (CONFIG.roadHalf + 130), y: p.y + p.ny * side * (CONFIG.roadHalf + 130), angle: p.angle, w: 150, h: 34 });
  }
  const world = {
    track, cars, player, trees, tribunes,
    time: 0, raceTime: 0, countdown: 0, state: 'title',
    finished: false, events: 0,
    tireMarks: [], dust: [],
    ashSeed: 7, rng,
  };
  return world;
}

export function resetWorld(world, seed) {
  const fresh = createWorld(seed);
  Object.keys(world).forEach((k) => delete world[k]);
  Object.assign(world, fresh);
}

// Kecepatan maksimum di tikungan pada jarak s (dari kurvatura).
function cornerSpeed(track, s) {
  const p = pointAt(track, s);
  const k = Math.abs(p.curv);
  if (k < 0.0004) return CONFIG.topSpeed * 1.4;
  return Math.sqrt(CONFIG.latAccel / k);
}

// Autopilot: dipakai AI dan mode screenshot untuk player. Mengembalikan input balap.
export function autopilotInput(world, car, dt) {
  const track = world.track;
  const look = 90 + car.speed * 0.25;
  const ahead = pointAt(track, car.s + look);
  const targetD = car.targetD + Math.sin(world.time * 0.7 + car.wobble) * 8;
  // Koreksi lateral: bila mobil melenceng dari garis, bidik titik yang
  // bergeser berlawanan arah supaya mobil kembali ke racing line.
  const aimD = clamp(targetD + (targetD - car.d) * 1.0, -70, 70);
  const tx = ahead.x + ahead.nx * aimD;
  const ty = ahead.y + ahead.ny * aimD;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 3.0, -1, 1);
  const vCorner = cornerSpeed(track, car.s + 60 + car.speed * 0.5);
  // Rubber-banding: AI di depan player diperlambat, di belakang dipercepat.
  let top = CONFIG.topSpeed * car.skill;
  if (!car.isPlayer) {
    const gap = car.s - world.player.s;
    if (gap > 350) top *= 0.93;
    else if (gap < -350) top *= 1.07;
  }
  const wantSpeed = Math.min(top, vCorner);
  const throttle = car.speed < wantSpeed;
  const brake = car.speed > wantSpeed + 25;
  // Drift di hairpin tajam saat kecepatan masih tinggi.
  const hairpin = Math.abs(pointAt(track, car.s + 40).curv) > 0.0045 && car.speed > 380;
  return { throttle, brake, steer, drift: hairpin, boost: false };
}

function stepCar(world, car, ctrl, dt) {
  const track = world.track;
  const L = track.length;
  // Slipstream: ada rival tepat di depan, sejalur.
  car.slipstream = false;
  for (const other of world.cars) {
    if (other === car || other.finished) continue;
    const gap = other.s - car.s;
    if (gap > 8 && gap < 150 && Math.abs(other.d - car.d) < 42) { car.slipstream = true; break; }
  }
  const k = pointAt(track, car.s).curv;
  const vCorner = Math.abs(k) < 0.0004 ? 9999 : Math.sqrt(CONFIG.latAccel / Math.abs(k));
  let accel = 0;
  if (ctrl.throttle) accel += CONFIG.accel * (car.slipstream ? CONFIG.slipstreamBonus : 1);
  if (ctrl.brake) accel -= CONFIG.brake;
  if (!ctrl.throttle && !ctrl.brake) accel -= car.speed * CONFIG.drag * 0.6;
  accel -= car.speed * CONFIG.drag * 0.35;
  // Boost: burst saat meter cukup.
  car.boosting = false;
  if (ctrl.boost && car.boost > 25 && car.speed > 60) {
    accel += CONFIG.boostAccel;
    car.boost = Math.max(0, car.boost - CONFIG.boostDrain * dt);
    car.boosting = true;
  }
  car.speed = clamp(car.speed + accel * dt, ctrl.brake ? -CONFIG.reverseMax : 0, CONFIG.topSpeed + (car.boosting ? 160 : 0));
  if (car.speed < 0) car.speed = Math.max(car.speed, -CONFIG.reverseMax);

  // Setir: makin cepat makin kecil pengaruhnya; drift = belok tajam + selip.
  const speedFactor = clamp(Math.abs(car.speed) / 200, 0, 1);
  car.drifting = !!ctrl.drift && car.speed > 220 && ctrl.steer !== 0;
  const steerGain = CONFIG.steerMax * (car.drifting ? 1.75 : 1) * speedFactor;
  car.angle = wrapAngle(car.angle + ctrl.steer * steerGain * dt * Math.sign(car.speed || 1));
  if (car.drifting) {
    car.boost = clamp(car.boost + CONFIG.driftFill * dt, 0, 100);
    car.speed *= (1 - 0.12 * dt);
    // Jejak ban.
    if (world.tireMarks.length < 420) {
      world.tireMarks.push({ x: car.x, y: car.y, a: car.angle, life: 1 });
    }
  }

  // Maju; lalu proyeksi ke trek untuk s / d / off-track.
  const prevX = car.x; const prevY = car.y;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  const idx = nearestSample(track, car.x, car.y, car.sample);
  const smp = track.samples[idx];
  const relX = car.x - smp.x; const relY = car.y - smp.y;
  const along = relX * smp.tx + relY * smp.ty;
  car.sample = idx;
  car.d = relX * smp.nx + relY * smp.ny;
  const prevS = car.s;
  car.s = smp.cum + along;
  // s unwrapped: bandingkan dengan prevS modulo L (prevS bisa sudah > 1 lap).
  const prevMod = ((prevS % L) + L) % L;
  let ds = car.s - prevMod;
  if (ds > L / 2) ds -= L;
  else if (ds < -L / 2) ds += L;
  car.s = prevS + ds;
  void prevX; void prevY;

  // Off-track: di luar aspal -> pelan + debu.
  car.offTrack = Math.abs(car.d) > CONFIG.roadHalf + 6;
  if (car.offTrack) {
    if (car.speed > CONFIG.offTrackMax) car.speed = Math.max(CONFIG.offTrackMax, car.speed - 500 * dt);
    if (Math.abs(car.speed) > 60 && world.dust.length < 240 && world.rng() < 0.5) {
      world.dust.push({ x: car.x, y: car.y, life: 0.7, r: 5 + world.rng() * 8 });
    }
  }

  // Masuk tikungan terlalu cepat: grip hilang, mobil melebar ke luar.
  if (Math.abs(k) > 0.0012 && car.speed > vCorner * 1.02) {
    const out = Math.sign(k); // belok kiri (k>0) -> melebar ke kanan (normal +)
    const push = (car.speed - vCorner) * 0.10 * dt;
    car.x += smp.nx * out * push;
    car.y += smp.ny * out * push;
    car.speed *= (1 - 0.20 * dt);
  }

  // Sektor checkpoint.
  const sector = Math.floor((((car.s % L) + L) % L) / track.sectorLen);
  if (sector !== car.sectorIdx) {
    car.sectorIdx = sector;
    car.sectors |= (1 << sector);
  }
  // Garis start: lap bertambah hanya bila semua sektor dilewati.
  const lapNow = Math.floor(car.s / L) + 1;
  if (lapNow > car.lap) {
    if (car.sectors === (1 << CONFIG.sectors) - 1) {
      const lapTime = world.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap = lapNow;
      car.lapStart = world.raceTime;
      car.sectors = 0;
      if (car.isPlayer) world.events |= EVENT_LAP;
      if (car.lap > CONFIG.laps && !car.finished) {
        car.finished = true;
        car.finishTime = world.raceTime;
        car.totalTime = world.raceTime;
        if (car.isPlayer) world.events |= EVENT_FINISH;
      }
    } else {
      // Potong jalur: lap tidak dihitung, sektor di-reset supaya harus keliling penuh.
      car.sectors = 0;
    }
  }
}

// Dorong mobil yang bertabrakan supaya tidak menumpuk.
function resolveCollisions(world) {
  const cars = world.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i]; const b = cars[j];
      const dx = b.x - a.x; const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 40;
      if (dist > 0.01 && dist < min) {
        // Hanya dorong posisi supaya tidak menumpuk; kecepatan tidak disentuh
        // (penalti kecepatan tiap langkah akan mengunci mobil yang menempel).
        const push = (min - dist) / 2;
        const nx = dx / dist; const ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

function updatePositions(world) {
  const sorted = [...world.cars].sort((a, b) => {
    const pa = a.finished ? 1e9 + (1e6 - a.finishTime) : a.s;
    const pb = b.finished ? 1e9 + (1e6 - b.finishTime) : b.s;
    return pb - pa;
  });
  sorted.forEach((c, i) => {
    const rank = i + 1;
    if (c.isPlayer && rank < c.prevRank) world.events |= EVENT_OVERTAKE;
    c.prevRank = rank;
    c.position = rank;
  });
  world.standings = sorted;
}

export function stepWorld(world, dt, playerInput) {
  world.events = 0;
  if (world.state === 'countdown') {
    world.countdown -= dt;
    if (world.countdown <= 0) { world.state = 'racing'; world.raceTime = 0; }
    return world.events;
  }
  if (world.state !== 'racing') return world.events;
  world.time += dt;
  world.raceTime += dt;
  for (const car of world.cars) {
    const ctrl = car.isPlayer ? playerInput : autopilotInput(world, car, dt);
    stepCar(world, car, ctrl, dt);
  }
  // Jejak ban & debu memudar sekali per langkah dunia.
  for (const m of world.tireMarks) m.life -= dt * 0.25;
  world.tireMarks = world.tireMarks.filter((m) => m.life > 0);
  for (const d of world.dust) d.life -= dt;
  world.dust = world.dust.filter((d) => d.life > 0);
  resolveCollisions(world);
  updatePositions(world);
  if (world.player.finished) {
    world.state = 'finished';
    world.finished = true;
    // AI yang belum finish diberi waktu estimasi dari gap-nya.
    for (const car of world.cars) {
      if (!car.finished) {
        car.finished = true;
        car.finishTime = world.raceTime + Math.max(0, (world.player.s - car.s) / 420);
        car.totalTime = car.finishTime;
      }
    }
    updatePositions(world);
  }
  return world.events;
}

export function startRace(world) {
  world.state = 'countdown';
  world.countdown = 3.2;
  world.raceTime = 0;
  for (const car of world.cars) {
    car.lap = 1; car.lapStart = 0; car.sectors = 0; car.sectorIdx = 0;
  }
}
