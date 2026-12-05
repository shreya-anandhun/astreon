// Moon and planets. These come from astronomy-engine, not hand-written maths.
// Why: planetary positions need a full ephemeris (VSOP87 for the planets,
// a Moon theory with hundreds of terms) to be right to a fraction of a degree.
// That is a solved problem with well-tested code; the interesting maths for
// this project is in the satellite work. astronomy-engine is accurate to about
// 1 arcminute, far better than the eye can judge.

import * as A from '../../vendor/astronomy-engine.js';

const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

function obs(observer) {
  return new A.Observer(observer.latDeg, observer.lonDeg, observer.heightM || 0);
}

/** Moon phase, illumination and rise/set around 'date'. */
export function moonTonight(observer, date = new Date()) {
  const o = obs(observer);
  const phaseDeg = A.MoonPhase(date); // 0 new, 90 first quarter, 180 full, 270 last quarter
  const illum = A.Illumination(A.Body.Moon, date);
  const rise = A.SearchRiseSet(A.Body.Moon, o, +1, date, 1.5);
  const set = A.SearchRiseSet(A.Body.Moon, o, -1, date, 1.5);
  const eq = A.Equator(A.Body.Moon, date, o, true, true);
  const hor = A.Horizon(date, o, eq.ra, eq.dec, 'normal');
  const nextQuarter = A.SearchMoonQuarter(date);
  return {
    phaseDeg,
    phaseName: phaseName(phaseDeg),
    illuminatedFraction: illum.phase_fraction,
    magnitude: illum.mag,
    rise: rise ? rise.date : null,
    set: set ? set.date : null,
    altDeg: hor.altitude,
    azDeg: hor.azimuth,
    up: hor.altitude > 0,
    nextQuarter: { name: ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter'][nextQuarter.quarter], time: nextQuarter.time.date },
  };
}

export function phaseName(phaseDeg) {
  const p = ((phaseDeg % 360) + 360) % 360;
  if (p < 11.25 || p >= 348.75) return 'New Moon';
  if (p < 78.75) return 'Waxing Crescent';
  if (p < 101.25) return 'First Quarter';
  if (p < 168.75) return 'Waxing Gibbous';
  if (p < 191.25) return 'Full Moon';
  if (p < 258.75) return 'Waning Gibbous';
  if (p < 281.25) return 'Last Quarter';
  return 'Waning Crescent';
}

/** Sunset, end of civil twilight, start of civil twilight and sunrise bracketing tonight. */
export function nightWindow(observer, date = new Date()) {
  const o = obs(observer);
  // If it is currently night, "tonight" started at the last sunset.
  const sunAlt = sunAltitude(o, date);
  const base = sunAlt < 0 ? new Date(date.getTime() - 12 * 3600 * 1000) : date;
  const sunset = A.SearchRiseSet(A.Body.Sun, o, -1, base, 1.5);
  const duskSearchFrom = sunset ? sunset.date : base;
  const dusk = A.SearchAltitude(A.Body.Sun, o, -1, duskSearchFrom, 1, -6);
  const sunrise = A.SearchRiseSet(A.Body.Sun, o, +1, duskSearchFrom, 1.5);
  const dawn = sunrise ? A.SearchAltitude(A.Body.Sun, o, +1, new Date(sunrise.date.getTime() - 3 * 3600 * 1000), 1, -6) : null;
  return {
    sunset: sunset ? sunset.date : null,
    dusk: dusk ? dusk.date : null,
    dawn: dawn ? dawn.date : null,
    sunrise: sunrise ? sunrise.date : null,
    isNightNow: sunAlt < -6,
  };
}

function sunAltitude(o, date) {
  const eq = A.Equator(A.Body.Sun, date, o, true, true);
  return A.Horizon(date, o, eq.ra, eq.dec, 'normal').altitude;
}

/**
 * For each bright planet: is it visible tonight (above 5 degrees while the
 * Sun is below -6) and where/when. 'when' is the first moment in the night
 * window it is up, 'best' is its highest point during the night.
 */
export function planetsTonight(observer, date = new Date()) {
  const o = obs(observer);
  const night = nightWindow(observer, date);
  const from = night.dusk || date;
  const to = night.dawn || new Date(from.getTime() + 10 * 3600 * 1000);
  const out = [];
  for (const name of PLANETS) {
    const body = A.Body[name];
    let firstUp = null, best = null, lastUp = null;
    for (let t = from.getTime(); t <= to.getTime(); t += 10 * 60 * 1000) {
      const d = new Date(t);
      const eq = A.Equator(body, d, o, true, true);
      const h = A.Horizon(d, o, eq.ra, eq.dec, 'normal');
      if (h.altitude > 5) {
        const s = { time: d, altDeg: h.altitude, azDeg: h.azimuth };
        if (!firstUp) firstUp = s;
        if (!best || h.altitude > best.altDeg) best = s;
        lastUp = s;
      }
    }
    const illum = A.Illumination(body, date);
    const eqNow = A.Equator(body, date, o, true, true);
    const hNow = A.Horizon(date, o, eqNow.ra, eqNow.dec, 'normal');
    const elong = A.AngleFromSun(body, date);
    out.push({
      name, visible: !!firstUp, magnitude: illum.mag, elongationDeg: elong,
      firstUp, best, lastUp,
      nowAltDeg: hNow.altitude, nowAzDeg: hNow.azimuth,
      note: !firstUp ? (elong < 15 ? 'too close to the Sun' : 'below the horizon all night') : null,
    });
  }
  return { night, planets: out };
}

/** Current alt/az of Moon and visible planets for the sky chart. */
export function skyBodiesNow(observer, date = new Date()) {
  const o = obs(observer);
  const bodies = [];
  for (const name of ['Moon', ...PLANETS]) {
    const eq = A.Equator(A.Body[name], date, o, true, true);
    const h = A.Horizon(date, o, eq.ra, eq.dec, 'normal');
    if (h.altitude > -2) bodies.push({ name, altDeg: h.altitude, azDeg: h.azimuth, magnitude: A.Illumination(A.Body[name], date).mag });
  }
  return bodies;
}

/** Bright stars for the sky chart. astronomy-engine has DefineStar; we use a small fixed list (J2000). */
export const BRIGHT_STARS = [
  ['Sirius', 101.287, -16.716, -1.46], ['Canopus', 95.988, -52.696, -0.74], ['Arcturus', 213.915, 19.182, -0.05],
  ['Vega', 279.235, 38.784, 0.03], ['Capella', 79.172, 45.998, 0.08], ['Rigel', 78.634, -8.202, 0.13],
  ['Procyon', 114.825, 5.225, 0.34], ['Betelgeuse', 88.793, 7.407, 0.5], ['Achernar', 24.429, -57.237, 0.46],
  ['Altair', 297.696, 8.868, 0.77], ['Aldebaran', 68.980, 16.509, 0.85], ['Antares', 247.352, -26.432, 1.09],
  ['Spica', 201.298, -11.161, 0.97], ['Pollux', 116.329, 28.026, 1.14], ['Fomalhaut', 344.413, -29.622, 1.16],
  ['Deneb', 310.358, 45.280, 1.25], ['Regulus', 152.093, 11.967, 1.35], ['Alpha Cen', 219.902, -60.834, -0.27],
  ['Hadar', 210.956, -60.373, 0.61], ['Acrux', 186.650, -63.099, 0.76], ['Mimosa', 191.930, -59.689, 1.25],
];

export function starsNow(observer, date = new Date()) {
  const o = obs(observer);
  return BRIGHT_STARS.map(([name, raDeg, decDeg, mag]) => {
    const h = A.Horizon(date, o, raDeg / 15, decDeg, 'normal');
    return { name, altDeg: h.altitude, azDeg: h.azimuth, magnitude: mag };
  }).filter((s) => s.altDeg > 0);
}
