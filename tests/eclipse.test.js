import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../vendor/satellite.js';
import { isSunlit } from '../src/astro/eclipse.js';
import { sunDirectionEci } from '../src/astro/sun.js';
import { iss, epochDate } from './helpers.js';
import { julianDate } from '../src/astro/time.js';

test('a satellite on the day side is lit; one behind Earth on the axis is dark; one beside the axis is lit', () => {
  const sun = { x: 1, y: 0, z: 0 };
  assert.equal(isSunlit({ x: 6800, y: 0, z: 0 }, sun), true);
  assert.equal(isSunlit({ x: -6800, y: 0, z: 0 }, sun), false);
  assert.equal(isSunlit({ x: -6800, y: 6400, z: 0 }, sun), true);
  assert.equal(isSunlit({ x: -6800, y: 6300, z: 0 }, sun), false);
  assert.equal(isSunlit({ x: 0, y: 0, z: 6800 }, sun), true); // exactly on the terminator plane counts as lit
});

test('cylindrical shadow agrees with satellite.js penumbra model except within seconds of the edge', () => {
  let agree = 0, total = 0, disagree = [];
  for (let s = 0; s < 86400; s += 10) {
    const d = new Date(epochDate.getTime() + s * 1000);
    const r = iss.at(d).position;
    const mine = isSunlit(r, sunDirectionEci(d));
    const frac = S.shadowFraction(S.sunPos(julianDate(d)).rsun, r); // fraction of the Sun's disc hidden: 0 = fully lit
    const ref = frac < 0.5;
    total++;
    if (mine === ref) agree++; else disagree.push(s);
  }
  // 16 orbits, 2 transitions each; allow 1 sample (10 s) of slop per transition
  assert.ok(total - agree <= 40, `disagreed on ${total - agree} of ${total} samples`);
  // The ISS spends up to about a third of each orbit in shadow. (It can also
  // spend days in continuous sunlight when its orbit plane faces the Sun,
  // the "high beta angle" weeks, so zero is allowed.)
  let dark = 0, n = 0;
  for (let s = 0; s < 7 * 86400; s += 60) {
    const d = new Date(epochDate.getTime() + s * 1000);
    n++;
    if (!isSunlit(iss.at(d).position, sunDirectionEci(d))) dark++;
  }
  assert.ok(dark / n < 0.45, `dark fraction ${dark / n}`);
});
