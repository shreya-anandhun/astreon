import test from 'node:test';
import assert from 'node:assert/strict';
import { gmst, julianDate, elementAgeDays } from '../src/astro/time.js';
import { gstime, jday } from '../vendor/satellite.js';

test('julianDate matches satellite.js jday and the J2000 anchor', () => {
  const d = new Date(Date.UTC(2000, 0, 1, 12));
  assert.ok(Math.abs(julianDate(d) - 2451545.0) < 1e-9);
  const d2 = new Date(Date.UTC(2026, 11, 5, 18, 30, 15, 250));
  assert.ok(Math.abs(julianDate(d2) - jday(d2)) < 1e-9);
});

test('gmst agrees with satellite.js gstime to under 1e-9 rad across decades', () => {
  for (const y of [1999, 2010, 2026, 2040]) {
    for (const h of [0, 6.5, 13.25, 23.9]) {
      const d = new Date(Date.UTC(y, 3, 17, 0, 0, 0) + h * 3600 * 1000);
      const diff = Math.abs(gmst(d) - gstime(d));
      assert.ok(Math.min(diff, 2 * Math.PI - diff) < 1e-9, `gmst mismatch at ${d.toISOString()}: ${diff}`);
    }
  }
});

test('elementAgeDays treats an OMM epoch without Z as UTC', () => {
  const now = new Date('2026-12-05T12:00:00Z');
  assert.ok(Math.abs(elementAgeDays('2026-12-04T12:00:00', now) - 1) < 1e-9);
});
