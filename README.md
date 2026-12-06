# Astreon ✦

**Look up. Know what you’re seeing.** What can I see overhead tonight, where do I look, and when?

Astreon is a static, offline-capable web app for the Chennai Amateur Astronomers’ Circle. It shows where the ISS (or Tiangong, Hubble, or any of CelesTrak’s 100 brightest satellites) is right now, predicts the passes you can actually *see* over the next 7 days, draws them on a hold-over-your-head sky chart with the Moon and planets, counts down to the next good pass, and explains every term in plain English. No backend, no API keys, no weather, no account. GitHub Pages only.

- Live: <https://shreya-anandhun.github.io/astreon/>
- Run locally: `npm run serve` then open <http://localhost:8080> (any static server works; the page is plain HTML + ES modules)
- Tests: `npm test` (Node 20+, no other dependencies needed for the tests)

---

## 1. Where the orbit data comes from, and why freshness matters

**Source.** [CelesTrak](https://celestrak.org) publishes *general perturbations* (GP) element sets derived from US Space Force tracking, free and without a key. We use the **OMM JSON** format (`gp.php?GROUP=stations&FORMAT=json`), not the legacy two-line element text, because TLEs cannot express catalogue numbers above 99 999 and CelesTrak recommends OMM for new software. Two groups are fetched: `stations` (ISS, Tiangong and their visitors) and `visual` (the 100 brightest objects, which includes Hubble).

**Rate.** CelesTrak refreshes most sets a few times a day and asks for no more than one download per 2 hours per query. The browser therefore caches the elements in `localStorage` with a timestamp and never fetches again inside 2 hours. A scheduled GitHub Action (`.github/workflows/refresh-elements.yml`, every 6 hours) also commits a copy into `data/`, so the app has a same-origin fallback if the live fetch fails and the service worker can cache it. Order of preference: browser cache under 2 h → live CelesTrak → repo copy → stale browser cache with a warning.

**Why predictions drift.** An element set is a snapshot (its *epoch*). SGP4 then extrapolates. Two things it cannot know: how much the upper atmosphere will swell with solar activity (which changes drag, so the along-track position, so pass *times*), and when the crew will fire the engines (an ISS reboost of a few m/s shifts the next day’s pass by minutes and makes older sets useless). Rule of thumb, which is what the freshness badge encodes: under 2 days old the times are good to a few seconds; 2–5 days, expect 10–30 s; beyond 5 days, a minute or more and possibly a missed reboost. The epoch age is shown in the top bar and the status bar wherever predictions appear, and stale predictions are never hidden, only labelled.

## 2. The maths, in order

All of this is in `src/astro/`, in small commented functions with unit tests in `tests/`. Kilometres and radians inside; degrees only at the edges.

1. **Elements → position (SGP4), `propagate.js`.** The one step taken from a library: [satellite.js](https://github.com/shashwatak/satellite-js) 7.2 (`json2satrec` + `propagate`). SGP4 is the standard analytic model that turns a GP element set into a position at any time. It models Earth’s oblateness (J2–J4 zonal harmonics), a simple exponential atmosphere through the B\* drag term, and for 12-hour-plus orbits the pull of the Sun and Moon. It outputs position in the **TEME** frame (True Equator, Mean Equinox: an inertial frame tied to the stars, with z along Earth’s spin axis). Only the pure-JS part of the library is bundled (`vendor/satellite.js`, built by `npm run build:vendor`); its WebAssembly path is not used.
   The hero globe uses one more library, [three.js](https://threejs.org) r187 (`vendor/three.js`, same build script), purely for drawing: it renders a textured sphere, the day/night terminator (from the same Sun vector as step 6), the live station position and its 93-minute track, all computed by the modules below and handed to it as ECEF coordinates. Nothing scientific comes from three.js. The Earth textures (`vendor/textures/`) are the NASA Blue Marble / Earth-at-night / cloud images shipped with the three.js examples (public domain NASA imagery); the city lights are a texture, not live data. If WebGL is unavailable the hero falls back to a 2D canvas scene and the rest of the app is unaffected.
2. **Time, `time.js`.** Julian Date from a JS `Date`, and **Greenwich Mean Sidereal Time** (IAU 1982 polynomial): the angle the Earth has turned relative to the stars. UTC is used as UT1 (error under 0.9 s of rotation, i.e. under 0.004°).
3. **TEME → Earth-fixed (ECEF), `frames.js`.** Rotate about z by GMST. Polar motion (metres) is ignored.
4. **Observer → ECEF, `frames.js`.** Latitude, longitude and height on the WGS84 ellipsoid, using the prime-vertical radius of curvature N. (Height barely matters: 100 m changes a 400 km range by nothing visible.)
5. **Look angles, `frames.js`.** Subtract observer from satellite, project the difference onto the local **East, North, Up** unit vectors, then `azimuth = atan2(E, N)` and `elevation = asin(U / range)`. That is the whole of “look 32° up toward the north-west”. The test suite checks this against satellite.js’s own `ecfToLookAngles` to 1e-9 rad over a full orbit.
6. **Sun position, `sun.js`.** The Astronomical Almanac low-precision formula (mean longitude, mean anomaly, equation of centre, obliquity), accurate to about 0.01°, in the mean equator of date, which we treat as TEME (difference under 0.01°). Tests compare it to astronomy-engine and satellite.js. The same vector, rotated to ECEF and run through step 5, gives the Sun’s elevation at the observer.
7. **Is the satellite sunlit? `eclipse.js`.** Cylindrical shadow: the satellite is dark if it is on the night side of the plane through Earth’s centre perpendicular to the Sun direction *and* within one Earth radius of the Earth–Sun axis. The real shadow is a cone with a penumbra about 0.27° wide; at ISS altitude that moves the edge by roughly 25 km, so the station fades over 5–10 s rather than switching off. Tests compare the cylinder to satellite.js’s penumbral `shadowFraction` and agree except within one sample of each transition. The Heavens-Above comparison below shows the shadow-entry times land within 1–2 s anyway.
8. **A visible pass, `passes.js`.** March through time (30 s stride, lengthened when far below the horizon), find horizon crossings, bisect them to 0.25 s, then sample the pass every 2 s. A moment is **visible** when all three hold: elevation ≥ 10°, satellite sunlit, Sun more than 6° below the observer’s horizon (end of civil twilight). A pass is reported with rise/peak/set over the geometric horizon, plus the visible segment’s start, peak and end (time, azimuth as degrees and compass point, elevation, range, magnitude) and *why* it starts and ends (horizon, shadow, or daylight). Passes that are never visible keep a one-line reason (“daytime”, “in shadow the whole time”) because that is the teaching moment.
9. **Brightness, `magnitude.js`.** Diffuse-sphere model: `m = m_std + 5 log10(range/1000 km) − 2.5 log10(sin β + (π − β) cos β)`, where `m_std` is the standard magnitude at 1000 km and 90° phase, and β is the phase angle at the satellite between the Sun and you. Standard magnitudes live in `data/satellites.json`; satellites without one show “unknown”.
10. **Ground track and footprint, `groundtrack.js`, `ui/map.js`.** ECEF → geodetic (iterative) for the sub-satellite point; footprint radius `acos(R / (R + h))` on the sphere; day/night shading from the Sun’s sub-point; the track is split at the 180° meridian.
11. **Moon and planets, `tonight.js`.** From [astronomy-engine](https://github.com/cosinekitty/astronomy) (phase, illumination, rise/set, alt/az, twilight searches). Not hand-written because planetary positions need a full ephemeris (VSOP87-class series, hundreds of terms for the Moon) to be right to a fraction of a degree, and that is a solved problem; the interesting maths in this project is the satellite work. Accuracy about 1 arcminute.
12. **Sky chart, `ui/skychart.js`.** Polar projection, radius ∝ (90 − elevation), north up, **east on the left** (it is a map of the sky held overhead, so it is mirrored relative to a ground map). Solid gold = visible, grey = sunlit but your sky still bright, dashed = in shadow. Minute ticks carry local times.

## 3. What is approximate, and by how much

| Quantity | Approximation | Expected error |
|---|---|---|
| Pass times (rise, peak, set, visible start/end) | SGP4 + UTC≈UT1, no polar motion, 2 s sampling refined by bisection | **≈2 s** with elements under a day old (measured, see §4); drifts with element age: tens of seconds after a few days, a minute or more after a week; invalid after a reboost |
| Shadow entry/exit | Cylindrical shadow, no penumbra | a few seconds (measured 1–2 s against Heavens-Above) |
| Peak elevation / directions | Geometric, no atmospheric refraction | < 1° (refraction adds up to 0.5° right at the horizon, which is below our 10° cut-off anyway) |
| Brightness | Diffuse sphere, fixed standard magnitude | **±1 magnitude**; the ISS flares and varies with attitude |
| Sun elevation / twilight times | Almanac low-precision Sun | 0.05° (seconds of time) |
| Moon & planets | astronomy-engine | ~1′, far below what the eye can judge |
| “Over the Indian Ocean” labels | Hand-drawn bounding boxes | coarse, for the ticker only |
| Alerts | `setTimeout` + Notification API | only fire while the page is open (no server); iPhone needs Add to Home Screen |

Nothing uses weather data. Whether clouds are in the way is up to you.

## 4. Verification against a trusted source

Method: run `node` with the same element set the app has and compare with [Heavens-Above](https://www.heavens-above.com) for Chennai (13.0827°N, 80.2707°E, 6 m), which uses its own fresh elements and an independent implementation. Snapshot taken 2026-12-05 with our ISS elements 13 h old and Heavens-Above’s from the same day.

**ISS, 5 visible passes, 5–12 Dec 2026 (IST):**

| Date | H-A start → peak → end | Ours | Δt | H-A peak | Ours | H-A mag | Ours |
|---|---|---|---|---|---|---|---|
| 5 Dec | 18:41:19 / 18:43:40 / 18:46:00 | 18:41:20 / 18:43:40 / 18:46:00 | ≤1 s | 18° SW | 18° SW | −0.6 | −0.0 |
| 9 Dec | 05:34:31 / 05:37:40 / 05:40:49 | 05:34:31 / 05:37:39 / 05:40:47 | ≤2 s | 39° SE | 39° SE | −2.2 | −1.6 |
| 10 Dec | 04:47:15 / 04:49:34 / 04:51:53 | 04:47:15 / 04:49:33 / 04:51:51 | ≤2 s | 17° SE | 17° SE | −0.7 | −0.1 |
| 11 Dec | 05:34:50 / 05:37:56 / 05:41:01 | 05:34:51 / 05:37:57 / 05:41:01 | ≤1 s | 35° NW | 35° NW | −3.2 | −3.7 |
| 12 Dec | 04:50:52 (already 39° NE) / 04:53:05 | 04:50:53 / 04:53:05 | ≤1 s | 39° NE | 39° NE | −2.8 | −2.8 |

The set of visible passes was identical (same 5 of 18 passes above 10°). Rise/set compass points matched on every pass. Magnitudes above are after calibrating the ISS standard magnitude to −1.8 from this comparison (the first run used −1.3 and was 1.1 mag too faint on four of five passes); the residual spread of ±0.6 is the diffuse-sphere model, as expected.

**Tiangong (CSS Tianhe), 10 visible passes, and Hubble, 13 visible passes, 5–13 Dec 2026:** every start, peak and end time within 2 s of Heavens-Above, including the passes that end by entering Earth’s shadow mid-sky (for example Tiangong 6 Dec 14:04:47 UTC at 17° SW, ours 14:04:46; Hubble 5 Dec 13:52:28 UTC at 34° S, ours 13:52:27). Tiangong’s standard magnitude was calibrated to −0.4 from this run; Hubble (2.2) was within ±1 without adjustment.

To repeat the check yourself:

```bash
npm run fetch:elements          # refresh data/*.json from CelesTrak
node --input-type=module -e "
import { findPasses } from './src/astro/passes.js';
import { iss, chennai } from './tests/helpers.js';
for (const p of findPasses(iss, chennai, new Date(), 7, { standardMag: -1.8 }).filter(p => p.visible))
  console.log(p.visible.start.time.toISOString(), p.visible.start.compass, Math.round(p.visible.peak.elDeg), p.visible.peak.compass, p.visible.end.time.toISOString(), p.visible.magnitude.toFixed(1));"
```

then open `https://www.heavens-above.com/PassSummary.aspx?satid=25544&lat=13.0827&lng=80.2707&alt=6&tz=UCT` (note: `tz=IST` on Heavens-Above means Israel, not India; use `UCT` and add 5:30).

**Unit tests (`npm test`, 30 tests)** cover: GMST vs satellite.js across decades; WGS84 conversions and their inverse; look angles vs the library over an orbit; zenith and due-east sanity cases; Sun direction vs astronomy-engine and satellite.js; Sun elevation vs astronomy-engine through a day; cylindrical shadow vs the library’s penumbra model over 24 h; pass internal consistency (rise before set, crossings really at 0°, peak really the maximum, visible points really sunlit-and-dark, passes near dusk/dawn unless the satellite is in continuous sunlight); magnitude identities; Moon/planet/twilight sanity for Chennai; and that every file the service worker pre-caches exists and nothing on the page is loaded from a CDN.

**Decoration vs. data.** The sparkles, cursor halo, wordmark animation, marquee facts, card tilt and the drifting constellation behind the Learn section are decoration. They are all switched off in red-light mode (and under `prefers-reduced-motion`) so nothing bright or moving competes with dark-adapted eyes; the hero globe stays but is tinted red. Nothing on the page that shows a number, a time or a direction is animated in a way that changes the value.

**Not yet verified on real devices** (and how to): notifications on Android Chrome and iOS Safari (expected: Android fires while the tab is open; iOS only from a Home-Screen install); dark-adaptation readability in a field (ask three members to read the pass list at minimum brightness in red mode).

## 5. Failure cases

- **Location denied or unavailable:** Chennai (13.08°N, 80.27°E) is used, a notice says so, and the location chip offers the device location again, a 24-city list, or typed coordinates. The choice is remembered.
- **No network on first visit:** a notice explains that a few kilobytes of orbit data are needed once; the page, map and explanations still render.
- **Live fetch fails:** the repo copy from the GitHub Action is used (same origin, cached by the service worker); if that also fails, the last browser cache is used and labelled stale.
- **No signal later:** the service worker (`sw.js`) pre-caches the app shell, fonts, coastlines and the last `data/*.json`; passes are recomputed on the device, so the 7-day list keeps working. The status bar shows an “Offline · using saved data” chip and the element age.
- **Stale elements:** badge turns amber at 2 days and red at 5, with advice; predictions are never hidden.
- **Satellite not in the data:** the picker says so instead of failing.

## 6. Design notes

Dark by default, pure black backgrounds, 18 px minimum text with a larger option, 44 px tap targets, and a **red-light night mode** toggle that turns every colour (text, canvases, accents) into reds on black to protect dark adaptation. The landing section (starfield, orbit ring, scroll-driven 3D card wall, pinned “how it works”) is decoration built with GSAP ScrollTrigger and Lenis; it is skipped entirely under `prefers-reduced-motion`, and the app works without it. Everything, including fonts (Geist), is served from this repo so the page works offline.

## 7. Deploying

GitHub Pages, branch `main`, folder `/` (root). The workflows need *Settings → Actions → General → Workflow permissions → Read and write* so the data-refresh Action can commit. `.nojekyll` is present so `vendor/` and `data/` are served as-is.

## 8. Layout

```
index.html            page (landing + app)      styles.css      themes, layout
src/app.js            wiring and rendering       sw.js           offline cache
src/astro/            the maths (see §2)         src/ui/         map, sky chart, landing, glossary, regions
src/data.js           CelesTrak fetch + cache    src/location.js src/alerts.js
data/                 elements (auto-refreshed), coastline, satellite catalogue
vendor/               satellite.js (pure-JS bundle), astronomy-engine, gsap, lenis, fonts
tests/                node:test suites           scripts/        vendor build, coastline build, element fetch
```

Licences: MIT for this code; satellite.js MIT; astronomy-engine MIT; GSAP (standard “no charge” licence); Lenis MIT; Geist (SIL OFL, `vendor/fonts/LICENSE.txt`); Natural Earth data public domain; CelesTrak data free for non-commercial use with attribution.
