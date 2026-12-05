// Canvas world map: coastlines from the bundled Natural Earth file (no tile
// server, works offline), day/night shading, the satellite, its footprint and
// its ground track for the next 90 minutes. Equirectangular projection: x is
// longitude, y is latitude, which is why the track looks like a wave.

const DEG = Math.PI / 180;
const R_EARTH = 6371;

export function createMap(canvas) {
  const ctx = canvas.getContext('2d');
  let rings = [];
  let nightImg = null, nightKey = '';
  let W = 0, H = 0, dpr = 1;

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      fg: cs.getPropertyValue('--fg').trim(), dim: cs.getPropertyValue('--fg-dim').trim(), faint: cs.getPropertyValue('--fg-faint').trim(),
      accent: cs.getPropertyValue('--accent').trim(), good: cs.getPropertyValue('--good').trim(), line: cs.getPropertyValue('--line').trim(),
      night: cs.getPropertyValue('--night').trim(), grid: cs.getPropertyValue('--grid').trim(), red: document.documentElement.dataset.theme === 'red',
    };
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width)); H = Math.max(1, Math.round(rect.height));
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const px = (lon) => ((lon + 180) / 360) * W;
  const py = (lat) => ((90 - lat) / 180) * H;

  function drawLand(c) {
    ctx.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const [lon, lat] = ring[i];
        if (i === 0) ctx.moveTo(px(lon), py(lat)); else ctx.lineTo(px(lon), py(lat));
      }
      ctx.closePath();
    }
    ctx.fillStyle = c.red ? 'rgba(255,60,40,0.10)' : 'rgba(255,255,255,0.07)';
    ctx.fill('evenodd');
    ctx.strokeStyle = c.red ? 'rgba(255,90,74,0.45)' : 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function drawGraticule(c) {
    ctx.strokeStyle = c.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lon = -150; lon <= 150; lon += 30) { ctx.moveTo(px(lon), 0); ctx.lineTo(px(lon), H); }
    for (let lat = -60; lat <= 60; lat += 30) { ctx.moveTo(0, py(lat)); ctx.lineTo(W, py(lat)); }
    ctx.stroke();
    ctx.strokeStyle = c.line; ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(W, py(0)); ctx.stroke();
  }

  /** Night side: cos(solar zenith) < 0. Rendered to a small image and scaled up for softness. */
  function drawNight(sunSub, c) {
    if (!sunSub) return;
    const key = `${sunSub.latDeg.toFixed(1)},${sunSub.lonDeg.toFixed(1)},${c.night}`;
    if (key !== nightKey) {
      const w = 360, h = 180;
      const img = new ImageData(w, h);
      const m = c.night.match(/[\d.]+/g).map(Number);
      const [nr, ng, nb, na] = [m[0], m[1], m[2], m[3] ?? 1];
      const sd = sunSub.latDeg * DEG, sl = sunSub.lonDeg * DEG;
      for (let j = 0; j < h; j++) {
        const lat = (90 - (j + 0.5) * (180 / h)) * DEG;
        for (let i = 0; i < w; i++) {
          const lon = (-180 + (i + 0.5) * (360 / w)) * DEG;
          const cz = Math.sin(lat) * Math.sin(sd) + Math.cos(lat) * Math.cos(sd) * Math.cos(lon - sl);
          // soft edge across civil twilight (cz from 0 down to -0.1)
          const a = cz > 0 ? 0 : cz < -0.1 ? 1 : -cz / 0.1;
          const k = (j * w + i) * 4;
          img.data[k] = nr; img.data[k + 1] = ng; img.data[k + 2] = nb; img.data[k + 3] = Math.round(255 * na * a);
        }
      }
      nightImg = document.createElement('canvas'); nightImg.width = w; nightImg.height = h;
      nightImg.getContext('2d').putImageData(img, 0, 0);
      nightKey = key;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(nightImg, 0, 0, W, H);
  }

  /** Split a lat/lon polyline wherever it jumps across the dateline. */
  function segments(points) {
    const segs = [];
    let cur = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i > 0 && Math.abs(p.lonDeg - points[i - 1].lonDeg) > 180) { segs.push(cur); cur = []; }
      cur.push(p);
    }
    if (cur.length) segs.push(cur);
    return segs;
  }

  function drawTrack(track, c) {
    if (!track || track.length < 2) return;
    const segs = segments(track);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const seg of segs) {
      // fade from bright (now) to dim (90 min later)
      for (let i = 1; i < seg.length; i++) {
        const f = 1 - track.indexOf(seg[i]) / track.length;
        ctx.strokeStyle = c.accent; ctx.globalAlpha = 0.25 + 0.7 * f; ctx.lineWidth = 1.5 + 1.5 * f;
        ctx.beginPath(); ctx.moveTo(px(seg[i - 1].lonDeg), py(seg[i - 1].latDeg)); ctx.lineTo(px(seg[i].lonDeg), py(seg[i].latDeg)); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Circle of visibility: everyone inside sees the satellite above their horizon. */
  function footprint(sub, heightKm) {
    const rho = Math.acos(R_EARTH / (R_EARTH + heightKm)); // angular radius
    const lat1 = sub.latDeg * DEG, lon1 = sub.lonDeg * DEG;
    const pts = [];
    for (let b = 0; b <= 360; b += 3) {
      const th = b * DEG;
      const lat2 = Math.asin(Math.sin(lat1) * Math.cos(rho) + Math.cos(lat1) * Math.sin(rho) * Math.cos(th));
      const lon2 = lon1 + Math.atan2(Math.sin(th) * Math.sin(rho) * Math.cos(lat1), Math.cos(rho) - Math.sin(lat1) * Math.sin(lat2));
      let lonDeg = lon2 / DEG; lonDeg = ((lonDeg + 540) % 360) - 180;
      pts.push({ latDeg: lat2 / DEG, lonDeg });
    }
    return pts;
  }

  function drawFootprint(sub, heightKm, c) {
    if (!sub) return;
    ctx.strokeStyle = c.accent; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    for (const seg of segments(footprint(sub, heightKm))) {
      ctx.beginPath();
      seg.forEach((p, i) => (i ? ctx.lineTo(px(p.lonDeg), py(p.latDeg)) : ctx.moveTo(px(p.lonDeg), py(p.latDeg))));
      ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }

  function drawSat(sub, name, c, t) {
    if (!sub) return;
    const x = px(sub.lonDeg), y = py(sub.latDeg);
    const pulse = 0.5 + 0.5 * Math.sin(t / 400);
    const g = ctx.createRadialGradient(x, y, 0, x, y, 26);
    g.addColorStop(0, c.accent); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.25 + 0.25 * pulse; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = c.fg; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 9 + 4 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.font = `600 ${Math.max(11, W / 60)}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.fillStyle = c.fg; ctx.textBaseline = 'middle';
    const label = name || 'ISS';
    const tx = x + 16 + ctx.measureText(label).width > W ? x - 16 - ctx.measureText(label).width : x + 16;
    ctx.fillText(label, tx, y);
  }

  function drawObserver(obs, c) {
    if (!obs) return;
    const x = px(obs.lonDeg), y = py(obs.latDeg);
    ctx.fillStyle = c.good; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.good; ctx.globalAlpha = 0.6; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
  }

  return {
    setCoastline(r) { rings = r; },
    resize,
    render(state, t = performance.now()) {
      if (!W) resize();
      const c = colors();
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      drawGraticule(c);
      drawLand(c);
      drawNight(state.sunSub, c);
      drawFootprint(state.sub, state.heightKm || 420, c);
      drawTrack(state.track, c);
      drawObserver(state.observer, c);
      drawSat(state.sub, state.name, c, t);
    },
  };
}
