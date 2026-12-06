// The cinematic part: hero canvas (stars, Earth, a streaming orbit ring),
// smooth scrolling, scroll-driven 3D card wall, pinned horizontal "how it
// works", and reveal animations. All of it is decoration: the app below works
// with none of it, and prefers-reduced-motion turns it all off.

import { createGlobe } from './globe.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ hero */
function heroCanvas(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, running = true, progress = 0, t0 = performance.now();
  const stars = Array.from({ length: 340 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, tw: Math.random() * Math.PI * 2, r: 0.4 + Math.random() * 1.1 }));
  const ring = Array.from({ length: 520 }, (_, i) => ({ a: (i / 520) * Math.PI * 2 + Math.random() * 0.02, rr: 1 + (Math.random() - 0.5) * 0.16, sp: 0.9 + Math.random() * 0.25, s: 0.5 + Math.random() * 1.3, b: Math.random() }));
  const ring2 = Array.from({ length: 160 }, (_, i) => ({ a: (i / 160) * Math.PI * 2, rr: 1.55 + (Math.random() - 0.5) * 0.1, sp: 0.55, s: 0.6 + Math.random(), b: Math.random() }));
  let mx = 0, my = 0, tx = 0, ty = 0;
  window.addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - 0.5); ty = (e.clientY / innerHeight - 0.5); }, { passive: true });
  if (window.DeviceOrientationEvent && !reduced) window.addEventListener('deviceorientation', (e) => { if (e.gamma != null) { tx = Math.max(-.5, Math.min(.5, e.gamma / 60)); ty = Math.max(-.5, Math.min(.5, (e.beta - 45) / 90)); } }, { passive: true });

  function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  function theme() { const cs = getComputedStyle(document.documentElement); return { accent: cs.getPropertyValue('--accent').trim(), fg: cs.getPropertyValue('--fg').trim(), red: document.documentElement.dataset.theme === 'red' }; }

  function frame(now) {
    if (!running) return;
    const t = (now - t0) / 1000;
    mx += (tx - mx) * 0.04; my += (ty - my) * 0.04;
    const th = theme();
    ctx.clearRect(0, 0, W, H);
    // stars with parallax and twinkle
    for (const s of stars) {
      const x = ((s.x + mx * 0.02 * s.z) % 1 + 1) % 1 * W, y = ((s.y + my * 0.02 * s.z) % 1 + 1) % 1 * H;
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (0.6 + s.z) + s.tw));
      ctx.fillStyle = th.red ? `rgba(255,110,90,${a * 0.7})` : `rgba(255,255,255,${a * 0.85})`;
      ctx.beginPath(); ctx.arc(x, y, s.r * s.z, 0, Math.PI * 2); ctx.fill();
    }
    // Earth: a dark disc, lower-right, lit along one limb; scroll pushes it down and grows it
    const base = Math.min(W, H);
    const er = base * (0.36 + progress * 0.5);
    const ex = W * 0.5 + mx * 30, ey = H * (0.98 + progress * 0.6) + my * 20;
    const limb = ctx.createRadialGradient(ex - er * 0.35, ey - er * 0.6, er * 0.2, ex, ey, er * 1.08);
    limb.addColorStop(0, th.red ? 'rgba(90,10,5,0.9)' : 'rgba(10,18,40,0.95)');
    limb.addColorStop(0.85, th.red ? 'rgba(40,4,2,1)' : 'rgba(2,4,10,1)');
    limb.addColorStop(0.97, th.red ? 'rgba(255,90,74,0.55)' : 'rgba(120,170,255,0.45)');
    limb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = limb; ctx.beginPath(); ctx.arc(ex, ey, er * 1.08, 0, Math.PI * 2); ctx.fill();
    // atmosphere glow
    const atm = ctx.createRadialGradient(ex, ey, er * 0.98, ex, ey, er * 1.25);
    atm.addColorStop(0, th.red ? 'rgba(255,90,74,0.25)' : 'rgba(120,170,255,0.22)'); atm.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(ex, ey, er * 1.25, 0, Math.PI * 2); ctx.fill();
    // orbit rings: tilted ellipses of streaming particles, the "accretion disc" look
    const tilt = 0.22 + my * 0.08, rot = -0.35 + mx * 0.15;
    const drawRing = (parts, radius, speed, color, alpha, width) => {
      for (const p of parts) {
        const a = p.a + t * speed * p.sp;
        const px0 = Math.cos(a) * radius * p.rr, py0 = Math.sin(a) * radius * p.rr * tilt;
        const x = ex + px0 * Math.cos(rot) - py0 * Math.sin(rot), y = ey - er * 0.02 + px0 * Math.sin(rot) + py0 * Math.cos(rot);
        const front = Math.sin(a) > 0; // in front of the Earth or behind it
        const dx = x - ex, dy = y - ey;
        if (!front && dx * dx + dy * dy < er * er) continue; // hidden behind the planet
        const fade = front ? 1 : 0.45;
        ctx.fillStyle = color; ctx.globalAlpha = alpha * fade * (0.5 + 0.5 * p.b);
        ctx.beginPath(); ctx.arc(x, y, p.s * width, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    drawRing(ring2, er * 1.62, 0.12, th.red ? 'rgba(255,120,100,1)' : 'rgba(255,220,170,1)', 0.35, 0.9);
    drawRing(ring, er * 1.28, 0.22, th.accent, 0.9, 1.15);
    // the station: a bright bead leading the ring
    const a = t * 0.22 * 1.0 + 1.2;
    const px0 = Math.cos(a) * er * 1.28, py0 = Math.sin(a) * er * 1.28 * tilt;
    const sx = ex + px0 * Math.cos(rot) - py0 * Math.sin(rot), sy = ey - er * 0.02 + px0 * Math.sin(rot) + py0 * Math.cos(rot);
    if (Math.sin(a) > 0 || (sx - ex) ** 2 + (sy - ey) ** 2 > er * er) {
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 28); g.addColorStop(0, th.fg); g.addColorStop(0.2, th.accent); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.9; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 28, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = th.fg; ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
    }
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, base * 0.3, W / 2, H / 2, base * 0.9); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    requestAnimationFrame(frame);
  }
  resize(); addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { const was = running; running = e.isIntersecting; if (running && !was) requestAnimationFrame(frame); }).observe(canvas);
  requestAnimationFrame(frame);
  return { setProgress(p) { progress = p; } };
}

