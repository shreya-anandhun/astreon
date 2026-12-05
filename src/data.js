// Orbit data: where it comes from, how we cache it, and how fresh it is.
//
// Source: CelesTrak GP (general perturbations) data in OMM JSON format.
// https://celestrak.org/NORAD/documentation/gp-data-formats.php
// CelesTrak updates most sets a few times a day and asks clients not to fetch
// more than once every 2 hours, so we never do.
//
// Order of preference when we need elements:
//   1. the cached copy in this browser if it is under 2 hours old;
//   2. a live fetch from CelesTrak (CORS is allowed);
//   3. the copy committed into this repo by the scheduled GitHub Action
//      (refreshed every 6 hours, served same-origin so it also works through
//      the service worker cache);
//   4. whatever is in the browser cache, however old, with a warning.
// Whichever we use, we keep its epoch and show the age everywhere predictions appear.

const CELESTRAK = 'https://celestrak.org/NORAD/elements/gp.php';
const CACHE_KEY = 'overhead.elements.v1';
const MAX_CACHE_AGE_MS = 2 * 3600 * 1000;
const GROUPS = ['stations', 'visual'];

export async function loadElements({ force = false } = {}) {
  const cached = readCache();
  if (!force && cached && Date.now() - cached.fetchedAt < MAX_CACHE_AGE_MS) {
    return { ...cached, source: cached.source + ' (cached)', fromCache: true };
  }
  const attempts = [];
  // 2. live
  try {
    const records = await fetchGroups(CELESTRAK, (g) => `${CELESTRAK}?GROUP=${g}&FORMAT=json`);
    const bundle = { records, fetchedAt: Date.now(), source: 'CelesTrak live' };
    writeCache(bundle);
    return bundle;
  } catch (e) {
    attempts.push('live: ' + e.message);
  }
  // 3. repo copy (relative URL so it works on GitHub Pages sub-paths and offline via the service worker)
  try {
    const records = await fetchGroups('repo', (g) => `data/${g}.json`);
    const meta = await fetch('data/meta.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const bundle = { records, fetchedAt: meta?.fetchedAt ? Date.parse(meta.fetchedAt) : Date.now(), source: 'repo copy (GitHub Action)' };
    if (!cached || bundle.fetchedAt >= cached.fetchedAt) writeCache(bundle);
    return cached && cached.fetchedAt > bundle.fetchedAt ? { ...cached, fromCache: true, stale: true } : bundle;
  } catch (e) {
    attempts.push('repo: ' + e.message);
  }
  // 4. stale cache
  if (cached) return { ...cached, fromCache: true, stale: true, attempts };
  throw new Error('No orbit data available. ' + attempts.join('; '));
}

async function fetchGroups(label, urlFor) {
  const all = [];
  for (const g of GROUPS) {
    const res = await fetch(urlFor(g), { cache: 'no-store' });
    if (!res.ok) throw new Error(`${label} ${g}: HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json) || !json.length || !json[0].EPOCH) throw new Error(`${label} ${g}: unexpected payload`);
    for (const r of json) if (!all.some((x) => x.NORAD_CAT_ID === r.NORAD_CAT_ID)) all.push(r);
  }
  return all;
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function writeCache(bundle) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(bundle)); } catch { /* storage full or disabled: fine */ }
}

/** Human description of element freshness, used in the UI. */
export function freshness(epochAgeDays) {
  if (epochAgeDays < 2) return { level: 'good', label: 'fresh', advice: 'Predictions should be good to a few seconds.' };
  if (epochAgeDays < 5) return { level: 'warn', label: 'ageing', advice: 'Times may drift by 10-30 seconds. Reconnect when you can.' };
  return { level: 'bad', label: 'stale', advice: 'Times may be off by a minute or more, and a reboost would change everything. Reconnect to refresh.' };
}

export function formatAge(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min ago`;
  return `${(h / 24).toFixed(1)} days ago`;
}
