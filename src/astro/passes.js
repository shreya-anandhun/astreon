// Pass prediction. The one piece of maths Kavitha called tricky.
//
// A pass is VISIBLE only when three things are true at once:
//   1. the satellite is above about 10 degrees (below that, haze and
//      buildings win, and it is far away and faint);
//   2. the satellite is in sunlight (see eclipse.js);
//   3. the observer is in darkness: Sun more than 6 degrees below the horizon.
// Conditions 2 and 3 together are why low satellites are only seen near dusk
// and dawn: the ground is dark but 400 km up it is still daytime.
//
// Method: march through time with a coarse step, find horizon crossings,
// refine them by bisection, then sample the pass finely to find the peak and
// the visible segment. Everything is recomputed from scratch on the device,
// so it works offline.

import { lookAnglesTeme, compassPoint, ecefToTeme } from './frames.js';
import { sunDirectionEci, sunElevation } from './sun.js';
import { isSunlit } from './eclipse.js';
import { phaseAngle, apparentMagnitude } from './magnitude.js';
import { addSeconds } from './time.js';

const RAD = 180 / Math.PI;
export const MIN_VISIBLE_ELEVATION_DEG = 10;
export const DARK_SUN_ELEVATION_DEG = -6;

/** Elevation of the satellite in degrees at a time, or -999 if propagation failed. */
function elevationDeg(sat, observer, date) {
  const pv = sat.at(date);
  if (!pv) return -999;
  return lookAnglesTeme(observer, pv.position, date).elevation * RAD;
}

/** Bisect a horizon crossing between two times 'lo' (below) and 'hi' (above) to 0.25 s. */
function refineCrossing(sat, observer, lo, hi, rising) {
  for (let i = 0; i < 14; i++) {
    const mid = new Date((lo.getTime() + hi.getTime()) / 2);
    const above = elevationDeg(sat, observer, mid) > 0;
    if (above === rising) hi = mid; else lo = mid;
  }
  return rising ? hi : lo;
}

/** Full sample at one instant: look angles, sunlit, observer darkness, magnitude. */
export function sampleAt(sat, observer, date, standardMag) {
  const pv = sat.at(date);
  if (!pv) return null;
  const look = lookAnglesTeme(observer, pv.position, date);
  const sunDir = sunDirectionEci(date);
  const sunlit = isSunlit(pv.position, sunDir);
  const sunElDeg = sunElevation(observer, date) * RAD;
  const dark = sunElDeg < DARK_SUN_ELEVATION_DEG;
  const high = look.elevation * RAD >= MIN_VISIBLE_ELEVATION_DEG;
  // observer position in TEME: rotate ECEF forward by GMST (inverse of temeToEcef)
  const obsTeme = ecefToTeme(observer.ecef, date);
  const phase = phaseAngle(pv.position, obsTeme, sunDir);
  const mag = sunlit ? apparentMagnitude(standardMag, look.range, phase) : null;
  return {
    time: date,
    azDeg: look.azimuth * RAD,
    elDeg: look.elevation * RAD,
    rangeKm: look.range,
    sunlit, dark, high,
    sunElDeg,
    visible: sunlit && dark && high,
    magnitude: mag,
  };
}

/**
 * Find passes for a satellite over an observer.
 * @param sat       from makeSatellite()
 * @param observer  from makeObserver()
 * @param start     Date
 * @param days      number of days to search (default 7)
 * @param options   { standardMag, coarseStepS, fineStepS, minPeakDeg }
 * @returns array of pass objects, see below
 */
export function findPasses(sat, observer, start, days = 7, options = {}) {
  const { standardMag = null, coarseStepS = 30, fineStepS = 2, minPeakDeg = 10 } = options;
  const end = addSeconds(start, days * 86400);
  const passes = [];
  let t = start;
  let prevEl = elevationDeg(sat, observer, t);
  let guard = 0;

  while (t < end && guard++ < 200000) {
    // Adaptive stride: when far below the horizon, jump further. A LEO
    // satellite's elevation changes by at most ~1 deg/s near the horizon, so
    // a stride of (depth below horizon)/1 deg per s is safe; cap it.
    const stride = prevEl < -5 ? Math.min(coarseStepS * 4, Math.max(coarseStepS, -prevEl * 0.8)) : coarseStepS;
    const next = addSeconds(t, stride);
    const el = elevationDeg(sat, observer, next);
    if (prevEl <= 0 && el > 0) {
      const rise = refineCrossing(sat, observer, t, next, true);
      const pass = tracePass(sat, observer, rise, end, { standardMag, fineStepS });
      if (pass && pass.maxElDeg >= minPeakDeg) passes.push(pass);
      t = pass ? pass.set : next;
      prevEl = elevationDeg(sat, observer, t);
      // step past the set so we do not re-detect the same pass
      t = addSeconds(t, 1);
      continue;
    }
    if (guard === 1 && prevEl > 0) {
      // already above the horizon at the start of the window
      const pass = tracePass(sat, observer, start, end, { standardMag, fineStepS });
      if (pass && pass.maxElDeg >= minPeakDeg) passes.push(pass);
      t = addSeconds(pass ? pass.set : next, 1);
      prevEl = elevationDeg(sat, observer, t);
      continue;
    }
    t = next;
    prevEl = el;
  }
  return passes;
}

