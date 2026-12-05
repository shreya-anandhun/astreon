import test from 'node:test';
import assert from 'node:assert/strict';
import { findPasses, sampleAt } from '../src/astro/passes.js';
import { iss, chennai, epochDate, RAD } from './helpers.js';
import { lookAnglesTeme } from '../src/astro/frames.js';

const passes = findPasses(iss, chennai, epochDate, 7, { standardMag: -1.3 });

test('finds a sensible number of ISS passes above 10 degrees in 7 days', () => {
  // The ISS crosses Chennai's sky (above 10 deg) roughly 2-6 times a day.
  assert.ok(passes.length >= 10 && passes.length <= 45, `found ${passes.length}`);
});

test('every pass is internally consistent', () => {
  let prevSet = null;
  for (const p of passes) {
    assert.ok(p.rise < p.set, 'rise before set');
    if (prevSet) assert.ok(p.rise > prevSet, 'passes in order and not overlapping');
    prevSet = p.set;
    assert.ok(p.durationS > 60 && p.durationS < 15 * 60, `duration ${p.durationS}`);
    assert.ok(p.maxElDeg >= 10 && p.maxElDeg <= 90);
    // the horizon crossings really are at the horizon (within 0.05 deg)
    const elRise = lookAnglesTeme(chennai, iss.at(p.rise).position, p.rise).elevation * RAD;
    const elSet = lookAnglesTeme(chennai, iss.at(p.set).position, p.set).elevation * RAD;
    assert.ok(Math.abs(elRise) < 0.05, `rise elevation ${elRise}`);
    assert.ok(Math.abs(elSet) < 0.05, `set elevation ${elSet}`);
    // the peak really is the maximum: neighbours are lower
    const before = sampleAt(iss, chennai, new Date(p.peak.time.getTime() - 5000)).elDeg;
    const after = sampleAt(iss, chennai, new Date(p.peak.time.getTime() + 5000)).elDeg;
    assert.ok(before <= p.maxElDeg + 1e-6 && after <= p.maxElDeg + 1e-6);
    if (p.visible) {
      assert.ok(p.visible.start.time >= p.rise && p.visible.end.time <= p.set);
      assert.ok(p.visible.peak.elDeg >= 10);
      for (const pt of [p.visible.start, p.visible.peak, p.visible.end]) {
        assert.ok(pt.sunlit && pt.dark, 'visible points are sunlit with a dark observer');
      }
      assert.ok(p.visible.magnitude < 1, `ISS visible pass should be bright, got ${p.visible.magnitude}`);
      assert.equal(p.reason, null);
    } else {
      assert.ok(typeof p.reason === 'string');
    }
  }
});

test('visible passes only happen within a few hours of sunset or sunrise (local evening or morning)', () => {
  const visible = passes.filter((p) => p.visible);
  assert.ok(visible.length >= 1, 'expected at least one visible pass in a week');
  for (const p of visible) {
    // In a high-beta week the ISS never enters shadow and can be seen at any hour; skip the timing check then.
    if (p.track.every((pt) => pt.lit) && passes.every((q) => q.track.every((pt) => pt.lit))) continue;
    const localHour = (p.visible.peak.time.getUTCHours() + 5.5) % 24; // Chennai is UTC+5:30
    const evening = localHour >= 17.5 && localHour <= 22.5;
    const morning = localHour >= 3.5 && localHour <= 7;
    assert.ok(evening || morning, `visible pass at local hour ${localHour}`);
  }
});

test('a pass that starts before the search window is still reported', () => {
  const p0 = passes[0];
  const midPass = new Date((p0.rise.getTime() + p0.set.getTime()) / 2);
  const again = findPasses(iss, chennai, midPass, 0.5);
  assert.ok(again.length >= 1);
  assert.ok(Math.abs(again[0].set - p0.set) < 1000);
});
