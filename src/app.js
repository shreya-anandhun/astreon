// Astreon: wiring. Loads data, holds state, renders the panels, and
// keeps the live bits ticking. The maths lives in src/astro/, the drawing in
// src/ui/. Nothing here talks to a server except the one CelesTrak fetch.

import { makeObserver, compassPoint, temeToEcef, ecefToGeodetic } from './astro/frames.js';
import { makeSatellite } from './astro/propagate.js';
import { findPasses } from './astro/passes.js';
import { subPoint, groundTrack } from './astro/groundtrack.js';
import { sunPositionEci, sunDirectionEci } from './astro/sun.js';
import { isSunlit } from './astro/eclipse.js';
import { elementAgeDays } from './astro/time.js';
import { describeMagnitude } from './astro/magnitude.js';
import { moonTonight, planetsTonight, nightWindow, skyBodiesNow, starsNow } from './astro/tonight.js';
import { loadElements, freshness, formatAge } from './data.js';
import { DEFAULT_LOCATION, CITIES, savedLocation, saveLocation, requestDeviceLocation, formatLatLon } from './location.js';
import { alertSettings, saveAlertSettings, requestPermission, schedule as scheduleAlert, cancel as cancelAlert } from './alerts.js';
import { initExplain, GLOSSARY, openExplain } from './ui/explain.js';
import { createMap } from './ui/map.js';
import { createSkyChart } from './ui/skychart.js';
import { initLanding, popNumber } from './ui/landing.js';
import { initSparkles, setSparklesEnabled, decorate, burst } from './ui/sparkles.js';
import { initMotion } from './ui/motion.js';
import { setLandRings, regionName } from './ui/regions.js';

const $ = (id) => document.getElementById(id);
const RAD = 180 / Math.PI;
const state = {
  location: savedLocation() || DEFAULT_LOCATION,
  observer: null, bundle: null, catalogue: null, sat: null, satMeta: null,
  passes: [], selectedPass: null, nextPass: null, map: null, sky: null, coastline: null, showAll: false, hero: null,
};

