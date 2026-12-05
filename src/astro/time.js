// Time helpers. Everything internal is UTC. Nothing here is approximate
// beyond what is noted: we ignore the difference between UTC and UT1
// (under 0.9 s), which moves the Earth's rotation by under 0.004 degrees.

const MS_PER_DAY = 86400000;
export const J2000_JD = 2451545.0; // Julian Date of 2000-01-01 12:00 UTC

/** Julian Date of a JavaScript Date (UTC). */
export function julianDate(date) {
  // Unix epoch 1970-01-01T00:00Z is JD 2440587.5
  return date.getTime() / MS_PER_DAY + 2440587.5;
}

/** Days since J2000.0 (fractional). */
export function daysSinceJ2000(date) {
  return julianDate(date) - J2000_JD;
}

/**
 * Greenwich Mean Sidereal Time in radians (IAU 1982 expression, as used by
 * Vallado and satellite.js). It is the angle between the vernal equinox and
 * the Greenwich meridian: how far the Earth has turned "under" the stars.
 * Rotating a TEME/ECI vector by -GMST about the z axis gives Earth-fixed.
 */
export function gmst(date) {
  const T = (julianDate(date) - J2000_JD) / 36525; // Julian centuries since J2000
  let seconds =
    67310.54841 + (876600 * 3600 + 8640184.812866) * T + 0.093104 * T * T - 6.2e-6 * T * T * T;
  seconds = ((seconds % 86400) + 86400) % 86400; // wrap into one sidereal day
  return (seconds / 240) * (Math.PI / 180); // 240 s of time = 1 degree
}

/** Add seconds to a Date, returning a new Date. */
export function addSeconds(date, s) {
  return new Date(date.getTime() + s * 1000);
}

/** Age of an element set in days at a given moment (OMM EPOCH is UTC without a Z). */
export function elementAgeDays(epochIso, now = new Date()) {
  const epoch = new Date(epochIso.endsWith('Z') ? epochIso : epochIso + 'Z');
  return (now.getTime() - epoch.getTime()) / MS_PER_DAY;
}
