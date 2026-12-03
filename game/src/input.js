// Input keyboard + mouse. Satu sumber kebenaran untuk tombol yang ditekan:
// main.js membaca snapshot tiap frame; edge-trigger (pressed) untuk aksi sekali.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let click = null; // {x, y} klik terakhir (koordinat canvas), dikonsumsi sekali
  let anyKey = false;

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
    anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    click = { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
    anyKey = true;
  });

  const held = (...codes) => codes.some((c) => keys.has(c));
  return {
    // Snapshot kontrol balap untuk frame ini.
    race() {
      return {
        throttle: held('ArrowUp', 'KeyW'),
        brake: held('ArrowDown', 'KeyS'),
        steer: (held('ArrowLeft', 'KeyA') ? -1 : 0) + (held('ArrowRight', 'KeyD') ? 1 : 0),
        drift: held('Space', 'ShiftLeft', 'ShiftRight'),
        boost: held('ShiftLeft', 'ShiftRight'),
      };
    },
    wasPressed(...codes) { return codes.some((c) => pressed.has(c)); },
    takeClick() { const c = click; click = null; return c; },
    consumeAnyKey() { const v = anyKey; anyKey = false; return v; },
    endFrame() { pressed.clear(); },
  };
}
