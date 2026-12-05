// Refreshes data/stations.json and data/visual.json from CelesTrak, plus
// data/meta.json with the fetch time. Run by the scheduled GitHub Action every
// 6 hours (CelesTrak asks for no more than one fetch per 2 hours per query).
import { writeFileSync } from 'node:fs';

const groups = ['stations', 'visual'];
for (const g of groups) {
  const url = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=json`;
  const res = await fetch(url, { headers: { 'User-Agent': 'overhead-tonight (GitHub Action)' } });
  if (!res.ok) throw new Error(`${g}: HTTP ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json) || json.length < 5 || !json[0].EPOCH) throw new Error(`${g}: unexpected payload`);
  writeFileSync(`data/${g}.json`, JSON.stringify(json));
  console.log(`${g}: ${json.length} records, first epoch ${json[0].EPOCH}`);
}
writeFileSync('data/meta.json', JSON.stringify({ fetchedAt: new Date().toISOString(), source: 'CelesTrak GP JSON', groups }, null, 2));
