// The hero Earth. A real one: Three.js sphere with NASA day imagery, city
// lights that appear on the night side, drifting clouds, an atmosphere rim,
// a sun-glint on the oceans, a twinkling star field with the occasional
// shooting star, and the REAL satellite: its position and next-orbit track
// come from the same SGP4 propagation as the rest of the app, and the
// day/night line is the real terminator for the current time.
//
// Frames: the Earth mesh is Earth-fixed (ECEF). Three.js is y-up, so an ECEF
// vector (x, y, z) becomes three (x, z, -y): Greenwich on +x, north on +y.
// SphereGeometry's UV seam puts longitude 0 on +x, which is exactly right.
//
// Falls back (returns null) when WebGL is unavailable; landing.js then uses
// the 2D canvas scene. Red-light mode reduces everything to reds on black
// through a single uniform.

import * as THREE from '../../vendor/three.js';
import { gmst } from '../astro/time.js';
import { sunPositionEci } from '../astro/sun.js';

const R_EARTH = 6371;
const DEG = Math.PI / 180;

const ecefToThree = (v) => new THREE.Vector3(v.x, v.z, -v.y);
function temeToEcefVec(r, date) {
  const th = gmst(date), c = Math.cos(th), s = Math.sin(th);
  return { x: r.x * c + r.y * s, y: -r.x * s + r.y * c, z: r.z };
}

/* ---------------------------------------------------------------- shaders */
const RED_SNIPPET = `
  vec3 toRed(vec3 c, float red) {
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    return mix(c, vec3(l * 1.25, l * 0.22, l * 0.16), red);
  }`;

const earthVert = `
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const earthFrag = `
  uniform sampler2D dayMap, nightMap, specMap; uniform vec3 sunDir; uniform float red;
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  ${RED_SNIPPET}
  void main() {
    vec3 n = normalize(vN);
    float cosA = dot(n, sunDir);
    float day = smoothstep(-0.10, 0.22, cosA);
    vec3 dayC = texture2D(dayMap, vUv).rgb;
    vec3 lights = texture2D(nightMap, vUv).rgb;
    float ocean = texture2D(specMap, vUv).r;
    vec3 lit = dayC * (0.16 + 0.82 * max(cosA, 0.0));
    vec3 night = lights * vec3(1.0, 0.85, 0.6) * 1.7 + dayC * 0.025;
    vec3 col = mix(night, lit, day);
    // sun glint on water
    vec3 v = normalize(cameraPosition - vW);
    vec3 h = normalize(sunDir + v);
    col += pow(max(dot(n, h), 0.0), 90.0) * ocean * day * vec3(1.0, 0.92, 0.75) * 0.9;
    // warm twilight band and a blue rim from the atmosphere
    float tw = smoothstep(-0.18, 0.0, cosA) * (1.0 - smoothstep(0.0, 0.25, cosA));
    col += tw * vec3(0.30, 0.12, 0.03);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    col += rim * vec3(0.25, 0.45, 0.9) * (0.35 + 0.65 * day);
    gl_FragColor = vec4(toRed(col, red), 1.0);
  }`;
const cloudFrag = `
  uniform sampler2D map; uniform vec3 sunDir; uniform float red;
  varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  ${RED_SNIPPET}
  void main() {
    vec3 n = normalize(vN);
    vec4 c = texture2D(map, vUv);
    float a = c.a * c.r;
    float day = smoothstep(-0.12, 0.25, dot(n, sunDir));
    vec3 col = vec3(1.0) * (0.06 + 0.9 * day);
    gl_FragColor = vec4(toRed(col, red), a * 0.55);
  }`;
const atmoVert = `
  varying vec3 vNv; varying vec3 vN; varying vec3 vW;
  void main() {
    vNv = normalize(normalMatrix * normal);
    vN = normalize(mat3(modelMatrix) * normal);
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const atmoFrag = `
  uniform vec3 sunDir; uniform float red; uniform vec3 tint;
  varying vec3 vNv; varying vec3 vN; varying vec3 vW;
  ${RED_SNIPPET}
  void main() {
    float i = pow(0.62 - dot(vNv, vec3(0.0, 0.0, 1.0)), 3.5);
    float sun = 0.45 + 0.75 * smoothstep(-0.4, 0.6, dot(normalize(vN), sunDir));
    gl_FragColor = vec4(toRed(tint, red) * i * sun, i * 0.9);
  }`;
const starsVert = `
  attribute float aSize; attribute float aPhase; uniform float time; uniform float pr; varying float vA;
  void main() {
    vA = 0.45 + 0.55 * sin(time * (0.8 + aPhase) + aPhase * 7.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * pr * (0.7 + 0.5 * vA);
    gl_Position = projectionMatrix * mv;
  }`;
const starsFrag = `
  uniform vec3 color; uniform float red; uniform sampler2D map; uniform float useMap; varying float vA;
  ${RED_SNIPPET}
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float a;
    if (useMap > 0.5) { a = texture2D(map, gl_PointCoord).a; }
    else { float d = length(p) * 2.0; a = smoothstep(1.0, 0.2, d); }
    gl_FragColor = vec4(toRed(color, red), a * vA);
  }`;

/* ------------------------------------------------------------ textures */
function sparkTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32); g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(0, -28); g.bezierCurveTo(3, -7, 7, -3, 28, 0); g.bezierCurveTo(7, 3, 3, 7, 0, 28); g.bezierCurveTo(-3, 7, -7, 3, -28, 0); g.bezierCurveTo(-7, -3, -3, -7, 0, -28);
  g.fill();
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true; return t;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,230,170,0.9)'); gr.addColorStop(0.5, 'rgba(240,200,106,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function streakTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr; g.fillRect(0, 4, 256, 8);
  return new THREE.CanvasTexture(c);
}

