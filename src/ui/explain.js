// Tap-to-explain. Every term in the UI with data-explain="key" opens a short
// plain-English card. The school groups are the audience, so: no jargon
// without a picture in words, and never more than a few sentences.

export const GLOSSARY = {
  pass: {
    title: 'What is a pass?',
    body: 'A satellite is so low and so fast that it crosses your whole sky in a few minutes, like a plane but silent, steady, and with no blinking lights. One crossing, from rising above the horizon to dropping below it, is a pass. Most passes are invisible; this page finds the ones you can actually see.',
  },
  whyDusk: {
    title: 'Why does the ISS only shine at dusk and dawn?',
    body: 'The ISS makes no light of its own. You see it the same way you see the Moon: sunlight bouncing off it. So two things must be true at once: it must be in sunlight, and your sky must be dark enough to notice. In the middle of the night the station flies through Earth’s shadow and goes dark. In the daytime it is lit, but so is the sky. Only around dusk and dawn is the ground in shadow while 400 km up is still in sunshine. (A few weeks a year its orbit tilts enough towards the Sun that it never enters shadow, and then it can be seen all night.)',
  },
  shadow: {
    title: 'Earth’s shadow',
    body: 'Earth casts a long shadow into space, pointing away from the Sun. A satellite flying into it fades out in a few seconds, sometimes while still high in the sky. We model the shadow as a simple cylinder one Earth-radius wide; the real one is a slightly tapering cone with a fuzzy edge, so our fade times can be a few seconds off.',
  },
  elevation: {
    title: 'Elevation (how high up)',
    body: 'Elevation is the angle above the horizon. 0° is the horizon, 90° is straight overhead (the zenith). Your fist held at arm’s length covers about 10°, so 30° is three fists up. Anything under about 10° is usually hidden by trees, buildings and haze.',
  },
  azimuth: {
    title: 'Azimuth (which way to face)',
    body: 'Azimuth is the compass direction, measured clockwise from north: north is 0°, east 90°, south 180°, west 270°. We also write it as a compass point like NW or SSE. Face that way and look up by the elevation.',
  },
  magnitude: {
    title: 'Brightness (magnitude)',
    body: 'Astronomers measure brightness on a back-to-front scale: smaller numbers are brighter, and each step of 1 is about 2.5 times brighter. The brightest stars are around 0, Venus is about −4, and a bright ISS pass reaches −3 or so. Our estimates treat the satellite as a dull grey ball, so expect them to be off by a magnitude either way: the ISS flashes and varies as it turns.',
  },
  epoch: {
    title: 'How fresh is the orbit data?',
    body: 'We predict passes from a small set of numbers describing the orbit, published by CelesTrak from US Space Force tracking. Each set is a snapshot (its “epoch”). The thin air at 400 km slowly drags the station down and the model can only guess how fast, so predictions drift: a few seconds per day at first, a minute or more after a week. An engine firing (a “reboost”) makes older data useless at once. That is why this page tells you how old its numbers are.',
  },
  sgp4: {
    title: 'SGP4: the orbit model',
    body: 'SGP4 is the standard recipe, used since the 1970s, for turning a published orbit snapshot into a position at any time. It accounts for Earth’s bulge at the equator and a simple model of air drag. It is what every satellite tracker uses, including this one. We use a library for this step and do the rest of the maths ourselves.',
  },
  lookAngles: {
    title: 'From orbit to “look 32° up towards the north-west”',
    body: 'The orbit model gives the satellite’s position relative to the stars. Step one: turn that into a position fixed to the spinning Earth, by rotating through the angle the Earth has turned (sidereal time). Step two: work out where you are in the same frame, from your latitude and longitude on the slightly squashed WGS84 globe. Step three: subtract to get the arrow from you to the satellite, and express it in your local east, north and up directions. Azimuth is then atan2(east, north) and elevation is asin(up / distance).',
  },
  footprint: {
    title: 'The footprint circle',
    body: 'Everyone inside the circle drawn on the map can see the satellite above their horizon right now. For the ISS at 400 km that is a circle about 4,500 km across. Standing inside it does not mean the station is visible: it still needs to be sunlit while your sky is dark.',
  },
  groundTrack: {
    title: 'The ground track',
    body: 'The line on the map is the path of the point directly beneath the satellite. It looks like a wave because the Earth is a sphere drawn flat and tilted orbits cross the equator at an angle. Each orbit lands about 22° further west than the last because Earth turned beneath it for 93 minutes.',
  },
  skyChart: {
    title: 'How to read the sky chart',
    body: 'Imagine lying on your back looking up. The edge of the circle is the horizon all around you, the centre is straight overhead. North is at the top. East is on the LEFT, not the right: that is what a map of the sky looks like when you hold it over your head. The curved line is the satellite’s path, with the time ticks showing where it will be, and the dashed part is where it is in shadow.',
  },
  moonPhase: {
    title: 'Moon phase',
    body: 'The Moon’s phase is how much of its sunlit half faces us. A full Moon lights up the sky and washes out faint satellites, but the ISS is bright enough to ignore it. A new Moon means dark skies, the best time for faint things.',
  },
  planets: {
    title: 'Which bright dot is a planet?',
    body: 'Planets do not twinkle much and do not move noticeably in a minute. Venus is the brightest, only ever in the west after sunset or the east before dawn. Jupiter is next brightest, creamy white. Mars is orange-red. Saturn is yellowish and steady. Mercury hugs the horizon and is hard to catch. A dot that moves across the sky in a few minutes is a satellite; one that blinks is a plane.',
  },
  twilight: {
    title: 'Dusk, dawn and twilight',
    body: 'The sky does not go dark the moment the Sun sets. Civil twilight ends when the Sun is 6° below the horizon (about 25 minutes after sunset in Chennai); that is when bright satellites become easy to see. Astronomical darkness, when the sky is as dark as it gets, needs 18°.',
  },
  offline: {
    title: 'How this works without a signal',
    body: 'Everything is computed on your phone from a few kilobytes of orbit numbers. The page, its maths, the map outlines and the last orbit numbers are stored on the device after your first visit, so at a dark field with no signal you still get predictions. They just slowly get less accurate, which is why the freshness badge is always shown.',
  },
  approx: {
    title: 'What is approximate here',
    body: 'Pass times: good to about 10 seconds with fresh data, drifting with age. Shadow entry: a few seconds, because the real shadow edge is fuzzy. Brightness: about a magnitude. Moon and planets: better than you can judge by eye. Nothing here uses weather; whether clouds are in the way is up to you.',
  },
  quality: {
    title: 'Great, good or low?',
    body: 'A “great” pass climbs above 40° so it is high, close and bright. “Good” gets above 25°. “Low” passes stay under that and are easily lost behind rooftops and haze, but still worth a look with a clear horizon.',
  },
  speed: {
    title: 'How fast?',
    body: 'Satellites in low orbit move at about 7.7 kilometres per second, roughly 27,000 km/h, circling Earth in about 90 minutes. That is why a pass only lasts a few minutes: the whole sky, horizon to horizon, is about 2,500 km of orbit.',
  },
  beta: {
    title: 'Why can I sometimes see it all night?',
    body: 'If the orbit plane is tilted enough toward the Sun, the satellite never passes through Earth’s shadow. The ISS has these “high beta angle” weeks a few times a year. During them, every night-time pass is a visible pass.',
  },
};