/* ------------------------------------------------------------ formatting */
const fmtT = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtTs = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtDay = (d) => {
  const today = new Date(); const tomorrow = new Date(today.getTime() + 86400000);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, today)) return 'Tonight / today'; if (same(d, tomorrow)) return 'Tomorrow';
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
};
const dur = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60).toString().padStart(2, '0')} s` : `${Math.round(s)} s`);
const mag = (m) => (m == null ? 'unknown' : (m <= 0 ? '−' : '') + Math.abs(m).toFixed(1));
function toast(msg, ms = 3200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------------------------------------------------------------- theme */
function initTheme() {
  const html = document.documentElement;
  const saved = localStorage.getItem('overhead.theme'); if (saved) html.dataset.theme = saved;
  const savedText = localStorage.getItem('overhead.text'); if (savedText) html.dataset.text = savedText;
  const sync = () => { const red = html.dataset.theme === 'red'; $('themeToggle').setAttribute('aria-pressed', red); document.querySelector('meta[name=theme-color]').content = '#000'; setSparklesEnabled(!red); state.hero?.setRed?.(red); };
  $('themeToggle').addEventListener('click', () => { html.dataset.theme = html.dataset.theme === 'red' ? 'dark' : 'red'; localStorage.setItem('overhead.theme', html.dataset.theme); sync(); renderAllStatic(); toast(html.dataset.theme === 'red' ? 'Red-light mode: keeps your night vision' : 'Dark mode'); });
  $('textToggle').addEventListener('click', () => { html.dataset.text = html.dataset.text === 'xl' ? 'large' : 'xl'; localStorage.setItem('overhead.text', html.dataset.text); setTimeout(() => { state.map?.resize(); state.sky?.resize(); renderAllStatic(); }, 50); });
  sync();
}

/* ------------------------------------------------------------- location */
function setLocation(loc, { announce = true } = {}) {
  state.location = loc;
  state.observer = makeObserver(loc.lat, loc.lon, loc.height || 0);
  state.hero?.setObserver?.(loc.lat, loc.lon);
  saveLocation(loc);
  $('locName').textContent = loc.name === 'Your location' ? `Your location · ${formatLatLon(loc.lat, loc.lon)}` : `${loc.name} · ${formatLatLon(loc.lat, loc.lon)}`;
  $('passesLoc').textContent = loc.name.replace(' (default)', '');
  if (loc.source === 'default') showNotice(`Using <b>Chennai</b> as your location. For passes over your own sky, <button class="tlink" id="noticeLoc">use this device’s location</button> or pick a city.`);
  else hideNotice();
  if (announce) toast(`Location: ${loc.name}`);
  recompute();
}
function showNotice(html, bad = false) { const n = $('notice'); n.innerHTML = html; n.hidden = false; n.classList.toggle('bad', bad); n.querySelector('#noticeLoc')?.addEventListener('click', useDevice); }
function hideNotice() { $('notice').hidden = true; }
async function useDevice() {
  $('locError').hidden = true;
  try { const loc = await requestDeviceLocation(); $('locDialog').close(); setLocation(loc); }
  catch (reason) { $('locError').textContent = `${reason} You can pick a city or type coordinates instead; Chennai stays the default.`; $('locError').hidden = false; if (!$('locDialog').open) { toast(reason); } }
}
function initLocationUI() {
  const sel = $('citySelect');
  sel.innerHTML = '<option value="">— choose —</option>' + CITIES.map(([n, la, lo]) => `<option value="${la},${lo}">${n}</option>`).join('');
  sel.addEventListener('change', () => { if (!sel.value) return; const [la, lo] = sel.value.split(',').map(Number); $('latInput').value = la; $('lonInput').value = lo; });
  $('locBtn').addEventListener('click', () => { $('latInput').value = state.location.lat; $('lonInput').value = state.location.lon; $('locError').hidden = true; $('locDialog').showModal(); });
  $('locCancel').addEventListener('click', () => $('locDialog').close());
  $('useDevice').addEventListener('click', useDevice);
  $('locApply').addEventListener('click', () => {
    const la = parseFloat($('latInput').value), lo = parseFloat($('lonInput').value);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) { $('locError').textContent = 'Latitude must be −90 to 90 and longitude −180 to 180.'; $('locError').hidden = false; return; }
    const city = CITIES.find(([, a, b]) => a === la && b === lo);
    $('locDialog').close();
    setLocation({ name: city ? city[0] : 'Custom point', lat: la, lon: lo, height: 0, source: city ? 'city' : 'manual' });
  });
}

/* ------------------------------------------------------------ satellites */
function stdMag(id) { const m = state.catalogue?.standardMags?.[String(id)]; return m == null ? null : m; }
function selectSatellite(id, { announce = true } = {}) {
  const rec = state.bundle.records.find((r) => r.NORAD_CAT_ID === id);
  if (!rec) { toast('No orbit data for that satellite in the current set.'); return; }
  const meta = state.catalogue.featured.find((f) => f.id === id);
  state.sat = makeSatellite(rec);
  state.hero?.setSatellite?.(state.sat);
  state.satMeta = meta || { id, name: prettyName(rec.OBJECT_NAME), fullName: rec.OBJECT_NAME, standardMag: stdMag(id), blurb: null };
  localStorage.setItem('overhead.sat', String(id));
  for (const el of ['satName', 'tonightSat', 'mapSat']) $(el).textContent = el === 'satName' ? state.satMeta.name : (id === 25544 ? 'the ISS' : state.satMeta.name);
  renderFeatured();
  if (announce) toast(`Tracking ${state.satMeta.fullName || state.satMeta.name}`);
  recompute();
}
const prettyName = (n) => n.replace(/\s*\(.*\)\s*/, '').replace(/\bR\/B\b/, 'rocket body').replace(/\bDEB\b/, 'debris');
function renderFeatured() {
  $('satFeatured').innerHTML = state.catalogue.featured.map((f) => `<button type="button" class="feat ${state.satMeta?.id === f.id ? 'active' : ''}" data-id="${f.id}"><b>${f.name}</b><span>#${f.id}</span></button>`).join('');
  $('satFeatured').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { selectSatellite(Number(b.dataset.id)); $('satDialog').close(); }));
}
function initSatUI() {
  $('satBtn').addEventListener('click', () => { $('satSearch').value = ''; renderSearch(''); $('satDialog').showModal(); });
  $('satCancel').addEventListener('click', () => $('satDialog').close());
  $('satSearch').addEventListener('input', (e) => renderSearch(e.target.value));
}
function renderSearch(q) {
  q = q.trim().toLowerCase();
  const recs = state.bundle.records.filter((r) => !q || r.OBJECT_NAME.toLowerCase().includes(q) || String(r.NORAD_CAT_ID).includes(q)).slice(0, 40);
  $('satResults').innerHTML = recs.map((r) => `<li><button type="button" data-id="${r.NORAD_CAT_ID}">${r.OBJECT_NAME}<span>#${r.NORAD_CAT_ID} · ${stdMag(r.NORAD_CAT_ID) == null ? 'brightness unknown' : 'std mag ' + stdMag(r.NORAD_CAT_ID)}</span></button></li>`).join('') || '<li class="muted">No match in the bright-satellite list.</li>';
  $('satResults').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { selectSatellite(Number(b.dataset.id)); $('satDialog').close(); }));
}

