// Coordinate frames, written by hand so the maths is visible.
//
//   TEME  : "True Equator, Mean Equinox" inertial frame that SGP4 outputs.
//           x points roughly at the vernal equinox, z along Earth's spin axis.
//   ECEF  : Earth-Centred Earth-Fixed. Same z axis, but x points through the
//           Greenwich meridian and the frame turns with the planet.
//   ENU   : East, North, Up at the observer. From here azimuth and elevation
//           fall out with one atan2 and one asin.
//
// Units: kilometres and radians throughout.

import { gmst } from './time.js';

export const WGS84_A = 6378.137; // Earth equatorial radius, km
export const WGS84_F = 1 / 298.257223563; // flattening
export const WGS84_E2 = 2 * WGS84_F - WGS84_F * WGS84_F; // eccentricity squared
export const DEG = Math.PI / 180;

/**
 * TEME -> ECEF. The Earth has rotated by GMST since the equinox direction,
 * so we rotate the vector the other way about z. Polar motion (a few metres)
 * and nutation of the equinox (TEME is already "true equator") are ignored.
 */
export function temeToEcef(rTeme, date) {
  const theta = gmst(date);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: rTeme.x * c + rTeme.y * s,
    y: -rTeme.x * s + rTeme.y * c,
    z: rTeme.z,
  };
}

/** ECEF -> TEME: the inverse rotation (by -GMST about z). */
export function ecefToTeme(rEcef, date) {
  const theta = gmst(date);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return {
    x: rEcef.x * c - rEcef.y * s,
    y: rEcef.x * s + rEcef.y * c,
    z: rEcef.z,
  };
}

/**
 * Observer latitude/longitude/height -> ECEF on the WGS84 ellipsoid.
 * N is the radius of curvature in the prime vertical: the distance from
 * the surface down the normal to where it meets the spin axis.
 */
export function geodeticToEcef(latRad, lonRad, heightKm = 0) {
  const sinLat = Math.sin(latRad);
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  return {
    x: (N + heightKm) * Math.cos(latRad) * Math.cos(lonRad),
    y: (N + heightKm) * Math.cos(latRad) * Math.sin(lonRad),
    z: (N * (1 - WGS84_E2) + heightKm) * sinLat,
  };
}

/**
 * ECEF -> geodetic lat/lon/height (iterative, converges in a few steps).
 * Used for the ground track: where is the satellite directly above right now?
 */
export function ecefToGeodetic(r) {
  const lon = Math.atan2(r.y, r.x);
  const p = Math.hypot(r.x, r.y);
  let lat = Math.atan2(r.z, p * (1 - WGS84_E2));
  let N = WGS84_A;
  for (let i = 0; i < 6; i++) {
    const sinLat = Math.sin(lat);
    N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
    lat = Math.atan2(r.z + WGS84_E2 * N * sinLat, p);
  }
  const height = p / Math.cos(lat) - N;
  return { latRad: lat, lonRad: lon, heightKm: height };
}

/**
 * Where does a point in ECEF appear in the observer's sky?
 * Returns azimuth (radians, 0 = north, clockwise through east), elevation
 * (radians above the horizon) and range (km).
 *
 * Steps: 1) difference vector from observer to target;
 *        2) rotate it into the local East/North/Up axes;
 *        3) azimuth = atan2(E, N), elevation = asin(U / range).
 */
export function ecefToLookAngles(observerEcef, latRad, lonRad, targetEcef) {
  const dx = targetEcef.x - observerEcef.x;
  const dy = targetEcef.y - observerEcef.y;
  const dz = targetEcef.z - observerEcef.z;
  const sinLat = Math.sin(latRad), cosLat = Math.cos(latRad);
  const sinLon = Math.sin(lonRad), cosLon = Math.cos(lonRad);
  // East, North, Up unit vectors expressed in ECEF, dotted with (dx,dy,dz)
  const east = -sinLon * dx + cosLon * dy;
  const north = -sinLat * cosLon * dx - sinLat * sinLon * dy + cosLat * dz;
  const up = cosLat * cosLon * dx + cosLat * sinLon * dy + sinLat * dz;
  const range = Math.sqrt(dx * dx + dy * dy + dz * dz);
  let az = Math.atan2(east, north);
  if (az < 0) az += 2 * Math.PI;
  // clamp: rounding can push up/range a hair past 1 at the zenith, and asin(1.0000001) is NaN
  const ratio = Math.max(-1, Math.min(1, up / range));
  return { azimuth: az, elevation: Math.asin(ratio), range };
}

/** Convenience: build an observer once and reuse it for many look-ups. */
export function makeObserver(latDeg, lonDeg, heightM = 0) {
  const latRad = latDeg * DEG;
  const lonRad = lonDeg * DEG;
  return {
    latDeg, lonDeg, heightM, latRad, lonRad,
    ecef: geodeticToEcef(latRad, lonRad, heightM / 1000),
  };
}

/** Look angles of a TEME position for an observer at a given time. */
export function lookAnglesTeme(observer, rTeme, date) {
  return ecefToLookAngles(observer.ecef, observer.latRad, observer.lonRad, temeToEcef(rTeme, date));
}

/** Compass point for an azimuth in degrees: 16 points, "N", "NNE", ... */
export function compassPoint(azDeg) {
  const points = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return points[Math.round((((azDeg % 360) + 360) % 360) / 22.5) % 16];
}
