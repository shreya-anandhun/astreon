// Sparkles: the signature. The same four-point star used across Shreya's
// sites, here in gold: twinkling around headings, trailing the pointer,
// bursting on taps and clicks, and following the cursor as a soft halo.
// All of it is switched off in red-light mode (dark adaptation, battery) and
// under prefers-reduced-motion; touch devices get taps only, no trail.

export const SPARK_PATH = 'M0 -9 C1.2 -2.4 2.4 -1.2 9 0 C2.4 1.2 1.2 2.4 0 9 C-1.2 2.4 -2.4 1.2 -9 0 C-2.4 -1.2 -1.2 -2.4 0 -9Z';
export const sparkSVG = (cls = '', size = 16) => `<svg class="spark ${cls}" viewBox="-10 -10 20 20" width="${size}" height="${size}" aria-hidden="true"><path d="${SPARK_PATH}"/></svg>`;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)').matches;
let layer, halo, enabled = true, alive = 0, lastTrail = 0, raf = 0;
let hx = 0, hy = 0, px = 0, py = 0;

export function initSparkles() {
  layer = document.createElement('div'); layer.className = 'sparkle-layer'; layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  if (finePointer) {
    halo = document.createElement('div'); halo.className = 'cursor-halo'; document.body.appendChild(halo);
  }
  decorate();
  if (reduced) return;
  window.addEventListener('pointermove', (e) => {
    px = e.clientX; py = e.clientY;
    if (!raf && halo) raf = requestAnimationFrame(moveHalo);
    if (!enabled || !finePointer) return;
    const now = performance.now();
    if (now - lastTrail > 38 && alive < 70) { lastTrail = now; spawn(px + rnd(-6, 6), py + rnd(-6, 6), { size: rnd(7, 15), dx: rnd(-18, 18), dy: rnd(-34, -8), dur: rnd(650, 1100) }); }
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    if (e.target.closest('input, select, textarea, canvas')) return;
    burst(e.clientX, e.clientY, e.pointerType === 'touch' ? 9 : 12);
  }, { passive: true });
  // links and buttons sparkle a little when hovered
  document.addEventListener('pointerenter', (e) => {
    if (!enabled || !finePointer || !e.target.closest) return;
    const el = e.target.closest('.btn, .chip, .learn-card, .pass, .feat, .topnav a');
    if (!el || el._sparkled) return; el._sparkled = true; setTimeout(() => (el._sparkled = false), 900);
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 4; i++) spawn(r.left + Math.random() * r.width, r.top + Math.random() * r.height, { size: rnd(8, 14), dx: rnd(-14, 14), dy: rnd(-26, -6), dur: rnd(500, 900) });
  }, true);
}

function moveHalo() {
  raf = 0;
  hx += (px - hx) * 0.18; hy += (py - hy) * 0.18;
  halo.style.transform = `translate(${hx}px, ${hy}px)`;
  if (Math.abs(px - hx) + Math.abs(py - hy) > 0.5) raf = requestAnimationFrame(moveHalo);
}

const rnd = (a, b) => a + Math.random() * (b - a);

export function spawn(x, y, { size = 12, dx = 0, dy = -20, dur = 900, cls = '' } = {}) {
  if (!layer || !enabled) return;
  const el = document.createElement('span');
  el.className = `sparkle-fly ${cls}`;
  el.innerHTML = sparkSVG('', size);
  el.style.cssText = `left:${x}px;top:${y}px;--tx:${dx}px;--ty:${dy}px;--dur:${dur}ms;--rot:${rnd(-180, 180)}deg`;
  layer.appendChild(el); alive++;
  setTimeout(() => { el.remove(); alive--; }, dur + 50);
}

export function burst(x, y, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.3, 0.3), r = rnd(28, 70);
    spawn(x, y, { size: rnd(8, 18), dx: Math.cos(a) * r, dy: Math.sin(a) * r, dur: rnd(600, 1100) });
  }
}

/** Static twinkling sparkles around any element with data-sparkles="n". */
export function decorate(root = document) {
  root.querySelectorAll('[data-sparkles]').forEach((el) => {
    if (el._decorated) return; el._decorated = true;
    const n = Number(el.dataset.sparkles) || 4;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'sparkle-fixed';
      const side = i % 2 ? rnd(88, 108) : rnd(-10, 12);
      s.style.cssText = `left:${side}%;top:${rnd(-18, 95)}%;--s:${rnd(0.5, 1.15)};--d:${rnd(0, 3.2)}s;--dur:${rnd(2.4, 3.8)}s`;
      s.innerHTML = sparkSVG('', 18);
      el.appendChild(s);
    }
  });
}

export function setSparklesEnabled(on) {
  enabled = on;
  document.documentElement.classList.toggle('no-sparkles', !on);
  if (halo) halo.style.display = on && finePointer ? '' : 'none';
}