/* ------------------------------------------------------------- freshness */
function renderFreshness() {
  if (!state.sat) return;
  const ageDays = elementAgeDays(state.sat.epoch);
  const f = freshness(ageDays);
  const ageTxt = ageDays < 1 ? `${(ageDays * 24).toFixed(1)} h old` : `${ageDays.toFixed(1)} days old`;
  $('freshBadge').dataset.level = f.level; $('freshBadge').querySelector('span').textContent = `orbit data ${ageTxt}`;
  const fd = $('dataFresh'); fd.querySelector('.fdot').dataset.level = f.level;
  fd.querySelector('span').textContent = `Orbit data ${ageTxt} (${f.label}) · ${state.bundle.source} · fetched ${formatAge(Date.now() - state.bundle.fetchedAt)}`;
  fd.title = f.advice;
  if (f.level === 'bad') showNotice(`<b>Orbit data is ${ageTxt}.</b> ${f.advice}`, true);
}

/* --------------------------------------------------------------- compute */
let computeTimer = null;
function recompute() {
  if (!state.sat || !state.observer) return;
  clearTimeout(computeTimer);
  $('passList').innerHTML = '<li class="muted">computing passes on this device…</li>';
  computeTimer = setTimeout(() => {
    const t0 = performance.now();
    state.passes = findPasses(state.sat, state.observer, new Date(), 7, { standardMag: state.satMeta.standardMag });
    console.info(`passes: ${state.passes.length} in ${(performance.now() - t0).toFixed(0)} ms`);
    pickNextPass();
    renderFreshness();
    renderAllStatic();
  }, 30);
}
function pickNextPass() {
  const now = Date.now();
  const vis = state.passes.filter((p) => p.visible && p.visible.end.time.getTime() > now);
  state.nextPass = vis.find((p) => p.visible.peak.elDeg >= 30) || vis[0] || null;
  state.nextPassIsGood = !!state.nextPass && state.nextPass.visible.peak.elDeg >= 30;
  state.selectedPass = state.selectedPass && state.passes.includes(state.selectedPass) ? state.selectedPass : (state.nextPass || vis[0] || null);
  setupAlert();
}

function renderAllStatic() {
  renderTonight(); renderPasses(); renderSkySelect(); renderSky(); renderMoonPlanets(); renderLearn();
  decorate();
  document.querySelectorAll('.next-summary .stat').forEach((st, i) => setTimeout(() => { st.classList.add('pop'); setTimeout(() => st.classList.remove('pop'), 600); }, i * 90));
}