/** Walk one pass from rise to set at fine resolution and summarise it. */
function tracePass(sat, observer, rise, windowEnd, { standardMag, fineStepS }) {
  const samples = [];
  let t = rise;
  let maxSample = null;
  let last = null;
  for (let i = 0; i < 5000; i++) {
    const s = sampleAt(sat, observer, t, standardMag);
    if (!s) return null;
    if (s.elDeg < 0 && i > 0) break;
    samples.push(s);
    if (!maxSample || s.elDeg > maxSample.elDeg) maxSample = s;
    last = t;
    t = addSeconds(t, fineStepS);
    if (t > addSeconds(windowEnd, 1800)) break; // allow a pass that straddles the end
  }
  if (samples.length < 2) return null;
  const set = refineCrossing(sat, observer, last, t, false);

  // Refine the peak by sampling at 0.25 s around the best coarse sample
  let peak = maxSample;
  for (let dt = -fineStepS; dt <= fineStepS; dt += 0.25) {
    const s = sampleAt(sat, observer, addSeconds(maxSample.time, dt), standardMag);
    if (s && s.elDeg > peak.elDeg) peak = s;
  }

  // Visible segment: first and last sample with all three conditions true.
  const visibleSamples = samples.filter((s) => s.visible);
  let visible = null;
  if (visibleSamples.length) {
    const first = visibleSamples[0];
    const lastV = visibleSamples[visibleSamples.length - 1];
    const vPeak = visibleSamples.reduce((a, b) => (b.elDeg > a.elDeg ? b : a));
    const brightest = visibleSamples.reduce((a, b) => (b.magnitude != null && (a.magnitude == null || b.magnitude < a.magnitude) ? b : a));
    // Why does it end: shadow, horizon, or daylight?
    const after = samples[samples.indexOf(lastV) + 1];
    let endsBecause = 'drops below 10 degrees';
    if (after && !after.sunlit) endsBecause = 'enters Earth’s shadow';
    else if (after && !after.dark) endsBecause = 'sky gets too bright';
    const before = samples[samples.indexOf(first) - 1];
    let startsBecause = 'rises above 10 degrees';
    if (before && !before.sunlit) startsBecause = 'leaves Earth’s shadow';
    else if (before && !before.dark) startsBecause = 'sky gets dark enough';
    visible = {
      start: pick(first), peak: pick(vPeak), end: pick(lastV),
      durationS: (lastV.time - first.time) / 1000,
      magnitude: brightest.magnitude,
      startsBecause, endsBecause,
    };
  }

  // Reason it is not visible (for teaching)
  let reason = null;
  if (!visible) {
    const anyHigh = samples.some((s) => s.high);
    const anyDark = samples.some((s) => s.dark);
    const anyLit = samples.some((s) => s.sunlit);
    if (!anyHigh) reason = 'too low: never gets above 10 degrees';
    else if (!anyDark) reason = 'daytime: your sky is too bright';
    else if (!anyLit) reason = 'in Earth’s shadow the whole time';
    else reason = 'the lit part happens while your sky is bright';
  }

  return {
    rise, set,
    riseAzDeg: samples[0].azDeg,
    setAzDeg: samples[samples.length - 1].azDeg,
    maxElDeg: peak.elDeg,
    peak: pick(peak),
    durationS: (set - rise) / 1000,
    visible,
    reason,
    quality: visible ? (visible.peak.elDeg >= 40 ? 'great' : visible.peak.elDeg >= 25 ? 'good' : 'low') : 'none',
    // thinned track for the sky chart: every 10 s
    track: samples.filter((_, i) => i % Math.max(1, Math.round(10 / fineStepS)) === 0 || i === samples.length - 1)
      .map((s) => ({ t: s.time.getTime(), az: s.azDeg, el: s.elDeg, lit: s.sunlit, vis: s.visible, mag: s.magnitude })),
  };
}

function pick(s) {
  return {
    time: s.time, azDeg: s.azDeg, compass: compassPoint(s.azDeg), elDeg: s.elDeg,
    rangeKm: s.rangeKm, magnitude: s.magnitude, sunlit: s.sunlit, dark: s.dark,
  };
}
