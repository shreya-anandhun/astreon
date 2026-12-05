// Sub-satellite point (latitude, longitude, height) for the world map.
import { temeToEcef, ecefToGeodetic } from './frames.js';

const RAD = 180 / Math.PI;

export function subPoint(sat, date) {
  const pv = sat.at(date);
  if (!pv) return null;
  const g = ecefToGeodetic(temeToEcef(pv.position, date));
  const v = pv.velocity;
  const speedKmS = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  return { latDeg: g.latRad * RAD, lonDeg: g.lonRad * RAD, heightKm: g.heightKm, speedKmS, time: date };
}

/** Ground track from 'start' for 'minutes' minutes, one point per 'stepS' seconds. */
export function groundTrack(sat, start, minutes = 90, stepS = 30) {
  const pts = [];
  for (let s = 0; s <= minutes * 60; s += stepS) {
    const p = subPoint(sat, new Date(start.getTime() + s * 1000));
    if (p) pts.push(p);
  }
  return pts;
}
