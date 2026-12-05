// Is the satellite in Earth's shadow?
//
// Model: a cylinder of radius one Earth radius extending away from the Sun.
// If the satellite is on the night side of the plane through Earth's centre
// perpendicular to the Sun direction, and closer than one Earth radius to the
// Earth-Sun axis, it is in shadow.
//
// What this ignores (and by how much): the real shadow is a cone. The umbra
// narrows and the penumbra widens by about 0.27 degrees each side, so at ISS
// altitude the true shadow edge is about 25 km from the cylinder's edge, and
// the satellite takes 5-10 seconds to fade rather than switching off. Our
// shadow-entry times can therefore be a few seconds early or late.

import { WGS84_A } from './frames.js';

/**
 * @param rEci  satellite position vector, km (TEME)
 * @param sunDir unit vector toward the Sun
 * @returns true if sunlit
 */
export function isSunlit(rEci, sunDir) {
  const along = rEci.x * sunDir.x + rEci.y * sunDir.y + rEci.z * sunDir.z; // component toward Sun
  if (along > 0) return true; // on the day side of Earth's centre: always lit
  // perpendicular distance from the Earth-Sun axis
  const px = rEci.x - along * sunDir.x;
  const py = rEci.y - along * sunDir.y;
  const pz = rEci.z - along * sunDir.z;
  const perp = Math.sqrt(px * px + py * py + pz * pz);
  return perp > WGS84_A;
}
