// SGP4 lives in satellite.js. Everything else is ours.
//
// What SGP4 does for us: it takes a "general perturbations" element set (the
// numbers in a TLE / OMM record: inclination, eccentricity, mean motion and
// their rates) and returns the satellite's position at any time, in the TEME
// inertial frame, in km. It models Earth's oblateness (J2, J3, J4), a simple
// exponential atmosphere via the B* drag term, and for 12-hour-plus orbits
// Sun and Moon pulls. It does NOT know about engine burns, solar storms that
// puff up the atmosphere, or anything after the epoch. That is why element
// sets go stale: the ISS loses about 100 m of height per day and is reboosted
// every few weeks, and SGP4 can only extrapolate what it was told.

import { json2satrec, propagate as sgp4Propagate } from '../../vendor/satellite.js';

/** Build a propagator from one OMM JSON record (CelesTrak GP format). */
export function makeSatellite(omm) {
  const satrec = json2satrec(omm);
  if (satrec.error) throw new Error(`SGP4 init failed for ${omm.OBJECT_NAME}: code ${satrec.error}`);
  return {
    name: omm.OBJECT_NAME,
    noradId: omm.NORAD_CAT_ID,
    epoch: omm.EPOCH.endsWith('Z') ? omm.EPOCH : omm.EPOCH + 'Z',
    omm,
    satrec,
    /** Position (km, TEME) and velocity (km/s) at a Date, or null on error. */
    at(date) {
      const pv = sgp4Propagate(satrec, date);
      if (!pv || !pv.position || Number.isNaN(pv.position.x)) return null;
      return pv;
    },
  };
}