/* -------------------------------------------------------------- scroll fx */
export function initLanding() {
  const canvas = document.getElementById('heroCanvas');
  let hero = null;
  try { hero = createGlobe(canvas); } catch (e) { console.warn('WebGL globe unavailable, using 2D scene', e); }
  if (!hero) hero = heroCanvas(canvas);
  const topbar = document.getElementById('topbar');
  addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 40), { passive: true });

  if (reduced || !window.gsap) {
    document.querySelectorAll('.reveal, .in-view').forEach((el) => { el.style.opacity = 1; el.style.transform = 'none'; });
    return { lenis: null, hero };
  }
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);

  // Smooth scroll (Lenis) driving ScrollTrigger
  let lenis = null;
  if (window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
      const id = a.getAttribute('href'); if (id.length < 2) return; const el = document.querySelector(id); if (!el) return;
      e.preventDefault(); lenis.scrollTo(el, { offset: id === '#top' ? 0 : -90, duration: 1.4 });
    }));
  }

  // Intro
  const intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
  intro.to('.hero .reveal', { opacity: 1, y: 0, duration: 1, stagger: 0.12 }, 0.9);

  // Hero scrub: copy drifts up and fades, the planet rises
  gsap.timeline({ scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.6, onUpdate: (st) => hero.setProgress(st.progress) } })
    .to('.hero-copy', { y: -160, opacity: 0, scale: 0.92, ease: 'none' }, 0)
    .to('.scroll-hint, .hero-foot, .hero-hint', { opacity: 0, ease: 'none' }, 0);

  // 3D card wall: cards fly from deep space past the camera
  const cards = gsap.utils.toArray('.wcard');
  const n = cards.length;
  const place = (progress) => {
    cards.forEach((card, i) => {
      const start = i / (n + 1.2), span = 2.4 / (n + 1.2);
      const local = gsap.utils.clamp(0, 1, (progress - start) / span);
      const z = gsap.utils.interpolate(-2600, 700, local);
      const side = i % 2 ? 1 : -1;
      const spread = Math.min(260, innerWidth * 0.22); // keep cards on screen on phones
      const x = side * (1 - local) * spread + side * Math.pow(local, 3) * spread * 1.5;
      const y = gsap.utils.interpolate(120, -60, local);
      const op = local <= 0 || local >= 1 ? 0 : local < 0.18 ? local / 0.18 : local > 0.82 ? (1 - local) / 0.18 : 1;
      const rotY = side * (1 - local) * 22 - side * Math.pow(local, 2) * 25;
      const rotX = (0.5 - local) * 10;
      card.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateY(${rotY}deg) rotateX(${rotX}deg)`;
      card.style.opacity = op;
      card.style.zIndex = Math.round(1000 + z);
    });
    gsap.set('.wall-title', { opacity: progress < 0.1 ? 1 : gsap.utils.clamp(0, 1, 1 - (progress - 0.1) / 0.1), y: -progress * 60 });
  };
  place(0);
  ScrollTrigger.create({ trigger: '#wall', start: 'top top', end: 'bottom bottom', scrub: 0.5, onUpdate: (st) => place(st.progress) });

  // "How it works": horizontal track pinned by sticky CSS, scrubbed here
  const track = document.getElementById('howTrack');
  const dist = () => Math.max(0, track.scrollWidth - innerWidth + parseFloat(getComputedStyle(track).paddingLeft) * 2);
  gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '#how', start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true, onUpdate: (st) => { document.getElementById('howProgress').style.width = `${st.progress * 100}%`; } } });
  gsap.utils.toArray('.step').forEach((s) => gsap.from(s, { y: 40, opacity: 0, duration: .8, scrollTrigger: { trigger: '#how', start: 'top 60%', toggleActions: 'play none none reverse' }, stagger: .1 }));

  // App panels fade up as they arrive; stat numbers pop
  document.querySelectorAll('.app .panel, .status-bar').forEach((el) => el.classList.add('in-view'));
  ScrollTrigger.batch('.in-view', { start: 'top 88%', onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out', overwrite: true }) });

  // Active nav link
  document.querySelectorAll('.app .panel[id]').forEach((p) => ScrollTrigger.create({ trigger: p, start: 'top 45%', end: 'bottom 45%', onToggle: (st) => { if (st.isActive) document.querySelectorAll('.topnav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${p.id}`)); } }));

  addEventListener('load', () => ScrollTrigger.refresh());
  return { lenis, hero };
}

/** Little helper: count a number up in an element. */
export function popNumber(el, to, decimals = 0, suffix = '') {
  if (!window.gsap || reduced) { el.textContent = to.toFixed(decimals) + suffix; return; }
  const o = { v: parseFloat(el.dataset.v || 0) || 0 };
  window.gsap.to(o, { v: to, duration: 0.9, ease: 'power2.out', onUpdate: () => (el.textContent = o.v.toFixed(decimals) + suffix) });
  el.dataset.v = to;
}
