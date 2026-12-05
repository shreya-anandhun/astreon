import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../vendor/satellite.js';
import { geodeticToEcef, ecefToGeodetic, temeToEcef, ecefToTeme, ecefToLookAngles, lookAnglesTeme, makeObserver, compassPoint, DEG } from '../src/astro/frames.js';
import { iss, chennai, epochDate, RAD } from './helpers.js';

test('geodeticToEcef matches satellite.js geodeticToEcf to 1 mm', () => {
  for (const [lat, lon, h] of [[13.0827, 80.2707, 0.006], [-33.9, 151.2, 0.05], [78.2, 15.6, 0], [0, 0, 0], [0, -180, 1]]) {
    const mine = geodeticToEcef(lat * DEG, lon * DEG, h);
    const ref = S.geodeticToEcf({ latitude: lat * DEG, longitude: lon * DEG, height: h });
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(mine[k] - ref[k]) < 1e-6, `${k} ${mine[k]} vs ${ref[k]}`);
  }
});

test('ecefToGeodetic inverts geodeticToEcef', () => {
  for (const [lat, lon, h] of [[13.0827, 80.2707, 420], [-45, -70, 550], [89, 10, 400], [0, 179.9, 36000]]) {
    const g = ecefToGeodetic(geodeticToEcef(lat * DEG, lon * DEG, h));
    assert.ok(Math.abs(g.latRad * RAD - lat) < 1e-7);
    assert.ok(Math.abs(g.lonRad * RAD - lon) < 1e-7);
    assert.ok(Math.abs(g.heightKm - h) < 1e-5);
  }
});

test('temeToEcef matches satellite.js eciToEcf and ecefToTeme inverts it', () => {
  for (let m = 0; m < 95; m += 7) {
    const d = new Date(epochDate.getTime() + m * 60000);
    const r = iss.at(d).position;
    const mine = temeToEcef(r, d);
    const ref = S.eciToEcf(r, S.gstime(d));
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(mine[k] - ref[k]) < 1e-6);
    const back = ecefToTeme(mine, d);
    for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(back[k] - r[k]) < 1e-6);
  }
});

test('hand-written look angles match satellite.js ecfToLookAngles over a whole orbit', () => {
  const obsGd = { latitude: chennai.latRad, longitude: chennai.lonRad, height: 0.006 };
  for (let s = 0; s < 93 * 60; s += 20) {
    const d = new Date(epochDate.getTime() + s * 1000);
    const r = iss.at(d).position;
    const mine = lookAnglesTeme(chennai, r, d);
    const ref = S.ecfToLookAngles(obsGd, S.eciToEcf(r, S.gstime(d)));
    assert.ok(Math.abs(mine.elevation - ref.elevation) < 1e-9, 'elevation');
    const dAz = Math.abs(mine.azimuth - ref.azimuth);
    assert.ok(Math.min(dAz, 2 * Math.PI - dAz) < 1e-9, 'azimuth');
    assert.ok(Math.abs(mine.range - ref.rangeSat) < 1e-6, 'range');
  }
});

test('a point directly above the observer is at the zenith; one due east on the horizon has azimuth 90', () => {
  const obs = makeObserver(13, 80, 0);
  const up = geodeticToEcef(13 * DEG, 80 * DEG, 400);
  const look = ecefToLookAngles(obs.ecef, obs.latRad, obs.lonRad, up);
  assert.ok(Math.abs(look.elevation * RAD - 90) < 1e-4); // asin near 1 loses precision
  assert.ok(Math.abs(look.range - 400) < 1e-6);
  // a point 1 degree of longitude east at the same geodetic height is slightly below the horizon, azimuth ~90
  const east = geodeticToEcef(13 * DEG, 81 * DEG, 0);
  const le = ecefToLookAngles(obs.ecef, obs.latRad, obs.lonRad, east);
  assert.ok(Math.abs(le.azimuth * RAD - 90) < 0.3, `az ${le.azimuth * RAD}`);
  assert.ok(le.elevation < 0);
});

test('compassPoint', () => {
  assert.equal(compassPoint(0), 'N');
  assert.equal(compassPoint(359), 'N');
  assert.equal(compassPoint(45), 'NE');
  assert.equal(compassPoint(123), 'ESE');
  assert.equal(compassPoint(270), 'W');
  assert.equal(compassPoint(315), 'NW');
});
