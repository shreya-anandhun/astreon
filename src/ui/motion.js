// Extra motion: wordmark intro, cycling tagline, marquee content, magnetic
// buttons, pointer-tilt cards, heading reveals, scroll progress bar, a
// constellation background and sparkles orbiting the wordmark. Pure
// decoration; every piece checks for reduced motion.

import { sparkSVG, burst } from './sparkles.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const $ = (id) => document.getElementById(id);

export function initMotion() {
  marquee();
  wordmarkIntro();
  cycleTagline();
  if (!reduced) { magnetic(); tilt(); progressBar(); constellation(); orbitSparkles(); }
  headingReveal();
}

function marquee() {
  const facts = ['ISS: <b>7.66 km/s</b>', '16 sunrises a day', '<b>408 km</b> up', 'one orbit every <b>93 min</b>', 'as wide as a football pitch', 'brighter than <b>Venus</b> on a good pass', 'no account · no ads · no weather', 'works with <b>no signal</b>', 'maths you can read', 'tap anything to learn why'];
  const seq = facts.map((f) => `${sparkSVG()}<span>${f}</span>`).join('');
  $('marqueeTrack').innerHTML = `<span>${seq}</span><span>${seq}</span>`;
}

function wordmarkIntro() {
  const chars = document.querySelectorAll('.wordmark .ch');
  if (reduced || !window.gsap) { chars.forEach((c) => { c.style.transform = 'none'; c.style.opacity = 1; }); $('wordmark').classList.add('drawn'); return; }
  window.gsap.to(chars, { y: 0, rotate: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.07, delay: 0.2, onComplete: () => {
    $('wordmark').classList.add('drawn');
    const r = $('wordmark').getBoundingClientRect(); burst(r.right - 20, r.top + r.height * 0.35, 14);
  } });
}

function cycleTagline() {
  const el = $('cycleWord'); if (!el) return;
  const phrases = ['Is that a star?', 'A plane?', 'The space station?', 'Know what you’re seeing.'];
  if (reduced) { el.textContent = phrases[3]; return; }
  let i = 0;
  const type = (text, done) => { let k = 0; el.textContent = ''; const t = setInterval(() => { el.textContent = text.slice(0, ++k); if (k >= text.length) { clearInterval(t); done(); } }, 42); };
  const erase = (done) => { const t = setInterval(() => { el.textContent = el.textContent.slice(0, -1); if (!el.textContent.length) { clearInterval(t); done(); } }, 22); };
  const step = () => { const last = i === phrases.length - 1; type(phrases[i], () => { if (last) return; setTimeout(() => erase(() => { i++; step(); }), 1400); }); };
  setTimeout(step, 1200);
}

function magnetic() {
  if (!fine) return;
  document.querySelectorAll('.magnetic').forEach((b) => {
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); const x = (e.clientX - r.left - r.width / 2) * 0.25, y = (e.clientY - r.top - r.height / 2) * 0.35; b.style.transform = `translate(${x}px, ${y}px)`; });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

/** Pointer tilt with a moving glare, like holding a card up to the light. */
function tilt() {
  if (!fine) return;
  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest && e.target.closest('.tilt'); if (!card) return;
    const r = card.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    card.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 7}deg) rotateY(${(px - 0.5) * 9}deg) translateY(-3px)`;
    card.style.setProperty('--gx', `${px * 100}%`); card.style.setProperty('--gy', `${py * 100}%`);
  }, { passive: true });
  document.addEventListener('pointerout', (e) => { const card = e.target.closest && e.target.closest('.tilt'); if (card && !card.contains(e.relatedTarget)) card.style.transform = ''; });
}

function headingReveal() {
  const hs = document.querySelectorAll('.panel-head h2, .how-head h2');
  hs.forEach((h) => h.classList.add('reveal-h'));
  const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } }), { threshold: 0.3 });
  hs.forEach((h) => io.observe(h));
  // terms draw their underline when they scroll into view
  const terms = document.querySelectorAll('.term, .tlink');
  const io2 = new IntersectionObserver((es) => es.forEach((en, i) => { if (en.isIntersecting) { setTimeout(() => en.target.classList.add('is-in'), (i % 6) * 120); io2.unobserve(en.target); } }), { threshold: 0.6 });
  terms.forEach((t) => io2.observe(t));
  new MutationObserver(() => document.querySelectorAll('.term:not(.is-in), .tlink:not(.is-in)').forEach((t) => io2.observe(t))).observe(document.body, { childList: true, subtree: true });
}

function progressBar() {
  const bar = $('progressBar'); if (!bar) return;
  const upd = () => { const h = document.documentElement; bar.style.width = `${(h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100}%`; };
  addEventListener('scroll', upd, { passive: true }); upd();
}

/** Slow drifting dots joined by faint lines behind the Learn section. */
function constellation() {
  const c = $('constellation'); if (!c) return;
  const ctx = c.getContext('2d'); let W, H, dots = [], run = false;
  const size = () => { const r = c.parentElement.getBoundingClientRect(); W = c.width = r.width; H = c.height = r.height; dots = Array.from({ length: Math.min(70, Math.round(W * H / 16000)) }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, r: 1 + Math.random() * 1.6 })); };
  const col = () => { const cs = getComputedStyle(document.documentElement); return { fg: cs.getPropertyValue('--fg').trim(), accent: cs.getPropertyValue('--accent').trim(), red: document.documentElement.dataset.theme === 'red' }; };
  const draw = () => {
    if (!run) return;
    const k = col(); ctx.clearRect(0, 0, W, H);
    for (const d of dots) { d.x += d.vx; d.y += d.vy; if (d.x < 0 || d.x > W) d.vx *= -1; if (d.y < 0 || d.y > H) d.vy *= -1; }
    ctx.lineWidth = 1;
    for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
      const a = dots[i], b = dots[j], dd = Math.hypot(a.x - b.x, a.y - b.y);
      if (dd < 130) { ctx.strokeStyle = k.red ? `rgba(255,90,74,${(1 - dd / 130) * .25})` : `rgba(240,200,106,${(1 - dd / 130) * .22})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    for (const d of dots) { ctx.fillStyle = k.red ? 'rgba(255,120,100,.7)' : 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); }
    requestAnimationFrame(draw);
  };
  size(); addEventListener('resize', size);
  new IntersectionObserver(([e]) => { const was = run; run = e.isIntersecting; if (run && !was) draw(); }).observe(c);
}

function orbitSparkles() {
  const o = $('heroOrbit'); if (!o) return;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span'); s.innerHTML = sparkSVG('', 22);
    const el = s.firstChild; el.style.left = `${8 + Math.random() * 84}%`; el.style.top = `${-10 + Math.random() * 115}%`; el.style.animationDelay = `${-Math.random() * 3}s`; el.style.transform = `scale(${0.5 + Math.random()})`;
    o.appendChild(el);
  }
}
