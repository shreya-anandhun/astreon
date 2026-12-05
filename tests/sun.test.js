import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../vendor/satellite.js';
import * as A from '../vendor/astronomy-engine.js';
import { sunDirectionEci, sunPositionEci, sunElevation } from '../src/astro/sun.js';
import { chennai, angleBetween, RAD } from './helpers.js';
import { julianDate } from '../src/astro/time.js';

test('sun direction agrees with satellite.js sunPos and astronomy-engine to 0.02 degrees', () => {
  for (const iso of ['2026-01-03T00:00:00Z', '2026-06-21T12:00:00Z', '2026-12-05T13:00:00Z', '2030-09-22T18:00:00Z']) {
    const d = new Date(iso);
    const mine = sunDirectionEci(d);
    const ref = S.sunPos(julianDate(d)).rsun; // AU, same frame
    assert.ok(angleBetween(mine, ref) < 0.02, `satellite.js: ${angleBetween(mine, ref)} deg at ${iso}`);
    const gv = A.RotateVector(A.Rotation_EQJ_EQD(d), A.GeoVector(A.Body.Sun, d, true)); // J2000 -> equator of date
    assert.ok(angleBetween(mine, gv) < 0.02, `astronomy-engine: ${angleBetween(mine, gv)} deg at ${iso}`);
    assert.ok(Math.abs(sunPositionEci(d).distanceKm / 149597870.7 - A.HelioDistance(A.Body.Earth, d)) < 0.001);
  }
});

test('sun elevation at Chennai matches astronomy-engine within 0.05 degrees through a day', () => {
  const o = new A.Observer(chennai.latDeg, chennai.lonDeg, 6);
  for (let h = 0; h < 24; h += 1.5) {
    const d = new Date(Date.UTC(2026, 11, 5, 0) + h * 3600 * 1000);
    const eq = A.Equator(A.Body.Sun, d, o, true, true);
    const ref = A.Horizon(d, o, eq.ra, eq.dec, null).altitude; // no refraction
    const mine = sunElevation(chennai, d) * RAD;
    assert.ok(Math.abs(mine - ref) < 0.05, `h=${h}: ${mine} vs ${ref}`);
  }
});

test('Chennai is dark around 14:00 UTC (19:30 local) in December and lit at 06:00 UTC', () => {
  assert.ok(sunElevation(chennai, new Date('2026-12-05T14:00:00Z')) * RAD < -6);
  assert.ok(sunElevation(chennai, new Date('2026-12-05T06:00:00Z')) * RAD > 30);
});