let panel, decoder, decoderTimer;

export function initExplain(root = document) {
  panel = document.createElement('div');
  panel.className = 'explain-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.innerHTML = '<div class="explain-card"><button class="explain-close" aria-label="Close">×</button><h3></h3><p></p><div class="explain-foot">Tap anything with a dotted underline to learn what it means.</div></div>';
  document.body.appendChild(panel);
  panel.addEventListener('click', (e) => { if (e.target === panel || e.target.classList.contains('explain-close')) closeExplain(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeExplain(); });
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-explain]');
    if (!el) return;
    e.preventDefault();
    hideDecoder();
    openExplain(el.dataset.explain);
  });
  // Hover decoder (desktop): a one-line definition without leaving the paragraph
  if (matchMedia('(pointer: fine)').matches) {
    decoder = document.createElement('div'); decoder.className = 'decoder'; decoder.setAttribute('role', 'tooltip'); document.body.appendChild(decoder);
    root.addEventListener('pointerover', (e) => {
      const el = e.target.closest && e.target.closest('[data-explain]');
      if (!el || el.closest('.explain-panel')) return;
      clearTimeout(decoderTimer);
      decoderTimer = setTimeout(() => showDecoder(el), 120);
    });
    root.addEventListener('pointerout', (e) => {
      const el = e.target.closest && e.target.closest('[data-explain]');
      if (!el) return;
      clearTimeout(decoderTimer); hideDecoder();
    });
    addEventListener('scroll', hideDecoder, { passive: true });
  }
}

function showDecoder(el) {
  const entry = GLOSSARY[el.dataset.explain]; if (!entry) return;
  const first = entry.body.split(/(?<=[.!?])\s/)[0];
  decoder.innerHTML = `<b><svg class="spark" viewBox="-10 -10 20 20" width="12" height="12"><path d="M0 -9 C1.2 -2.4 2.4 -1.2 9 0 C2.4 1.2 1.2 2.4 0 9 C-1.2 2.4 -2.4 1.2 -9 0 C-2.4 -1.2 -1.2 -2.4 0 -9Z"/></svg>${entry.title}</b>${first}<i>Astreon decoder · tap for more</i>`;
  const r = el.getBoundingClientRect();
  decoder.classList.remove('below'); decoder.style.left = '0px'; decoder.style.top = '0px';
  decoder.classList.add('show');
  const d = decoder.getBoundingClientRect();
  let left = Math.max(12, Math.min(innerWidth - d.width - 12, r.left - 16));
  let top = r.top - d.height - 14;
  if (top < 70) { top = r.bottom + 14; decoder.classList.add('below'); }
  decoder.style.left = `${left}px`; decoder.style.top = `${top}px`;
}
function hideDecoder() { decoder && decoder.classList.remove('show'); }

export function openExplain(key) {
  const entry = GLOSSARY[key];
  if (!entry || !panel) return;
  panel.querySelector('h3').textContent = entry.title;
  panel.querySelector('p').textContent = entry.body;
  panel.classList.add('open');
  panel.querySelector('.explain-close').focus();
}

export function closeExplain() {
  panel && panel.classList.remove('open');
}