/* --------------------------------------------------------------- tonight */
function renderTonight() {
  const p = state.nextPass; const sum = $('nextSummary');
  if (!p) {
    sum.innerHTML = `<p class="lead">No visible pass of <b>${state.satMeta.name}</b> from here in the next 7 days. ${state.passes.length ? 'It does fly over, but never while it is sunlit and your sky is dark.' : 'It does not come above 10° here this week.'} Try another satellite, or check back in a few days.</p>`;
    $('cdLabel').textContent = 'no visible pass this week';
    return;
  }
  const v = p.visible;
  sum.innerHTML = `
    <p class="lead">Look <b>${v.start.compass}</b> at <b>${fmtT(v.start.time)}</b>. It climbs to <b>${Math.round(v.peak.elDeg)}°</b> in the <b>${v.peak.compass}</b> at ${fmtT(v.peak.time)}, then ${v.endsBecause} ${v.end.compass === v.peak.compass ? '' : 'towards the ' + v.end.compass} at ${fmtT(v.end.time)}.${state.nextPassIsGood ? '' : ' (Low pass: nothing better this week.)'}</p>
    <div class="stat"><b>${dur(v.durationS)}</b><span>visible for</span></div>
    <div class="stat"><b>${mag(v.magnitude)}</b><span data-explain="magnitude" class="term">brightness</span></div>
    <div class="stat"><b>${Math.round(v.peak.elDeg)}°</b><span data-explain="elevation" class="term">highest</span></div>
    <div class="stat"><b>${Math.round(v.peak.rangeKm)} km</b><span>closest</span></div>
    <div class="stat"><b>${fmtDay(v.start.time)}</b><span>when</span></div>
    <div class="stat"><b class="badge ${p.quality}">${p.quality}</b><span data-explain="quality" class="term">quality</span></div>`;
  // Sun / darkness card
  const nw = nightWindow(state.observer);
  const rows = [['Sunset', nw.sunset], ['Dark enough (Sun −6°)', nw.dusk], ['Dawn begins', nw.dawn], ['Sunrise', nw.sunrise]];
  $('sunTimes').innerHTML = rows.filter(([, d]) => d).map(([k, d]) => `<dt>${k}</dt><dd>${fmtT(d)}</dd>`).join('');
  const allLit = state.passes.length > 3 && state.passes.every((q) => q.track.every((pt) => pt.lit));
  $('betaNote').hidden = !allLit;
  if (allLit) $('betaNote').innerHTML = `This week ${state.satMeta.name} never enters Earth’s shadow, so every night-time pass is visible. <button class="tlink" data-explain="beta">Why?</button>`;
}
function tickCountdown() {
  const p = state.nextPass; const now = Date.now();
  if (!p) { for (const k of ['cdH', 'cdM', 'cdS']) $(k).textContent = '--'; return; }
  const start = p.visible.start.time.getTime(), end = p.visible.end.time.getTime();
  let ms, label;
  if (now < start) { ms = start - now; label = `until the next ${state.nextPassIsGood ? 'good ' : ''}pass`; }
  else if (now <= end) { ms = end - now; label = '▲ LOOK UP NOW · visible for'; }
  else { pickNextPass(); renderAllStatic(); return; }
  const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const setDigit = (id, v) => { const el = $(id); if (el.textContent !== v) { el.textContent = v; el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); } };
  setDigit('cdH', h > 99 ? `${Math.floor(h / 24)}d` : String(h).padStart(2, '0'));
  setDigit('cdM', h > 99 ? String(h % 24).padStart(2, 'h') : String(m).padStart(2, '0'));
  setDigit('cdS', h > 99 ? String(m).padStart(2, '0') : String(sec).padStart(2, '0'));
  $('cdLabel').textContent = label + (h > 99 ? ' (days:hours:min)' : '');
  $('nextCard').classList.toggle('live', now >= start);
}

/* ---------------------------------------------------------------- alerts */
function setupAlert() {
  const s = alertSettings();
  $('alertToggle').checked = s.enabled; $('alertMinutes').value = String(s.minutesBefore);
  cancelAlert();
  if (s.enabled && state.nextPass) {
    const at = scheduleAlert(state.nextPass, state.satMeta.name, s.minutesBefore, (title, body) => toast(`${title}: ${body}`, 15000));
    $('alertNote').textContent = at ? `Alert set for ${fmtT(at)} (${s.minutesBefore} min before). Fires only while this page is open; on iPhone, add the page to your Home Screen first.` : 'The next pass starts too soon for that lead time. Alert will apply to the one after.';
  } else $('alertNote').textContent = 'Alerts only fire while this page is open: there is no server to push them. On iPhone, add the page to your Home Screen first.';
}
function initAlertUI() {
  $('alertToggle').addEventListener('change', async (e) => {
    if (e.target.checked) { const perm = await requestPermission(); if (perm !== 'granted') { toast(perm === 'unsupported' ? 'This browser cannot show notifications; you will get an on-page banner instead.' : 'Notifications blocked; you will get an on-page banner instead.', 5000); } }
    saveAlertSettings({ enabled: e.target.checked, minutesBefore: Number($('alertMinutes').value) }); setupAlert();
  });
  $('alertMinutes').addEventListener('change', () => { saveAlertSettings({ enabled: $('alertToggle').checked, minutesBefore: Number($('alertMinutes').value) }); setupAlert(); });
}

