import test from 'node:test';
import assert from 'node:assert/strict';
import { moonTonight, planetsTonight, phaseName, nightWindow, starsNow } from '../src/astro/tonight.js';
import { chennai } from './helpers.js';

test('phase names', () => {
  assert.equal(phaseName(0), 'New Moon');
  assert.equal(phaseName(90), 'First Quarter');
  assert.equal(phaseName(180), 'Full Moon');
  assert.equal(phaseName(300), 'Waning Crescent');
});

test('moon report has rise/set and a fraction between 0 and 1', () => {
  const m = moonTonight(chennai, new Date('2026-12-05T12:00:00Z'));
  assert.ok(m.illuminatedFraction >= 0 && m.illuminatedFraction <= 1);
  assert.ok(m.rise instanceof Date && m.set instanceof Date);
  assert.ok(typeof m.phaseName === 'string');
});

test('night window for Chennai in December: sunset near 12:15 UTC, sunrise near 00:50 UTC', () => {
  const n = nightWindow(chennai, new Date('2026-12-05T10:00:00Z'));
  assert.ok(Math.abs(n.sunset.getTime() - Date.parse('2026-12-05T12:15:00Z')) < 20 * 60000, n.sunset.toISOString());
  assert.ok(Math.abs(n.sunrise.getTime() - Date.parse('2026-12-06T00:50:00Z')) < 20 * 60000, n.sunrise.toISOString());
  assert.ok(n.dusk > n.sunset && n.dawn < n.sunrise);
});

test('five planets reported, each with a visibility verdict', () => {
  const r = planetsTonight(chennai, new Date('2026-12-05T10:00:00Z'));
  assert.equal(r.planets.length, 5);
  for (const p of r.planets) {
    assert.equal(typeof p.visible, 'boolean');
    if (p.visible) assert.ok(p.best.altDeg > 5); else assert.ok(p.note);
  }
});

test('some bright stars are up at Chennai at night', () => {
  const s = starsNow(chennai, new Date('2026-12-05T16:00:00Z'));
  assert.ok(s.length >= 5);
});
