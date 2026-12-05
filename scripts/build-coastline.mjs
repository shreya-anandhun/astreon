// Converts Natural Earth 110m land (via the world-atlas package) into a compact
// list of polygon rings, [[lon,lat],...], rounded to 0.01 degrees, for the canvas map.
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
const topo = JSON.parse(readFileSync('node_modules/world-atlas/land-110m.json', 'utf8'));
const land = feature(topo, topo.objects.land);
const rings = [];
for (const f of land.features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) for (const ring of poly) rings.push(ring.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
}
writeFileSync('data/coastline.json', JSON.stringify({ source: 'Natural Earth 1:110m land via world-atlas (public domain)', rings }));
console.log('rings', rings.length, 'bytes', JSON.stringify({ rings }).length);