/* ------------------------------------------------------------- the globe */
export function createGlobe(canvas, { onReady } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.05, 200);
  const shared = { red: { value: 0 }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, time: { value: 0 }, pr: { value: renderer.getPixelRatio() } };
  const world = new THREE.Group(); scene.add(world); // moves with scroll progress

  // textures
  const loader = new THREE.TextureLoader();
  const tex = (f, srgb = true) => { const t = loader.load(f, () => { loaded++; if (loaded === 4 && onReady) onReady(); }); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; };
  let loaded = 0;
  const dayMap = tex('vendor/textures/earth_atmos_2048.jpg');
  const nightMap = tex('vendor/textures/earth_lights_2048.png');
  const specMap = tex('vendor/textures/earth_specular_2048.jpg', false);
  const cloudMap = tex('vendor/textures/earth_clouds_1024.png', false);

  // Earth
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
    vertexShader: earthVert, fragmentShader: earthFrag,
    uniforms: { dayMap: { value: dayMap }, nightMap: { value: nightMap }, specMap: { value: specMap }, sunDir: shared.sunDir, red: shared.red },
  }));
  world.add(earth);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 72, 48), new THREE.ShaderMaterial({
    vertexShader: earthVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false,
    uniforms: { map: { value: cloudMap }, sunDir: shared.sunDir, red: shared.red },
  }));
  world.add(clouds);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.14, 72, 48), new THREE.ShaderMaterial({
    vertexShader: atmoVert, fragmentShader: atmoFrag, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { sunDir: shared.sunDir, red: shared.red, tint: { value: new THREE.Color(0.35, 0.6, 1.0) } },
  }));
  world.add(atmo);

  // Stars (soft dots) and gold sparkles (four-point stars) far away
  function makePoints(n, radius, sizeRange, color, map) {
    const pos = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos.set([r * Math.cos(t) * radius, u * radius, r * Math.sin(t) * radius], i * 3);
      size[i] = sizeRange[0] + Math.random() * (sizeRange[1] - sizeRange[0]); phase[i] = Math.random() * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({ vertexShader: starsVert, fragmentShader: starsFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: shared.time, pr: shared.pr, red: shared.red, color: { value: new THREE.Color(color) }, map: { value: map || null }, useMap: { value: map ? 1 : 0 } } });
    return new THREE.Points(geo, mat);
  }
  scene.add(makePoints(2600, 60, [1.2, 3.2], 0xffffff));
  scene.add(makePoints(90, 55, [9, 20], 0xf0c86a, sparkTexture()));

  // Satellite: bead, glow, track and streaming particles
  const glowTex = glowTexture();
  const bead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  bead.scale.setScalar(0.16); world.add(bead);
  const trackGeo = new THREE.BufferGeometry();
  const trackMat = new THREE.LineBasicMaterial({ color: 0xf0c86a, transparent: true, opacity: 0.55, depthWrite: false });
  const track = new THREE.Line(trackGeo, trackMat); world.add(track);
  const N_STREAM = 220;
  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_STREAM * 3), 3));
  streamGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(N_STREAM).fill(5), 1));
  streamGeo.setAttribute('aPhase', new THREE.BufferAttribute(Float32Array.from({ length: N_STREAM }, () => Math.random() * 10), 1));
  const stream = new THREE.Points(streamGeo, new THREE.ShaderMaterial({ vertexShader: starsVert, fragmentShader: starsFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: shared.time, pr: shared.pr, red: shared.red, color: { value: new THREE.Color(0xffe7a8) }, map: { value: null }, useMap: { value: 0 } } }));
  world.add(stream);
  const streamT = Float32Array.from({ length: N_STREAM }, () => Math.random());
  let trackPts = []; // THREE.Vector3[] in Earth-fixed units
  let sat = null, trackBuiltAt = 0;

  // Observer pin
  const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x7fd08a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pin.scale.setScalar(0.09); world.add(pin);
  let observer = { lat: 13.08, lon: 80.27 };

  // Shooting stars
  const streakTex = streakTexture();
  const shooters = [];
  function shoot() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: streakTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    const dir = new THREE.Vector3(-1 - Math.random(), -0.4 - Math.random() * 0.6, 0).normalize();
    const start = new THREE.Vector3(8 + Math.random() * 10, 6 + Math.random() * 6, -30 + Math.random() * -10);
    s.position.copy(start); s.scale.set(6, 0.3, 1); s.material.rotation = Math.atan2(dir.y, dir.x);
    scene.add(s); shooters.push({ s, dir, life: 0, dur: 0.9 + Math.random() * 0.6, speed: 26 + Math.random() * 14 });
  }
  let nextShoot = 2;

  /* -------------------------------------------------------------- update */
  function latLonToThree(latDeg, lonDeg, r = 1) {
    const la = latDeg * DEG, lo = lonDeg * DEG;
    return ecefToThree({ x: r * Math.cos(la) * Math.cos(lo), y: r * Math.cos(la) * Math.sin(lo), z: r * Math.sin(la) });
  }
  function updateSun(now) {
    const s = temeToEcefVec(sunPositionEci(now), now);
    shared.sunDir.value.copy(ecefToThree(s)).normalize();
  }
  function rebuildTrack(now) {
    if (!sat) return;
    trackPts = [];
    for (let m = 0; m <= 93; m += 1) {
      const pv = sat.at(new Date(now.getTime() + m * 60000)); if (!pv) continue;
      trackPts.push(ecefToThree(temeToEcefVec(pv.position, new Date(now.getTime() + m * 60000))).multiplyScalar(1 / R_EARTH));
    }
    trackGeo.setFromPoints(trackPts);
    trackBuiltAt = now.getTime();
  }
  function updateSat(now, dt) {
    if (!sat) { bead.visible = track.visible = stream.visible = false; return; }
    bead.visible = track.visible = stream.visible = true;
    if (now.getTime() - trackBuiltAt > 60000 || !trackPts.length) rebuildTrack(now);
    const pv = sat.at(now);
    if (pv) bead.position.copy(ecefToThree(temeToEcefVec(pv.position, now))).multiplyScalar(1 / R_EARTH);
    const pos = streamGeo.attributes.position.array;
    for (let i = 0; i < N_STREAM; i++) {
      streamT[i] = (streamT[i] + dt * 0.05) % 1;
      const f = streamT[i] * (trackPts.length - 1), k = Math.floor(f), a = trackPts[k], b = trackPts[Math.min(k + 1, trackPts.length - 1)];
      if (!a || !b) continue;
      const jitter = 0.006;
      pos[i * 3] = a.x + (b.x - a.x) * (f - k) + (Math.sin(i * 12.9) * jitter);
      pos[i * 3 + 1] = a.y + (b.y - a.y) * (f - k) + (Math.cos(i * 7.1) * jitter);
      pos[i * 3 + 2] = a.z + (b.z - a.z) * (f - k) + (Math.sin(i * 3.3) * jitter);
    }
    streamGeo.attributes.position.needsUpdate = true;
  }

  /* ------------------------------------------------------- camera & loop */
  let W = 1, H = 1, progress = 0, running = true, az = 0, el = 0.25, drag = null, autoSpin = true;
  let mx = 0, my = 0, tx = 0, ty = 0, dist = 2.9, t0 = performance.now(), last = t0;
  const home = () => { az = (observer.lon + 20) * DEG; el = Math.max(-0.6, Math.min(0.9, observer.lat * DEG * 0.6)); };
  home();
  function resize() {
    const r = canvas.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    dist = W < 700 ? 4.6 : 3.7;
  }
  window.addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; if (drag) { az -= (e.clientX - drag.x) * 0.005; el = Math.max(-1.2, Math.min(1.2, el + (e.clientY - drag.y) * 0.004)); drag = { x: e.clientX, y: e.clientY }; } }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; drag = { x: e.clientX, y: e.clientY }; autoSpin = false; canvas.style.cursor = 'grabbing'; });
  window.addEventListener('pointerup', () => { drag = null; canvas.style.cursor = 'grab'; setTimeout(() => (autoSpin = true), 4000); });
  canvas.style.cursor = 'grab';

  function frame(now) {
    if (!running) return;
    const t = (now - t0) / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
    shared.time.value = t;
    const date = new Date();
    updateSun(date);
    updateSat(date, dt);
    pin.position.copy(latLonToThree(observer.lat, observer.lon, 1.01));
    clouds.rotation.y += dt * 0.004;
    if (autoSpin && !drag) az += dt * 0.045;
    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05;
    // camera orbits the fixed Earth; scroll pushes the world down and the camera in
    const d = dist - progress * 1.1;
    const a = az + mx * 0.25, e = el - my * 0.2;
    camera.position.set(d * Math.cos(e) * Math.cos(a), d * Math.sin(e), -d * Math.cos(e) * Math.sin(a));
    // the globe's top edge sits a little below the screen centre and sinks as you scroll
    world.position.y = -progress * 1.4;
    camera.lookAt(0, world.position.y + (W < 700 ? 1.75 : 1.45), 0);
    bead.scale.setScalar(0.14 + 0.03 * Math.sin(t * 5));
    // shooting stars
    nextShoot -= dt; if (nextShoot <= 0) { shoot(); nextShoot = 3 + Math.random() * 6; }
    for (let i = shooters.length - 1; i >= 0; i--) {
      const sh = shooters[i]; sh.life += dt;
      sh.s.position.addScaledVector(sh.dir, sh.speed * dt);
      const f = sh.life / sh.dur; sh.s.material.opacity = f < 0.2 ? f / 0.2 : 1 - (f - 0.2) / 0.8;
      if (f >= 1) { scene.remove(sh.s); sh.s.material.dispose(); shooters.splice(i, 1); }
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  resize(); window.addEventListener('resize', resize);
  new IntersectionObserver(([en]) => { const was = running; running = en.isIntersecting; if (running && !was) { last = performance.now(); requestAnimationFrame(frame); } }).observe(canvas);
  requestAnimationFrame(frame);

  return {
    setProgress(p) { progress = p; },
    setSatellite(s) { sat = s; trackBuiltAt = 0; },
    setObserver(lat, lon) { observer = { lat, lon }; home(); },
    setRed(on) { shared.red.value = on ? 1 : 0; trackMat.color.set(on ? 0xff5a4a : 0xf0c86a); pin.material.color.set(on ? 0xff8a70 : 0x7fd08a); atmo.material.uniforms.tint.value.set(on ? 0xff3b2a : 0x5a99ff); },
  };
}