/* ---------------------------------------------------------------- passes */
function renderPasses() {
  const list = $('passList'); const now = Date.now();
  const shown = state.passes.filter((p) => p.set.getTime() > now && (state.showAll || p.visible));
  if (!shown.length) { list.innerHTML = `<li class="muted">${state.showAll ? 'No passes above 10° this week.' : 'No visible passes this week. Tick “show passes you can’t see” to see the daytime and shadowed ones, and why.'}</li>`; return; }
  let lastDay = ''; const parts = [];
  for (const p of shown) {
    const when = p.visible ? p.visible.start.time : p.rise;
    const day = fmtDay(when); if (day !== lastDay) { parts.push(`<li class="day-head">${day}</li>`); lastDay = day; }
    const idx = state.passes.indexOf(p);
    if (p.visible) {
      const v = p.visible;
      parts.push(`<li class="pass ${state.selectedPass === p ? 'selected' : ''}" data-i="${idx}" tabindex="0" role="button" aria-label="Pass at ${fmtT(v.start.time)}">
        <div class="when"><b>${fmtT(v.start.time)}</b><span>${dur(v.durationS)}</span></div>
        <div class="what"><span class="path"><b>${v.start.compass}</b> → up to <b>${Math.round(v.peak.elDeg)}°</b> in the <b>${v.peak.compass}</b> → <b>${v.end.compass}</b></span>
          <span class="meta">mag ${mag(v.magnitude)} · ${describeMagnitude(v.magnitude)} · ends as it ${v.endsBecause}</span></div>
        <span class="badge ${p.quality}">${p.quality}</span></li>`);
    } else {
      parts.push(`<li class="pass invisible" aria-label="Invisible pass at ${fmtT(p.rise)}">
        <div class="when"><b>${fmtT(p.rise)}</b><span>${dur(p.durationS)}</span></div>
        <div class="what"><span class="path">${compassPoint(p.riseAzDeg)} → ${Math.round(p.maxElDeg)}° → ${compassPoint(p.setAzDeg)}</span></div>
        <span class="badge none">not visible</span>
        <div class="why">Why not: ${p.reason}. <button class="tlink" data-explain="whyDusk">Explain</button></div></li>`);
    }
  }
  list.innerHTML = parts.join('');
  const io = new IntersectionObserver((es) => es.forEach((en, i) => { if (en.isIntersecting) { setTimeout(() => en.target.classList.add('is-in'), (i % 8) * 70); io.unobserve(en.target); } }), { threshold: 0.15 });
  list.querySelectorAll('.pass').forEach((li) => io.observe(li));
  list.querySelectorAll('.pass:not(.invisible)').forEach((li) => {
    const go = (e) => { state.selectedPass = state.passes[Number(li.dataset.i)]; if (e && e.clientX) burst(e.clientX, e.clientY, 10); renderPasses(); renderSkySelect(); renderSky(); document.getElementById('sky').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    li.addEventListener('click', (e) => { if (!e.target.closest('[data-explain]')) go(e); });
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
}

/* ------------------------------------------------------------- sky chart */
function renderSkySelect() {
  const sel = $('skyPassSelect'); const vis = state.passes.filter((p) => p.visible && p.visible.end.time.getTime() > Date.now());
  sel.innerHTML = vis.map((p) => `<option value="${state.passes.indexOf(p)}" ${p === state.selectedPass ? 'selected' : ''}>${fmtDay(p.visible.start.time)} ${fmtT(p.visible.start.time)} · ${Math.round(p.visible.peak.elDeg)}° ${p.visible.peak.compass}</option>`).join('') || '<option>No visible pass</option>';
}
function renderSky() {
  if (!state.sky) return;
  const p = state.selectedPass; const when = p ? (Date.now() >= p.rise.getTime() && Date.now() <= p.set.getTime() ? new Date() : p.visible ? p.visible.peak.time : p.peak.time) : new Date();
  state.sky.render({ pass: p, now: new Date(), bodies: skyBodiesNow(state.observer, when), stars: starsNow(state.observer, when), satName: state.satMeta?.name });
}

/* ------------------------------------------------------- moon and planets */
function renderMoonPlanets() {
  const m = moonTonight(state.observer);
  drawMoon($('moonCanvas'), m.phaseDeg);
  $('moonInfo').innerHTML = `<h3><span class="term" data-explain="moonPhase">${m.phaseName}</span></h3><p class="mono">${Math.round(m.illuminatedFraction * 100)}% lit · mag ${mag(m.magnitude)}</p>
    <p>${m.up ? `Up now: ${Math.round(m.altDeg)}° in the ${compassPoint(m.azDeg)}.` : 'Below the horizon now.'}</p>
    <p class="mono">${m.rise ? 'rises ' + fmtT(m.rise) : ''}${m.rise && m.set ? ' · ' : ''}${m.set ? 'sets ' + fmtT(m.set) : ''}</p>
    <p class="fineprint">${m.nextQuarter.name} on ${m.nextQuarter.time.toLocaleDateString([], { day: 'numeric', month: 'short' })}.</p>`;
  const { planets } = planetsTonight(state.observer);
  const sym = { Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄' };
  $('planetList').innerHTML = planets.map((p) => `<li class="planet ${p.visible ? '' : 'hidden-planet'}"><span class="sym">${sym[p.name]}</span>
    <div><b>${p.name}</b><span class="where">${p.visible
      ? `Visible tonight: ${p.nowAltDeg > 5 ? `now ${Math.round(p.nowAltDeg)}° up in the ${compassPoint(p.nowAzDeg)}` : `from ${fmtT(p.firstUp.time)}, ${Math.round(p.firstUp.altDeg)}° in the ${compassPoint(p.firstUp.azDeg)}`}; highest ${Math.round(p.best.altDeg)}° ${compassPoint(p.best.azDeg)} at ${fmtT(p.best.time)}${p.lastUp && p.lastUp.time > p.best.time ? `; sets ~${fmtT(p.lastUp.time)}` : ''}.`
      : `Not visible tonight: ${p.note}.`}</span></div><span class="mag">mag ${mag(p.magnitude)}</span></li>`).join('');
}
function drawMoon(canvas, phaseDeg) {
  const ctx = canvas.getContext('2d'); const S = canvas.width; const r = S * 0.42, cx = S / 2, cy = S / 2;
  const cs = getComputedStyle(document.documentElement); const moon = cs.getPropertyValue('--moon').trim();
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = moon; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  // shadow: phase 0 = new (all dark), 180 = full. Waxing: lit on the right (northern hemisphere view; from Chennai near the equator it's close enough).
  const ph = ((phaseDeg % 360) + 360) % 360; const k = Math.cos(ph * Math.PI / 180); // +1 new, -1 full
  ctx.fillStyle = 'rgba(0,0,0,0.92)'; ctx.beginPath();
  if (ph <= 180) { ctx.arc(cx, cy, r, Math.PI / 2, -Math.PI / 2); ctx.ellipse(cx, cy, Math.abs(k) * r, r, 0, -Math.PI / 2, Math.PI / 2, k < 0); }
  else { ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2); ctx.ellipse(cx, cy, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k < 0); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
}

/* ----------------------------------------------------------------- learn */
function renderLearn() {
  const order = ['whyDusk', 'pass', 'shadow', 'lookAngles', 'epoch', 'sgp4', 'magnitude', 'skyChart', 'planets', 'twilight', 'beta', 'offline', 'approx', 'footprint', 'groundTrack', 'speed'];
  $('learnGrid').innerHTML = order.map((k, i) => `<button type="button" class="learn-card" data-explain="${k}"><span class="q">Q${String(i + 1).padStart(2, '0')}</span><b>${GLOSSARY[k].title}</b><span>${GLOSSARY[k].body.slice(0, 90).replace(/\s\S*$/, '')}…</span></button>`).join('');
}

/* -------------------------------------------------------------- live loop */
let lastTrackAt = 0, track = [];
function live() {
  const now = new Date();
  $('clock').textContent = fmtTs(now);
  tickCountdown();
  if (state.sat && state.map) {
    const sp = subPoint(state.sat, now);
    if (sp) {
      if (now - lastTrackAt > 60000) { track = groundTrack(state.sat, now, 90, 30); lastTrackAt = now; }
      const sunEcef = temeToEcef(sunPositionEci(now), now); const g = ecefToGeodetic(sunEcef);
      const sunSub = { latDeg: g.latRad * RAD, lonDeg: g.lonRad * RAD };
      state.map.render({ sub: sp, track, observer: state.observer, sunSub, heightKm: sp.heightKm, name: state.satMeta.name });
      const lit = isSunlit(state.sat.at(now).position, sunDirectionEci(now));
      $('stLat').textContent = `${Math.abs(sp.latDeg).toFixed(2)}° ${sp.latDeg >= 0 ? 'N' : 'S'}`;
      $('stLon').textContent = `${Math.abs(sp.lonDeg).toFixed(2)}° ${sp.lonDeg >= 0 ? 'E' : 'W'}`;
      $('stAlt').textContent = `${sp.heightKm.toFixed(0)} km`;
      $('stSpeed').textContent = `${(sp.speedKmS * 3600).toLocaleString(undefined, { maximumFractionDigits: 0 })} km/h`;
      const region = regionName(sp.latDeg, sp.lonDeg);
      $('stOver').textContent = region;
      $('stLit').textContent = lit ? 'yes, in sunlight' : 'no, in shadow';
      $('heroTickerText').textContent = `${state.satMeta.name} is over ${region} right now · ${sp.heightKm.toFixed(0)} km up · ${(sp.speedKmS * 3600).toFixed(0)} km/h · ${lit ? 'sunlit' : 'in Earth’s shadow'}`;
    }
    // redraw the sky chart every second only while a pass is in progress
    const p = state.selectedPass; if (p && now >= p.rise && now <= p.set) renderSky();
  }
  setTimeout(live, 1000);
}

/* ------------------------------------------------------------------ init */
async function init() {
  initExplain(); initSparkles(); const landing = initLanding(); state.hero = landing.hero; initTheme(); initMotion(); initLocationUI(); initSatUI(); initAlertUI();
  $('showAll').addEventListener('change', (e) => { state.showAll = e.target.checked; renderPasses(); });
  $('skyPassSelect').addEventListener('change', (e) => { state.selectedPass = state.passes[Number(e.target.value)] || null; renderPasses(); renderSky(); });
  addEventListener('online', () => { $('offlineBadge').hidden = true; toast('Back online: refreshing orbit data'); loadData(true); });
  addEventListener('offline', () => { $('offlineBadge').hidden = false; });
  $('offlineBadge').hidden = navigator.onLine;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW failed', e));

  state.map = createMap($('mapCanvas')); state.sky = createSkyChart($('skyCanvas'));
  addEventListener('resize', () => { state.map.resize(); state.sky.resize(); renderSky(); });
  state.observer = makeObserver(state.location.lat, state.location.lon, state.location.height || 0);

  const [catalogue, coast] = await Promise.all([
    fetch('data/satellites.json').then((r) => r.json()),
    fetch('data/coastline.json').then((r) => r.json()).catch(() => ({ rings: [] })),
  ]);
  state.catalogue = catalogue; state.coastline = coast.rings; state.map.setCoastline(coast.rings); setLandRings(coast.rings);
  await loadData(false);
  setLocation(state.location, { announce: false });
  live();
}
async function loadData(force) {
  try {
    state.bundle = await loadElements({ force });
    const wanted = Number(localStorage.getItem('overhead.sat')) || 25544;
    selectSatellite(state.bundle.records.some((r) => r.NORAD_CAT_ID === wanted) ? wanted : 25544, { announce: false });
    if (state.bundle.stale) toast('Could not reach CelesTrak; using the last saved orbit data.', 5000);
  } catch (e) {
    showNotice(`<b>No orbit data yet.</b> This first visit needs a connection to download a few kilobytes of orbit numbers; after that the page works offline. (${e.message})`, true);
    $('cdLabel').textContent = 'waiting for orbit data';
  }
}
init();
