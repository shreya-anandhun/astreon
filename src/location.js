// Where is the observer? Three answers, in order of preference:
//   1. the device's own position (asked once, result remembered);
//   2. a city chosen from the bundled list;
//   3. typed latitude/longitude.
// If permission is denied or unavailable we fall back to Chennai, say so
// plainly, and keep working. Height above sea level barely matters for a
// satellite 400 km away, so we use 0 unless the device tells us.

const KEY = 'overhead.location.v1';

export const DEFAULT_LOCATION = { name: 'Chennai (default)', lat: 13.0827, lon: 80.2707, height: 6, source: 'default' };

export const CITIES = [
  ['Chennai', 13.0827, 80.2707], ['Bengaluru', 12.9716, 77.5946], ['Mumbai', 19.0760, 72.8777], ['Delhi', 28.6139, 77.2090],
  ['Kolkata', 22.5726, 88.3639], ['Hyderabad', 17.3850, 78.4867], ['Pune', 18.5204, 73.8567], ['Kochi', 9.9312, 76.2673],
  ['Coimbatore', 11.0168, 76.9558], ['Madurai', 9.9252, 78.1198], ['Tiruchirappalli', 10.7905, 78.7047], ['Puducherry', 11.9416, 79.8083],
  ['Vellore', 12.9165, 79.1325], ['Tirupati', 13.6288, 79.4192], ['Visakhapatnam', 17.6868, 83.2185], ['Kodaikanal', 10.2381, 77.4892],
  ['Ooty', 11.4102, 76.6950], ['Colombo', 6.9271, 79.8612], ['Singapore', 1.3521, 103.8198], ['Dubai', 25.2048, 55.2708],
  ['London', 51.5074, -0.1278], ['New York', 40.7128, -74.0060], ['Sydney', -33.8688, 151.2093], ['Tokyo', 35.6762, 139.6503],
];

export function savedLocation() {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function saveLocation(loc) {
  try { localStorage.setItem(KEY, JSON.stringify(loc)); } catch { /* ignore */ }
}

/** Ask the device. Resolves to a location or rejects with a reason string. */
export function requestDeviceLocation() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject('This browser has no location service.');
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        name: 'Your location', lat: round(pos.coords.latitude), lon: round(pos.coords.longitude),
        height: pos.coords.altitude ? Math.round(pos.coords.altitude) : 0, source: 'device',
        accuracyM: pos.coords.accuracy,
      }),
      (err) => reject(err.code === 1 ? 'Location permission was denied.' : err.code === 2 ? 'Location is unavailable right now.' : 'Location request timed out.'),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
    );
  });
}

function round(x) { return Math.round(x * 10000) / 10000; }

export function formatLatLon(lat, lon) {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
}
