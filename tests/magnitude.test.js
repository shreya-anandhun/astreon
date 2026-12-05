import test from 'node:test';
import assert from 'node:assert/strict';
import { apparentMagnitude, phaseAngle, describeMagnitude } from '../src/astro/magnitude.js';

test('at 1000 km and 90 degree phase the apparent magnitude equals the standard magnitude', () => {
  assert.ok(Math.abs(apparentMagnitude(-1.3, 1000, Math.PI / 2) - -1.3) < 1e-9);
});

test('closer and more fully lit means brighter (smaller number)', () => {
  const far = apparentMagnitude(0, 2000, Math.PI / 2);
  const near = apparentMagnitude(0, 500, Math.PI / 2);
  assert.ok(near < far);
  assert.ok(Math.abs(far - near - 5 * Math.log10(4)) < 1e-9); // inverse-square: factor 4 in range = 3.01 mag
  assert.ok(apparentMagnitude(0, 1000, 0.2) < apparentMagnitude(0, 1000, 2.0));
});

test('unknown standard magnitude gives null and "unknown"', () => {
  assert.equal(apparentMagnitude(null, 500, 1), null);
  assert.equal(describeMagnitude(null), 'unknown');
  assert.equal(apparentMagnitude(0, 1000, Math.PI), null); // dark side
});

test('phase angle: observer between Sun and satellite gives 0, satellite between gives 180', () => {
  const sun = { x: 1, y: 0, z: 0 };
  assert.ok(Math.abs(phaseAngle({ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, sun)) < 1e-9);
  assert.ok(Math.abs(phaseAngle({ x: 0, y: 0, z: 0 }, { x: -100, y: 0, z: 0 }, sun) - Math.PI) < 1e-9);
});
