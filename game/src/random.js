// RNG deterministik (mulberry32) — satu-satunya sumber acak game.
// Seed tetap => trek, grid, abu, dan autopilot screenshot identik tiap run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Acak dalam [min, max) dari rng yang diberikan.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Pilih satu elemen array.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}
