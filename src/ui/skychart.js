// The "look up" chart. Polar plot of the sky: zenith at the centre, horizon
// at the rim, radius proportional to (90 - elevation). North is up and EAST
// IS ON THE LEFT, because this is a map you hold above your head, not a map
// of the ground. Pass arcs, time ticks, the Moon, planets and bright stars.

const DEG = Math.PI / 180;

export function createSkyChart(canvas) {
  const ctx = canvas.getContext('2d');
  let S = 0, dpr = 1;

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (k) => cs.getPropertyValue(k).trim();
    return { fg: v('--fg'), dim: v('--fg-dim'), faint: v('--fg-faint'), accent: v('--accent'), line: v('--line'), lineStrong: v('--line-strong'), moon: v('--moon'), planet: v('--planet'), star: v('--star'), good: v('--good'), font: getComputedStyle(document.body).fontFamily, mono: v('--mono') };
  }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    S = Math.max(1, Math.round(rect.width));
    canvas.width = S * dpr; canvas.height = S * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // sky position -> canvas. East on the left: x decreases with sin(az).
  function xy(azDeg, elDeg, R, cx, cy) {
    const r = ((90 - Math.max(elDeg, -5)) / 90) * R;
    return [cx - r * Math.sin(azDeg * DEG), cy - r * Math.cos(azDeg * DEG)];
  }
  const fmtTime = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  function drawFrame(c, R, cx, cy) {
    // sky disc
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    // elevation rings 30, 60 and the horizon
    for (const el of [0, 30, 60]) {
      ctx.beginPath(); ctx.arc(cx, cy, ((90 - el) / 90) * R, 0, Math.PI * 2);
      ctx.strokeStyle = el === 0 ? c.lineStrong : c.line; ctx.lineWidth = el === 0 ? 1.5 : 1; ctx.setLineDash(el === 0 ? [] : [3, 5]); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = `500 ${Math.max(10, S / 48)}px ${c.mono}`; ctx.fillStyle = c.faint; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('30°', cx + 4, cy - (60 / 90) * R - 2); ctx.fillText('60°', cx + 4, cy - (30 / 90) * R - 2);
    // azimuth ticks every 10 degrees, longer every 30
    for (let az = 0; az < 360; az += 10) {
      const long = az % 30 === 0;
      const [x1, y1] = xy(az, 0, R, cx, cy), [x2, y2] = xy(az, long ? -4 : -2, R, cx, cy);
      ctx.strokeStyle = long ? c.dim : c.faint; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    // zenith cross
    ctx.strokeStyle = c.faint; ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6); ctx.stroke();
    // compass letters (E left!)
    ctx.font = `600 ${Math.max(14, S / 26)}px ${c.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const labels = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
    for (const [L, az] of labels) {
      const [x, y] = xy(az, -9, R, cx, cy);
      ctx.fillStyle = L === 'N' ? c.accent : c.fg; ctx.fillText(L, x, y);
    }
    ctx.font = `500 ${Math.max(9, S / 56)}px ${c.mono}`; ctx.fillStyle = c.faint;
    for (const [L, az] of [['NE', 45], ['SE', 135], ['SW', 225], ['NW', 315]]) { const [x, y] = xy(az, -8, R, cx, cy); ctx.fillText(L, x, y); }
  }

  function drawStars(stars, c, R, cx, cy) {
    if (!stars) return;
    for (const s of stars) {
      const [x, y] = xy(s.azDeg, s.altDeg, R, cx, cy);
      const r = Math.max(1, 3 - s.magnitude * 0.9);
      ctx.fillStyle = c.star; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      if (s.magnitude < 0.6) { ctx.font = `400 ${Math.max(9, S / 60)}px ${c.mono}`; ctx.fillStyle = c.faint; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(s.name, x + 4, y + 3); }
    }
  }

  function drawBodies(bodies, c, R, cx, cy) {
    if (!bodies) return;
    const sym = { Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄' };
    for (const b of bodies) {
      if (b.altDeg < 0) continue;
      const [x, y] = xy(b.azDeg, b.altDeg, R, cx, cy);
      if (b.name === 'Moon') {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 22); g.addColorStop(0, 'rgba(232,228,216,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = c.moon; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = c.planet; ctx.beginPath(); ctx.arc(x, y, Math.max(2.5, 4.5 - b.magnitude), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = c.planet; ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.font = `500 ${Math.max(11, S / 44)}px ${c.font}`; ctx.fillStyle = b.name === 'Moon' ? c.moon : c.planet; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`${sym[b.name] ? sym[b.name] + ' ' : ''}${b.name}`, x + 12, y);
    }
  }

  function drawPass(pass, now, c, R, cx, cy, satName) {
    if (!pass || !pass.track || pass.track.length < 2) return;
    const tr = pass.track;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // glow under the visible part
    ctx.save(); ctx.shadowColor = c.accent; ctx.shadowBlur = 14;
    for (let i = 1; i < tr.length; i++) {
      const a = tr[i - 1], b = tr[i];
      const [x1, y1] = xy(a.az, a.el, R, cx, cy), [x2, y2] = xy(b.az, b.el, R, cx, cy);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      if (b.vis) { ctx.strokeStyle = c.accent; ctx.lineWidth = 3.5; ctx.setLineDash([]); }
      else if (b.lit) { ctx.strokeStyle = c.dim; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.shadowBlur = 0; }
      else { ctx.strokeStyle = c.faint; ctx.lineWidth = 1.5; ctx.setLineDash([3, 6]); ctx.shadowBlur = 0; }
      ctx.stroke(); ctx.shadowBlur = 14;
    }
    ctx.restore(); ctx.setLineDash([]);
    // direction arrow at the end
    const e1 = tr[tr.length - 2], e2 = tr[tr.length - 1];
    const [ax, ay] = xy(e1.az, e1.el, R, cx, cy), [bx, by] = xy(e2.az, e2.el, R, cx, cy);
    const ang = Math.atan2(by - ay, bx - ax);
    ctx.fillStyle = c.dim; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - 9 * Math.cos(ang - .5), by - 9 * Math.sin(ang - .5)); ctx.lineTo(bx - 9 * Math.cos(ang + .5), by - 9 * Math.sin(ang + .5)); ctx.closePath(); ctx.fill();
    // minute ticks with times
    ctx.font = `500 ${Math.max(10, S / 50)}px ${c.mono}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let lastLabelMin = -1;
    for (let i = 0; i < tr.length; i++) {
      const d = new Date(tr[i].t);
      const min = Math.floor(tr[i].t / 60000);
      if (d.getSeconds() < 10 && min !== lastLabelMin) {
        lastLabelMin = min;
        const [x, y] = xy(tr[i].az, tr[i].el, R, cx, cy);
        ctx.fillStyle = tr[i].vis ? c.fg : c.faint; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
        // offset label away from the centre
        const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1;
        ctx.fillStyle = tr[i].vis ? c.fg : c.faint; ctx.fillText(fmtTime(d), x + (dx / L) * 18, y + (dy / L) * 18);
      }
    }
    // shadow entry / exit marker
    for (let i = 1; i < tr.length; i++) if (tr[i - 1].lit !== tr[i].lit) {
      const [x, y] = xy(tr[i].az, tr[i].el, R, cx, cy);
      ctx.strokeStyle = c.fg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = c.dim; ctx.font = `500 ${Math.max(10, S / 52)}px ${c.font}`; ctx.textAlign = 'left';
      ctx.fillText(tr[i].lit ? 'leaves shadow' : 'enters shadow', x + 10, y - 10);
    }
    // peak label
    if (pass.visible) {
      const p = pass.visible.peak; const [x, y] = xy(p.azDeg, p.elDeg, R, cx, cy);
      ctx.fillStyle = c.accent; ctx.font = `600 ${Math.max(11, S / 44)}px ${c.font}`; ctx.textAlign = 'center';
      ctx.fillText(`peak ${Math.round(p.elDeg)}°`, x, y - 16);
    }
    // the satellite now, if the pass is in progress
    const t0 = tr[0].t, t1 = tr[tr.length - 1].t, tn = now.getTime();
    if (tn >= t0 && tn <= t1) {
      let i = tr.findIndex((p) => p.t >= tn); if (i < 1) i = 1;
      const a = tr[i - 1], b = tr[i], f = (tn - a.t) / Math.max(1, b.t - a.t);
      let daz = b.az - a.az; if (daz > 180) daz -= 360; if (daz < -180) daz += 360;
      const [x, y] = xy(a.az + daz * f, a.el + (b.el - a.el) * f, R, cx, cy);
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
      ctx.fillStyle = c.fg; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 10 + 5 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = c.fg; ctx.font = `600 ${Math.max(11, S / 40)}px ${c.font}`; ctx.textAlign = 'left'; ctx.fillText(`${satName || 'ISS'} now`, x + 16, y);
    }
  }

  return {
    resize,
    render({ pass, now = new Date(), bodies, stars, satName }) {
      if (!S) resize();
      const c = colors();
      ctx.clearRect(0, 0, S, S);
      const cx = S / 2, cy = S / 2, R = S / 2 - Math.max(22, S / 14);
      drawFrame(c, R, cx, cy);
      drawStars(stars, c, R, cx, cy);
      drawBodies(bodies, c, R, cx, cy);
      drawPass(pass, now, c, R, cx, cy, satName);
      if (!pass) {
        ctx.fillStyle = c.dim; ctx.font = `500 ${Math.max(13, S / 34)}px ${c.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('No visible pass to draw yet', cx, cy + R * 0.55);
      }
    },
  };
}
