import { readFileSync } from 'node:fs';
import { makeSatellite } from '../src/astro/propagate.js';
import { makeObserver } from '../src/astro/frames.js';

export const stations = JSON.parse(readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));
export const issOmm = stations.find((s) => s.NORAD_CAT_ID === 25544);
export const iss = makeSatellite(issOmm);
export const chennai = makeObserver(13.0827, 80.2707, 6);
export const epochDate = new Date(iss.epoch);
export const RAD = 180 / Math.PI;

export function angleBetween(a, b) {
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  const na = Math.hypot(a.x, a.y, a.z), nb = Math.hypot(b.x, b.y, b.z);
  return Math.acos(Math.max(-1, Math.min(1, dot / (na * nb)))) * RAD;
}
