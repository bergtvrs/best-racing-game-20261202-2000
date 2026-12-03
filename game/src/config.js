// KRAKATAU RING GP — tuning & data statis trek.
// Semua angka gameplay hidup di sini supaya world.js / render.js tinggal membaca.
export const CONFIG = {
  title: 'KRAKATAU RING GP',
  subtitle: 'Volcano Grand Prix',
  canvasW: 1280,
  canvasH: 800,
  worldW: 2600,
  worldH: 1700,
  laps: 3,
  roadHalf: 58,
  sectors: 8,
  step: 1 / 60,
  // Fisika arcade (unit dunia per detik).
  accel: 430,
  brake: 760,
  reverseMax: 170,
  drag: 0.22,
  topSpeed: 600,
  steerMax: 2.7,
  latAccel: 1500, // grip lateral: cornerV = sqrt(latAccel / |curvature|)
  driftFill: 30, // boost meter per detik saat drift
  boostDrain: 45,
  boostAccel: 520,
  slipstreamBonus: 1.14,
  offTrackMax: 230,
  // Centerline trek: loop kaldera — 2 hairpin, 1 S-curve, 1 straight panjang.
  // Urutan searah jarum jam, start/finish di straight bawah.
  trackPoints: [
    [320, 1240], [760, 1330], [1240, 1360], [1700, 1300], [2080, 1180],
    [2320, 950], [2380, 620], [2240, 330], [1920, 230], [1560, 300],
    [1280, 210], [960, 260], [640, 200], [380, 380], [240, 700],
    [210, 1020],
  ],
  // Grid 6 mobil: player + 5 AI (skill = faktor top speed AI).
  cars: [
    { name: 'YOU', color: '#ffd23d', accent: '#191410', skill: 1.0, player: true },
    { name: 'RAKA', color: '#e5484d', accent: '#fff3f3', skill: 0.982 },
    { name: 'SARI', color: '#3d9bff', accent: '#eaf4ff', skill: 0.972 },
    { name: 'BIMO', color: '#37c978', accent: '#eafff2', skill: 0.962 },
    { name: 'LAVA', color: '#ff7a1a', accent: '#fff1e6', skill: 0.952 },
    { name: 'DEWI', color: '#b26bff', accent: '#f6efff', skill: 0.942 },
  ],
  // Warna dunia vulkanik.
  colors: {
    rock: '#241a14',
    rock2: '#2e211a',
    lava: '#ff5a1f',
    lavaHot: '#ffb03a',
    asphalt: '#33333a',
    asphalt2: '#2b2b31',
    kerbRed: '#d43d2a',
    kerbWhite: '#f2ede2',
    grass: '#3d5a2e',
    tree: '#2f7a33',
    tree2: '#57a047',
    tribune: '#8a6f4d',
    hudBg: 'rgba(12, 8, 6, 0.72)',
    hudLine: '#ffb03a',
  },
};
