// The service worker pre-caches a fixed list of files. If one is missing the
// whole install fails and the app silently stops working offline, so check
// every listed file exists and that every module the page imports is listed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const listed = [...sw.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((s) => s.includes('.') || s === './');

test('every file in the service worker shell list exists', () => {
  for (const f of listed) if (f !== './') assert.ok(existsSync(join(root, f)), `missing ${f}`);
});

test('every source module under src/ is in the shell list', () => {
  const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  for (const f of walk('src')) assert.ok(listed.includes(f), `${f} not pre-cached`);
});

test('index.html only references local assets (no CDN, so it works offline)', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1];
    if (u.startsWith('#') || u.startsWith('https://github.com/')) continue;
    assert.ok(!/^https?:/.test(u), `external reference: ${u}`);
    assert.ok(existsSync(join(root, u)), `missing ${u}`);
  }
});
