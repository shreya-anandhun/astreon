// Low-precision solar position (Astronomical Almanac formula), good to about
// 0.01 degrees between 1950 and 2050. That is far more than the shadow test
// needs: a 0.01 degree error moves the shadow edge by about 1 km.
//
// The result is in the mean equator and equinox of date, which differs from
// SGP4's TEME frame by under 0.01 degrees (nutation). We treat them as equal.

import { daysSinceJ2000, gmst } from './time.js';
import { ecefToLookAngles, DEG } from './frames.js';

export const AU_KM = 149597870.7;

/** Sun position vector in km (ECI/TEME), plus its ecliptic longitude. */
export function sunPositionEci(date) {
  const n = daysSinceJ2000(date);
  const L = norm360(280.460 + 0.9856474 * n); // mean longitude, degrees
  const g = norm360(357.528 + 0.9856003 * n) * DEG; // mean anomaly, radians
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG; // ecliptic longitude
  const epsilon = (23.439 - 0.0000004 * n) * DEG; // obliquity of the ecliptic
  const R = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * AU_KM; // distance
  return {
    x: R * Math.cos(lambda),
    y: R * Math.cos(epsilon) * Math.sin(lambda),
    z: R * Math.sin(epsilon) * Math.sin(lambda),
    distanceKm: R,
  };
}

/** Unit vector toward the Sun from Earth's centre. */
export function sunDirectionEci(date) {
  const s = sunPositionEci(date);
  return { x: s.x / s.distanceKm, y: s.y / s.distanceKm, z: s.z / s.distanceKm };
}

/**
 * Sun elevation above the observer's horizon in radians (geometric centre,
 * no refraction). Civil twilight ends at -6 deg, nautical at -12, astronomical at -18.
 */
export function sunElevation(observer, date) {
  const s = sunPositionEci(date);
  const theta = gmst(date);
  const c = Math.cos(theta), sn = Math.sin(theta);
  const ecef = { x: s.x * c + s.y * sn, y: -s.x * sn + s.y * c, z: s.z };
  return ecefToLookAngles(observer.ecef, observer.latRad, observer.lonRad, ecef).elevation;
}

function norm360(d) {
  return ((d % 360) + 360) % 360;
}
