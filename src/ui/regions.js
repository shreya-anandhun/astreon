// Very rough "what is it over?" lookup for the live ticker: continent and
// ocean bounding boxes checked in order, with a land test against the bundled
// coastline to tell sea from shore. Teaching aid, not geography homework.
const BOXES = [
  ['India', 6, 36, 68, 98], ['China', 20, 50, 98, 125], ['South-East Asia', -10, 20, 95, 130], ['Japan', 30, 46, 128, 146],
  ['the Middle East', 12, 42, 34, 63], ['Europe', 36, 71, -10, 40], ['Russia', 50, 78, 40, 180], ['Central Asia', 36, 55, 50, 90],
  ['Africa', -35, 37, -18, 52], ['Australia', -44, -10, 112, 155], ['New Zealand', -48, -34, 165, 179],
  ['North America', 25, 72, -168, -52], ['Central America', 7, 25, -118, -60], ['South America', -56, 13, -82, -34],
  ['Antarctica', -90, -60, -180, 180], ['Greenland', 60, 84, -73, -12], ['the Arctic', 72, 90, -180, 180],
];
const OCEANS = [
  ['the Bay of Bengal', 5, 22, 80, 95], ['the Arabian Sea', 5, 25, 50, 78], ['the Indian Ocean', -60, 25, 20, 120],
  ['the Mediterranean', 30, 46, -6, 36], ['the North Atlantic', 0, 70, -80, 0], ['the South Atlantic', -60, 0, -70, 20],
  ['the Caribbean', 8, 25, -90, -58], ['the South Pacific', -60, 0, 120, 180], ['the South Pacific', -60, 0, -180, -70],
  ['the North Pacific', 0, 65, 120, 180], ['the North Pacific', 0, 65, -180, -100], ['the Southern Ocean', -90, -60, -180, 180],
];
let rings = [];
export function setLandRings(r) { rings = r; }
function onLand(lat, lon) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
export function regionName(lat, lon) {
  const hit = (list) => list.find(([, s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
  if (onLand(lat, lon)) { const b = hit(BOXES); return b ? b[0] : 'land'; }
  const o = hit(OCEANS); return o ? o[0] : 'the ocean';
}
