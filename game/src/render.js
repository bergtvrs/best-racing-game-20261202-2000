// Gambar saja: state dunia + layar masuk, piksel keluar.
// Kamera mengikuti player; HUD besar supaya terbaca saat screenshot diperkecil.
import { CONFIG } from './config.js';
import { mulberry32 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtSpeed(v) {
  return String(Math.round(Math.abs(v) * 0.62)); // unit dunia -> km/h
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const C = CONFIG.colors;
  const W = CONFIG.canvasW;
  const H = CONFIG.canvasH;
  canvas.width = W;
  canvas.height = H;

  function text(str, x, y, size, color, align = 'left', weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function panel(x, y, w, h, alpha = 0.78) {
    ctx.fillStyle = `rgba(10, 6, 5, ${alpha})`;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = C.hudLine;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  // ---- trek ----
  function trackPath(track, inset = 0) {
    ctx.beginPath();
    const s = track.samples;
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
    ctx.closePath();
    void inset;
  }

  function drawTrack(world) {
    const track = world.track;
    // Infield batuan.
    ctx.fillStyle = C.rock;
    ctx.fillRect(0, 0, CONFIG.worldW, CONFIG.worldH);
    // Kaldera: kawah di tengah trek (area dalam loop) lebih gelap + lava pool.
    ctx.fillStyle = C.rock2;
    ctx.beginPath();
    ctx.ellipse(1300, 800, 620, 380, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3a1408';
    ctx.beginPath();
    ctx.ellipse(1300, 800, 300, 170, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = C.lava;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(1300, 800, 300, 170, 0, 0, TAU);
    ctx.stroke();
    // Lava pool menyala (denyut halus dari waktu).
    const pulse = 0.55 + 0.25 * Math.sin(world.time * 1.6);
    ctx.fillStyle = `rgba(255, 90, 31, ${pulse * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(1300, 800, 240, 130, 0, 0, TAU);
    ctx.fill();

    // Tribun.
    for (const t of world.tribunes) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      ctx.fillStyle = C.tribune;
      ctx.fillRect(-t.w / 2, -t.h / 2, t.w, t.h);
      ctx.fillStyle = '#5d4a33';
      for (let r = 0; r < 3; r++) ctx.fillRect(-t.w / 2 + 8, -t.h / 2 + 5 + r * 10, t.w - 16, 5);
      // Penonton: titik-titik warna.
      const rng = mulberry32(99 + Math.round(t.x));
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = ['#ffd23d', '#e5484d', '#3d9bff', '#f2ede2'][Math.floor(rng() * 4)];
        ctx.fillRect(-t.w / 2 + 8 + rng() * (t.w - 16), -t.h / 2 + 4 + rng() * (t.h - 8), 3, 3);
      }
      ctx.restore();
    }
    // Pohon infield.
    for (const tr of world.trees) {
      ctx.fillStyle = tr.tone < 0.5 ? C.tree : C.tree2;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(tr.x - tr.r * 0.25, tr.y - tr.r * 0.25, tr.r * 0.55, 0, TAU);
      ctx.fill();
    }

    // Tepi lava menyala (glow), lalu aspal.
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = C.lava;
    ctx.shadowBlur = 26;
    ctx.strokeStyle = C.lava;
    ctx.lineWidth = CONFIG.roadHalf * 2 + 26;
    trackPath(track);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = C.asphalt;
    ctx.lineWidth = CONFIG.roadHalf * 2;
    trackPath(track);
    ctx.stroke();
    // Garis tepi putih.
    ctx.strokeStyle = 'rgba(242, 237, 226, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.kerbWhite;
    trackPath(track);
    ctx.stroke();
    // Kerb merah-putih di tikungan tajam.
    const s = track.samples;
    for (let i = 0; i < s.length; i += 2) {
      if (Math.abs(s[i].curv) < 0.006) continue;
      const p = s[i];
      const side = Math.sign(s[i].curv); // sisi luar tikungan
      ctx.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? C.kerbRed : C.kerbWhite;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * side * (CONFIG.roadHalf + 2), p.y + p.ny * side * (CONFIG.roadHalf + 2));
      ctx.lineTo(p.x + p.nx * side * (CONFIG.roadHalf + 2) + p.tx * 14, p.y + p.ny * side * (CONFIG.roadHalf + 2) + p.ty * 14);
      ctx.stroke();
    }
    // Garis tengah putus-putus.
    ctx.strokeStyle = 'rgba(242, 237, 226, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    trackPath(track);
    ctx.stroke();
    ctx.setLineDash([]);
    // Garis start kotak-kotak (di s = 0).
    drawStartLine(track);
    ctx.restore();
  }

  function drawStartLine(track) {
    const p = track.samples[0];
    const w = CONFIG.roadHalf * 2;
    const cell = w / 8;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f2ede2' : '#141414';
        ctx.fillRect(-14 + r * 14, -w / 2 + c * cell, 14, cell);
      }
    }
    ctx.restore();
  }

  function drawTireMarks(world) {
    for (const m of world.tireMarks) {
      ctx.save();
      ctx.globalAlpha = clamp(m.life, 0, 1) * 0.55;
      ctx.translate(m.x, m.y);
      ctx.rotate(m.a);
      ctx.fillStyle = '#0c0c0c';
      ctx.fillRect(-16, -13, 30, 4);
      ctx.fillRect(-16, 9, 30, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawDust(world) {
    for (const d of world.dust) {
      ctx.globalAlpha = clamp(d.life, 0, 1) * 0.5;
      ctx.fillStyle = '#cbb59a';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- mobil top-down: bodi + kokpit + nomor + api boost ----
  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    const L = 38; const Wd = 20;
    // Bayangan.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 3, L / 2 + 2, 13, 0, 0, TAU);
    ctx.fill();
    // Api boost di belakang.
    if (car.boosting) {
      ctx.fillStyle = '#ffb03a';
      ctx.beginPath();
      ctx.moveTo(-L / 2, -7);
      ctx.lineTo(-L / 2 - 26, 0);
      ctx.lineTo(-L / 2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.moveTo(-L / 2, -4);
      ctx.lineTo(-L / 2 - 12, 0);
      ctx.lineTo(-L / 2, 4);
      ctx.closePath();
      ctx.fill();
    }
    // Bodi.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    const r = 7;
    ctx.moveTo(-L / 2 + r, -Wd / 2);
    ctx.lineTo(L / 2 - r, -Wd / 2);
    ctx.quadraticCurveTo(L / 2 + 4, -Wd / 2 + 4, L / 2 + 4, 0);
    ctx.quadraticCurveTo(L / 2 + 4, Wd / 2 - 4, L / 2 - r, Wd / 2);
    ctx.lineTo(-L / 2 + r, Wd / 2);
    ctx.quadraticCurveTo(-L / 2 - 3, Wd / 2, -L / 2 - 3, 0);
    ctx.quadraticCurveTo(-L / 2 - 3, -Wd / 2, -L / 2 + r, -Wd / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Kokpit + sayap.
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.ellipse(2, 0, 9, 6.5, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = car.accent;
    ctx.fillRect(-L / 2 - 2, -Wd / 2 - 2, 5, Wd + 4); // sayap belakang
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(L / 2 - 2, -4, 4, 8); // hidung
    // Ban.
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(-12, -Wd / 2 - 3, 10, 4);
    ctx.fillRect(-12, Wd / 2 - 1, 10, 4);
    ctx.fillRect(8, -Wd / 2 - 3, 10, 4);
    ctx.fillRect(8, Wd / 2 - 1, 10, 4);
    // Nomor posisi di atap.
    ctx.fillStyle = car.isPlayer ? '#191410' : 'rgba(0,0,0,0.75)';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.position), 2, 0.5);
    ctx.restore();
    // Penanda player: panah kuning di atas mobil.
    if (car.isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 30);
      ctx.fillStyle = '#ffd23d';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // ---- abu vulkanik melayang (deterministik dari seed + waktu beku di shot) ----
  function drawAsh(world, cam) {
    const rng = mulberry32(world.ashSeed);
    ctx.fillStyle = 'rgba(220, 205, 190, 0.5)';
    for (let i = 0; i < 70; i++) {
      const bx = rng() * CONFIG.worldW;
      const by = rng() * CONFIG.worldH;
      const drift = ((world.time * 12 + i * 37) % 120) - 60;
      const x = bx + drift;
      const y = by + ((world.time * 8 + i * 53) % 90) - 45;
      if (x < cam.x - 40 || x > cam.x + W / cam.scale + 40) continue;
      if (y < cam.y - 40 || y > cam.y + H / cam.scale + 40) continue;
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + rng() * 1.8, 0, TAU);
      ctx.fill();
    }
  }

  // ---- HUD ----
  function drawHud(world) {
    const p = world.player;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // POSISI kiri-atas (besar).
    panel(16, 14, 210, 92);
    text('POSISI', 30, 40, 17, '#ffb03a', 'left', 800);
    text(`${p.position}/6`, 30, 92, 52, '#ffffff', 'left', 800);
    // LAP tengah-atas (besar).
    panel(W / 2 - 130, 14, 260, 92);
    text('LAP', W / 2, 40, 17, '#ffb03a', 'center', 800);
    text(`${Math.min(p.lap, CONFIG.laps)}/${CONFIG.laps}`, W / 2, 92, 52, '#ffffff', 'center', 800);
    // SPEED kanan-atas (besar).
    panel(W - 226, 14, 210, 92);
    text('SPEED', W - 30, 40, 17, '#ffb03a', 'right', 800);
    text(fmtSpeed(p.speed), W - 92, 92, 52, '#ffffff', 'right', 800);
    text('km/h', W - 30, 92, 20, '#cfc4b8', 'right', 700);
    // Timer + best lap di bawah LAP.
    panel(W / 2 - 130, 112, 260, 56);
    text(`TIME ${fmtTime(world.raceTime)}`, W / 2, 136, 19, '#ffffff', 'center', 700);
    text(`BEST ${fmtTime(p.bestLap)}`, W / 2, 160, 19, '#ffb03a', 'center', 700);
    // Peringatan.
    if (p.drifting) text('DRIFT! BOOST CHARGING', W / 2, 210, 24, '#ffd23d', 'center', 800);
    else if (p.offTrack) text('OFF TRACK!', W / 2, 210, 30, '#ff5a1f', 'center', 800);
    else if (p.slipstream) text('SLIPSTREAM +SPEED', W / 2, 210, 24, '#37c978', 'center', 800);
    // Boost meter bawah-tengah.
    const bw = 420; const bx = W / 2 - bw / 2; const by = H - 44;
    ctx.fillStyle = 'rgba(10,6,5,0.72)';
    ctx.fillRect(bx - 10, by - 26, bw + 20, 40);
    ctx.fillStyle = '#2b2b31';
    ctx.fillRect(bx, by - 16, bw, 14);
    const fill = clamp(p.boost / 100, 0, 1);
    ctx.fillStyle = p.boost >= 100 ? '#ffb03a' : (p.boosting ? '#ff5a1f' : '#ffd23d');
    if (fill > 0) ctx.fillRect(bx, by - 16, bw * fill, 14);
    ctx.strokeStyle = C.hudLine;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by - 16, bw, 14);
    text(p.boost >= 100 ? 'BOOST READY — SHIFT!' : 'BOOST', bx - 4, by - 20, 15, '#ffb03a', 'right', 800);
    text('SPACE drift isi boost', bx + bw + 6, by - 20, 14, '#cfc4b8', 'left', 600);
    drawTower(world);
    drawMinimap(world);
    ctx.restore();
  }

  function drawTower(world) {
    const x = 16; const y = 120; const w = 190; const rowH = 34;
    panel(x, y, w, 24 + world.standings.length * rowH + 8);
    text('LIVE TIMING', x + 12, y + 20, 15, '#ffb03a', 'left', 800);
    world.standings.forEach((c, i) => {
      const ry = y + 30 + i * rowH;
      const gap = c.finished ? fmtTime(c.finishTime) : (i === 0 ? 'LEADER' : `+${((world.standings[0].s - c.s) / 420).toFixed(1)}s`);
      ctx.fillStyle = c.isPlayer ? 'rgba(255, 210, 61, 0.22)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 4, ry, w - 8, rowH - 4);
      ctx.fillStyle = c.color;
      ctx.fillRect(x + 10, ry + 8, 14, 14);
      text(`${i + 1}`, x + 17, ry + 21, 13, '#111', 'center', 800);
      text(c.name, x + 32, ry + 22, 16, c.isPlayer ? '#ffd23d' : '#ffffff', 'left', 700);
      text(gap, x + w - 10, ry + 22, 14, '#cfc4b8', 'right', 600);
    });
  }

  function drawMinimap(world) {
    const track = world.track;
    const b = track.bounds;
    const mw = 220; const mh = 150;
    const x = W - mw - 16; const y = H - mh - 16;
    panel(x - 8, y - 30, mw + 16, mh + 38);
    text('KRAKATAU RING', x + mw / 2, y - 10, 14, '#ffb03a', 'center', 800);
    const sx = mw / (b.maxX - b.minX);
    const sy = mh / (b.maxY - b.minY);
    const sc = Math.min(sx, sy);
    const ox = x + (mw - (b.maxX - b.minX) * sc) / 2;
    const oy = y + (mh - (b.maxY - b.minY) * sc) / 2;
    const px = (wx) => ox + (wx - b.minX) * sc;
    const py = (wy) => oy + (wy - b.minY) * sc;
    ctx.strokeStyle = '#8a7a6a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    track.samples.forEach((s, i) => { if (i === 0) ctx.moveTo(px(s.x), py(s.y)); else ctx.lineTo(px(s.x), py(s.y)); });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#f2ede2';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const c of world.cars) {
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(px(c.x), py(c.y), c.isPlayer ? 6 : 4.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // ---- layar ----
  function drawTitle(world) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8, 4, 3, 0.55)';
    ctx.fillRect(0, 0, W, H);
    // Panel judul.
    panel(W / 2 - 430, 78, 860, 250);
    text('KRAKATAU RING GP', W / 2, 158, 64, '#ffd23d', 'center', 800);
    text('VOLCANO GRAND PRIX  •  6-CAR GRID  •  3 LAPS  •  8 CORNERS', W / 2, 198, 22, '#ffb03a', 'center', 700);
    text('Drift isi boost  •  Slipstream di belakang rival  •  Rem awal di hairpin', W / 2, 232, 20, '#f2ede2', 'center', 600);
    text('5 AI rivals  •  Live timing tower  •  Best lap & total time', W / 2, 262, 20, '#f2ede2', 'center', 600);
    text('Tekan ENTER atau klik untuk start', W / 2, 306, 24, '#ffffff', 'center', 800);
    // Cara main.
    panel(W / 2 - 430, 348, 860, 150);
    text('CARA MAIN', W / 2, 382, 20, '#ffb03a', 'center', 800);
    text('↑ / W gas    ↓ / S rem    ← → / A D setir', W / 2, 416, 21, '#ffffff', 'center', 700);
    text('SPACE drift (isi boost)    SHIFT boost    P pause    R restart', W / 2, 448, 21, '#ffffff', 'center', 700);
    text('Keluar trek = lambat + debu  •  Finish 3 lap = klasemen akhir', W / 2, 480, 18, '#cfc4b8', 'center', 600);
    // Mini peta trek di title: gambar ulang kecil di bawah panel.
    ctx.restore();
  }

  function drawCountdown(world) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const n = Math.ceil(world.countdown);
    const label = world.countdown > 0.2 ? String(Math.max(1, n)) : 'GO!';
    ctx.fillStyle = 'rgba(8,4,3,0.35)';
    ctx.fillRect(0, 0, W, H);
    text(label, W / 2, H / 2 + 40, 150, label === 'GO!' ? '#37c978' : '#ffd23d', 'center', 800);
    text('Siap-siap…', W / 2, H / 2 + 110, 26, '#f2ede2', 'center', 700);
    ctx.restore();
  }

  function drawFinish(world) {
    const p = world.player;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8, 4, 3, 0.72)';
    ctx.fillRect(0, 0, W, H);
    panel(W / 2 - 380, 70, 760, 620);
    const won = p.position === 1;
    text(won ? '🏆 P1 — MENANG!' : 'FINISH!', W / 2, 150, 56, won ? '#ffd23d' : '#ffffff', 'center', 800);
    text(`KRAKATAU RING GP  •  3 LAPS  •  6 CARS`, W / 2, 188, 20, '#ffb03a', 'center', 700);
    text(`TOTAL TIME  ${fmtTime(p.totalTime)}`, W / 2, 232, 26, '#ffffff', 'center', 800);
    text(`BEST LAP  ${fmtTime(p.bestLap)}`, W / 2, 266, 26, '#ffb03a', 'center', 800);
    // Klasemen akhir.
    world.standings.forEach((c, i) => {
      const ry = 300 + i * 46;
      ctx.fillStyle = c.isPlayer ? 'rgba(255, 210, 61, 0.20)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(W / 2 - 330, ry, 660, 40);
      ctx.fillStyle = c.color;
      ctx.fillRect(W / 2 - 318, ry + 9, 22, 22);
      text(`${i + 1}`, W / 2 - 307, ry + 27, 16, '#111', 'center', 800);
      text(c.name, W / 2 - 282, ry + 28, 22, c.isPlayer ? '#ffd23d' : '#ffffff', 'left', 700);
      text(fmtTime(c.finishTime), W / 2 + 180, ry + 28, 22, '#ffffff', 'right', 700);
      text(i === 0 ? 'WINNER' : `+${(c.finishTime - world.standings[0].finishTime).toFixed(1)}s`, W / 2 + 318, ry + 28, 18, '#cfc4b8', 'right', 600);
    });
    text('Tekan R atau ENTER untuk balapan lagi', W / 2, 640, 22, '#ffffff', 'center', 800);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(8,4,3,0.6)';
    ctx.fillRect(0, 0, W, H);
    text('PAUSED', W / 2, H / 2, 72, '#ffd23d', 'center', 800);
    text('P lanjut  •  R restart', W / 2, H / 2 + 48, 24, '#ffffff', 'center', 700);
    ctx.restore();
  }

  // Kamera: ikuti player, zoom penuh untuk title/finish.
  function cameraFor(world, screen) {
    if (screen === SCREEN_TITLE || screen === SCREEN_FINISH) {
      const b = world.track.bounds;
      const sc = Math.min(W / (b.maxX - b.minX), H / (b.maxY - b.minY)) * 0.94;
      return { scale: sc, x: b.minX - (W / sc - (b.maxX - b.minX)) / 2, y: b.minY - (H / sc - (b.maxY - b.minY)) / 2 };
    }
    const sc = 0.72;
    const p = world.player;
    const vw = W / sc; const vh = H / sc;
    const b = world.track.bounds;
    const x = clamp(p.x - vw / 2, b.minX, b.maxX - vw);
    const y = clamp(p.y - vh / 2, b.minY, b.maxY - vh);
    return { scale: sc, x, y };
  }

  /** Gambar satu frame penuh untuk state + layar yang diberikan. */
  function draw(world, screen) {
    const cam = cameraFor(world, screen);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = CONFIG.colors.rock;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(cam.scale, 0, 0, cam.scale, -cam.x * cam.scale, -cam.y * cam.scale);
    drawTrack(world);
    drawTireMarks(world);
    drawDust(world);
    // Mobil diurutkan: yang di belakang digambar dulu.
    const cars = [...world.cars].sort((a, b) => a.y - b.y);
    for (const c of cars) drawCar(c);
    drawAsh(world, cam);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (screen === SCREEN_TITLE) drawTitle(world);
    else if (screen === SCREEN_COUNTDOWN) { drawHud(world); drawCountdown(world); }
    else if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(world);
      if (screen === SCREEN_PAUSED) drawPaused();
    } else if (screen === SCREEN_FINISH) drawFinish(world);
  }

  return { draw, cameraFor };
}
