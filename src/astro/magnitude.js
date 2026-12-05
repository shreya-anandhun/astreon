// Brightness estimate. Approximate: real satellites tumble, have solar panels
// that flash, and the ISS varies by a magnitude or more depending on which
// side faces you. Expect errors of about +/- 1 magnitude.
//
// Model: a diffusely reflecting sphere. The "standard magnitude" of a
// satellite is its brightness at 1000 km range when half lit (phase angle
// 90 degrees). From there:
//   m = m_std + 5 log10(range / 1000 km) - 2.5 log10( sin(b) + (pi - b) cos(b) )
// where b is the phase angle: the angle at the satellite between the
// directions to the Sun and to you. b = 0 means you see the fully lit side.
// At b = 90 degrees the last term is zero by construction.

/** Phase angle in radians from satellite position, observer position and Sun direction (all ECI/TEME km). */
export function phaseAngle(rSat, rObs, sunDir) {
  const tx = rObs.x - rSat.x, ty = rObs.y - rSat.y, tz = rObs.z - rSat.z; // satellite -> observer
  const tr = Math.sqrt(tx * tx + ty * ty + tz * tz);
  const dot = (tx * sunDir.x + ty * sunDir.y + tz * sunDir.z) / tr;
  return Math.acos(Math.max(-1, Math.min(1, dot)));
}

/** Apparent magnitude estimate, or null when no standard magnitude is known. */
export function apparentMagnitude(standardMag, rangeKm, phaseRad) {
  if (standardMag == null || !Number.isFinite(standardMag)) return null;
  const phaseTerm = Math.sin(phaseRad) + (Math.PI - phaseRad) * Math.cos(phaseRad);
  if (phaseTerm <= 1e-6) return null; // looking straight at the dark side
  return standardMag + 5 * Math.log10(rangeKm / 1000) - 2.5 * Math.log10(phaseTerm);
}

/** Plain-English brightness word for a magnitude (lower is brighter). */
export function describeMagnitude(m) {
  if (m == null) return 'unknown';
  if (m <= -3) return 'brilliant, brighter than Venus';
  if (m <= -1.5) return 'very bright, like Jupiter';
  if (m <= 0.5) return 'bright, like the brightest stars';
  if (m <= 2.5) return 'moderate, like an average star';
  if (m <= 4) return 'faint, needs a dark sky';
  return 'very faint, binoculars';
}
