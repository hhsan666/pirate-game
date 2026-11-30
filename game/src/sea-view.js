// The sea painted as a living chart: a perspective camera over water ruled with ink grid lines,
// compass roses and soundings; sky and horizon by weather; low-poly ships with billowing sails;
// cannon arcs laid on the water; smoke, splashes, splinters and storms.
import { clamp, lerp, hash2, wrapAngle, angleDiff, dist, bearing } from './rng.js';
import { cannonArc, hitChance } from './gunnery.js';
import { swellAt } from './sailing.js';

export const STAGE_W = 1024;
export const STAGE_H = 640;

export const SKIES = {
  clear: { top: '#2b6390', mid: '#86bdd2', hor: '#f3e7c9', sea0: '#6aa3ac', sea1: '#0d3f55', ink: [252, 238, 204], sun: '#fff4cc', sunEl: 0.32, sunAz: 2.2, haze: 'rgba(243,231,201,' },
  dusk: { top: '#27295a', mid: '#c0566c', hor: '#f7b468', sea0: '#c98a6d', sea1: '#17314d', ink: [255, 226, 168], sun: '#ffd27a', sunEl: 0.05, sunAz: 0.35, haze: 'rgba(247,180,104,' },
  storm: { top: '#151b22', mid: '#36424c', hor: '#6a787d', sea0: '#4b5d62', sea1: '#0f1e26', ink: [214, 226, 214], sun: null, sunEl: 0, sunAz: 0, haze: 'rgba(106,120,125,' },
  fog: { top: '#8b989e', mid: '#b5bfbf', hor: '#d8dbd3', sea0: '#9fb0ad', sea1: '#3a5960', ink: [36, 48, 54], sun: null, sunEl: 0, sunAz: 0, haze: 'rgba(216,219,211,' },
  night: { top: '#050a1a', mid: '#13203c', hor: '#33476d', sea0: '#253a57', sea1: '#040912', ink: [172, 204, 255], sun: '#e8eefc', sunEl: 0.42, sunAz: 4.1, haze: 'rgba(51,71,109,', moon: true },
};

export function createCamera() {
  return { x: 0, y: 14, z: -40, yaw: 0, f: 560, cx: STAGE_W / 2, hy: 214, fx: 0, fz: 1, rx: 1, rz: 0, ready: false };
}

function orient(cam) {
  cam.fx = Math.sin(cam.yaw);
  cam.fz = Math.cos(cam.yaw);
  cam.rx = Math.cos(cam.yaw);
  cam.rz = -Math.sin(cam.yaw);
}

export function aimCamera(cam, v, dt) {
  const p = v.player;
  const t = v.target;
  const battle = v.camMode === 'battle' && t && !t.captured && dist(p.x, p.z, t.x, t.z) < 900;
  const yaw = battle ? bearing(p.x, p.z, t.x, t.z) - 0.46 : p.heading;
  const back = battle ? 23 + p.cls.length * 0.62 : 30 + p.cls.length * 0.7;
  const side = battle ? 3 + p.cls.length * 0.05 : 0;
  const height = battle ? 11.5 + p.cls.length * 0.1 : 14 + p.cls.length * 0.2;
  const k = cam.ready ? clamp(dt * 2.2, 0, 1) : 1;
  cam.yaw = wrapAngle(cam.yaw + angleDiff(yaw, cam.yaw) * k);
  orient(cam);
  const tx = p.x - cam.fx * back + cam.rx * side;
  const tz = p.z - cam.fz * back + cam.rz * side;
  const kp = cam.ready ? clamp(dt * 4, 0, 1) : 1;
  cam.x = lerp(cam.x, tx, kp);
  cam.z = lerp(cam.z, tz, kp);
  const sw = swellAt(v.time, cam.x, cam.z, v.weather === 'storm');
  cam.y = height + sw.bob * 0.25;
  cam.hy = 176 + sw.roll * 40 + (v.shake ? Math.sin(v.time * 70) * v.shake * 5 : 0);
  cam.cx = STAGE_W / 2 + (v.shake ? Math.cos(v.time * 53) * v.shake * 5 : 0);
  cam.ready = true;
}

export function orbitCamera(cam, x, z, t, radius = 70, height = 16) {
  cam.yaw = t * 0.06 + 2.4;
  orient(cam);
  cam.x = x - cam.fx * radius;
  cam.z = z - cam.fz * radius;
  cam.y = height;
  cam.hy = 230;
  cam.cx = STAGE_W / 2;
}

const toCam = (cam, x, y, z) => {
  const dx = x - cam.x;
  const dz = z - cam.z;
  return [dx * cam.rx + dz * cam.rz, y - cam.y, dx * cam.fx + dz * cam.fz];
};

export function project(cam, x, y, z) {
  const c = toCam(cam, x, y, z);
  if (c[2] < 1) return null;
  return { x: cam.cx + (cam.f * c[0]) / c[2], y: cam.hy - (cam.f * c[1]) / c[2], d: c[2] };
}

function clipNear(poly, near = 1.5) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ain = a[2] >= near;
    if (ain) out.push(a);
    if (ain !== b[2] >= near) {
      const t = (near - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]);
    }
  }
  return out;
}

function pathPoly(ctx, cam, poly) {
  const c = clipNear(poly);
  if (c.length < 3) return false;
  ctx.beginPath();
  c.forEach((p, i) => {
    const x = cam.cx + (cam.f * p[0]) / p[2];
    const y = cam.hy - (cam.f * p[1]) / p[2];
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  return true;
}

function segment(ctx, cam, a, b) {
  const c = clipNear([a, b, b]);
  if (c.length < 2) return;
  ctx.moveTo(cam.cx + (cam.f * c[0][0]) / c[0][2], cam.hy - (cam.f * c[0][1]) / c[0][2]);
  ctx.lineTo(cam.cx + (cam.f * c[1][0]) / c[1][2], cam.hy - (cam.f * c[1][1]) / c[1][2]);
}

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function renderSea(ctx, cam, v, opts = {}) {
  const sky = SKIES[v.weather] ?? SKIES.clear;
  drawSky(ctx, cam, sky, v.time, v.weather);
  drawWater(ctx, cam, sky, v.time);
  drawChartInk(ctx, cam, sky, v);
  drawWakes(ctx, cam, v);
  if (!opts.noArcs) drawCannonArcs(ctx, cam, v);
  if (v.buoy) drawBuoy(ctx, cam, v);
  const items = [];
  for (const isl of v.islands) islandFaces(isl, cam, sky, v, items);
  const range = v.weather === 'fog' ? 420 : 2600;
  for (const s of v.ships) {
    if (s.sunk && s.sinkT > 9) continue;
    if (dist(s.x, s.z, cam.x, cam.z) > range) continue;
    if (s === v.player) silhouette = [];
    shipFaces(s, cam, v, sky, items);
    if (s === v.player) {
      cam.playerParts = silhouette;
      silhouette = null;
    }
  }
  effectItems(cam, v, items);
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw(ctx);
  drawArcLabels(ctx, cam);
  drawWeather(ctx, cam, sky, v);
}

function inside(pts, px, py) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Would a label at this rectangle cover any polygon of your ship? Tested against the shapes, not their boxes. */
export function overShip(cam, x, y, w, h) {
  const x0 = x - 4;
  const y0 = y - 4;
  const x1 = x + w + 4;
  const y1 = y + h + 4;
  for (const b of cam.playerParts ?? []) {
    if (x0 >= b.x1 || x1 <= b.x0 || y0 >= b.y1 || y1 <= b.y0) continue;
    if (!b.pts) return true;
    if (b.pts.some(([px, py]) => px >= x0 && px <= x1 && py >= y0 && py <= y1)) return true;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) if (inside(b.pts, x0 + ((x1 - x0) * i) / 4, y0 + ((y1 - y0) * j) / 2)) return true;
  }
  return false;
}

function drawArcLabels(ctx, cam) {
  for (const l of cam.arcLabels ?? []) {
    ctx.font = `bold ${l.size}px Georgia, serif`;
    const w = ctx.measureText(l.str).width + 12;
    for (const [wx, wz] of l.along ?? [[l.wx, l.wz]]) {
      const q = project(cam, wx, 0, wz);
      if (!q || q.y < cam.hy + 6 || q.y > STAGE_H - 116 || q.x < 30 + w / 2 || q.x > STAGE_W - 30 - w / 2) continue;
      const box = { x0: q.x - w / 2, x1: q.x + w / 2, y0: q.y - l.size - 2, y1: q.y + 6 };
      if (overShip(cam, box.x0, box.y0, w, l.size + 8)) continue;
      ctx.fillStyle = 'rgba(14,10,6,0.78)';
      ctx.fillRect(box.x0, box.y0, w, l.size + 8);
      ctx.textAlign = 'center';
      ctx.fillStyle = l.col;
      ctx.fillText(l.str, q.x, q.y + 1);
      break;
    }
  }
}

function drawSky(ctx, cam, sky, t, weather) {
  const g = ctx.createLinearGradient(0, 0, 0, cam.hy);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.62, sky.mid);
  g.addColorStop(1, sky.hor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STAGE_W, cam.hy + 2);
  if (sky.sun) {
    const rel = angleDiff(sky.sunAz, cam.yaw);
    if (Math.abs(rel) < 1.2) {
      const sx = cam.cx + cam.f * Math.tan(rel);
      const sy = cam.hy - cam.f * Math.tan(sky.sunEl) - 18;
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, sky.moon ? 90 : 220);
      glow.addColorStop(0, sky.moon ? 'rgba(230,238,255,0.5)' : 'rgba(255,236,170,0.85)');
      glow.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 230, sy - 230, 460, 460);
      ctx.fillStyle = sky.sun;
      ctx.beginPath();
      ctx.arc(sx, sy, sky.moon ? 16 : 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (sky.moon) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 90; i++) ctx.fillRect(hash2(i, 1) * STAGE_W, hash2(i, 2) * cam.hy * 0.9, 1.4, 1.4);
  }
  for (let i = 0; i < 14; i++) {
    const az = hash2(i, 11) * Math.PI * 2;
    const rel = angleDiff(az, cam.yaw);
    if (Math.abs(rel) > 1.1) continue;
    const x = cam.cx + cam.f * Math.tan(rel) + Math.sin(t * 0.02 + i) * 20;
    const y = cam.hy * (0.18 + hash2(i, 12) * 0.55);
    const w = 90 + hash2(i, 13) * 170;
    for (let k = 0; k < 5; k++) {
      const ox = (k - 2) * w * 0.22;
      const r = w * (0.2 + 0.1 * Math.sin(k * 1.7 + i));
      const cg = ctx.createRadialGradient(x + ox, y, 2, x + ox, y, r);
      const lit = weather === 'dusk' ? 'rgba(255,190,160,0.55)' : weather === 'storm' ? 'rgba(40,48,56,0.75)' : weather === 'night' ? 'rgba(60,80,120,0.35)' : 'rgba(255,255,255,0.6)';
      cg.addColorStop(0, lit);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(x + ox, y, r * 1.6, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = weather === 'dusk' ? 'rgba(80,50,90,0.55)' : weather === 'night' ? 'rgba(10,16,30,0.8)' : 'rgba(70,100,115,0.35)';
  for (let i = 0; i < 6; i++) {
    const az = hash2(i, 21) * Math.PI * 2;
    const rel = angleDiff(az, cam.yaw);
    if (Math.abs(rel) > 1.2) continue;
    const x = cam.cx + cam.f * Math.tan(rel);
    const w = 60 + hash2(i, 22) * 140;
    const h = 6 + hash2(i, 23) * 14;
    ctx.beginPath();
    ctx.moveTo(x - w, cam.hy + 1);
    ctx.quadraticCurveTo(x - w * 0.3, cam.hy - h * 1.4, x, cam.hy - h);
    ctx.quadraticCurveTo(x + w * 0.4, cam.hy - h * 0.6, x + w, cam.hy + 1);
    ctx.fill();
  }
}

function drawWater(ctx, cam, sky, t) {
  const g = ctx.createLinearGradient(0, cam.hy, 0, STAGE_H);
  g.addColorStop(0, sky.sea0);
  g.addColorStop(0.22, mixHex(sky.sea0, sky.sea1, 0.55));
  g.addColorStop(1, mixHex(sky.sea1, '#000000', 0.35));
  ctx.fillStyle = g;
  ctx.fillRect(0, cam.hy, STAGE_W, STAGE_H - cam.hy);
  if (sky.sun) {
    const rel = angleDiff(sky.sunAz, cam.yaw);
    if (Math.abs(rel) < 1.1) {
      const sx = cam.cx + cam.f * Math.tan(rel);
      ctx.fillStyle = sky.moon ? 'rgba(220,230,255,0.5)' : 'rgba(255,236,180,0.7)';
      for (let i = 0; i < 70; i++) {
        const yy = cam.hy + 2 + Math.pow(hash2(i, 31), 1.8) * (STAGE_H - cam.hy) * 0.8;
        const spread = 6 + (yy - cam.hy) * 0.5;
        const xx = sx + (hash2(i, 32) - 0.5) * spread * 2 + Math.sin(t * 2 + i) * 3;
        const tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.3);
        ctx.globalAlpha = tw;
        ctx.fillRect(xx, yy, 4 + (yy - cam.hy) * 0.05, 1.5);
      }
      ctx.globalAlpha = 1;
    }
  }
}

function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((x, i) => Math.round(lerp(x, pb[i], t))).join(',')})`;
}

function drawChartInk(ctx, cam, sky, v) {
  const ink = sky.ink;
  const span = 1300;
  const cx = cam.x + cam.fx * span * 0.45;
  const cz = cam.z + cam.fz * span * 0.45;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = rgba(ink, 0.26);
  ctx.beginPath();
  for (let gx = Math.floor((cx - span) / 60) * 60; gx <= cx + span; gx += 60) segment(ctx, cam, toCam(cam, gx, 0, cz - span), toCam(cam, gx, 0, cz + span));
  for (let gz = Math.floor((cz - span) / 60) * 60; gz <= cz + span; gz += 60) segment(ctx, cam, toCam(cam, cx - span, 0, gz), toCam(cam, cx + span, 0, gz));
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgba(ink, 0.46);
  ctx.beginPath();
  for (let gx = Math.floor((cx - span) / 300) * 300; gx <= cx + span; gx += 300) segment(ctx, cam, toCam(cam, gx, 0, cz - span), toCam(cam, gx, 0, cz + span));
  for (let gz = Math.floor((cz - span) / 300) * 300; gz <= cz + span; gz += 300) segment(ctx, cam, toCam(cam, cx - span, 0, gz), toCam(cam, cx + span, 0, gz));
  ctx.stroke();
  const figure = (str, x, y, size) => {
    ctx.font = `bold italic ${size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(2, size / 5);
    ctx.strokeStyle = 'rgba(12,24,34,0.75)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = rgba(ink, 0.95);
    ctx.fillText(str, x, y);
  };
  for (let gx = Math.floor((cam.x - 700) / 300) * 300; gx <= cam.x + 700; gx += 300) {
    for (let gz = Math.floor((cam.z - 700) / 300) * 300; gz <= cam.z + 700; gz += 300) {
      const p = project(cam, gx, 0, gz);
      if (!p || p.d > 700 || p.y > STAGE_H - 120 || p.y < cam.hy + 6) continue;
      figure(`${(12 + gz / 600).toFixed(1)}°N ${(61 - gx / 600).toFixed(1)}°W`, p.x, p.y - 4, clamp(4200 / p.d, 12, 24));
    }
  }
  const roseX = cam.x + cam.fx * 34 - cam.rx * 21;
  const roseZ = cam.z + cam.fz * 34 - cam.rz * 21;
  ctx.strokeStyle = rgba(ink, 0.24);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    segment(ctx, cam, toCam(cam, roseX, 0, roseZ), toCam(cam, roseX + Math.sin(a) * 2400, 0, roseZ + Math.cos(a) * 2400));
  }
  ctx.stroke();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const long = (k % 4 === 0 ? 130 : k % 2 === 0 ? 85 : 55) * 0.1;
    const tri = [toCam(cam, roseX, 0, roseZ), toCam(cam, roseX + Math.sin(a - 0.13) * long * 0.3, 0, roseZ + Math.cos(a - 0.13) * long * 0.3), toCam(cam, roseX + Math.sin(a) * long, 0, roseZ + Math.cos(a) * long), toCam(cam, roseX + Math.sin(a + 0.13) * long * 0.3, 0, roseZ + Math.cos(a + 0.13) * long * 0.3)];
    if (pathPoly(ctx, cam, tri)) {
      ctx.fillStyle = k === 0 ? 'rgba(200,60,40,0.75)' : rgba(ink, k % 2 ? 0.3 : 0.6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,24,34,0.5)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  ringOnWater(ctx, cam, roseX, roseZ, 14, rgba(ink, 0.75), 3.5, null);
  ringOnWater(ctx, cam, roseX, roseZ, 15.4, rgba(ink, 0.45), 1.8, null);
  for (const [lbl, a] of [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]]) {
    const q = project(cam, roseX + Math.sin(a) * 17.5, 0, roseZ + Math.cos(a) * 17.5);
    if (q && q.y > cam.hy + 4) figure(lbl, q.x, q.y + 6, lbl === 'N' ? 22 : 16);
  }
  for (const isl of v.islands) {
    if (dist(isl.x, isl.z, cam.x, cam.z) > 1800) continue;
    ringOnWater(ctx, cam, isl.x, isl.z, isl.r + 22, rgba(ink, 0.6), 2.6, [10, 7]);
    ringOnWater(ctx, cam, isl.x, isl.z, isl.r + 45, rgba(ink, 0.4), 1.8, [4, 8]);
    for (let k = 0; k < 7; k++) {
      const a = hash2(isl.seed, k) * Math.PI * 2;
      const r = isl.r + 30 + hash2(isl.seed, k + 9) * 90;
      const p = project(cam, isl.x + Math.sin(a) * r, 0, isl.z + Math.cos(a) * r);
      if (!p || p.d > 900 || p.y > STAGE_H - 120) continue;
      figure(String(2 + Math.floor(hash2(isl.seed, k + 3) * 11)), p.x, p.y, clamp(3000 / p.d, 11, 22));
    }
  }
  const p0 = v.player;
  if (p0 && !p0.sunk) {
    const a = toCam(cam, p0.x + Math.sin(p0.heading) * p0.cls.length * 0.7, 0, p0.z + Math.cos(p0.heading) * p0.cls.length * 0.7);
    const b = toCam(cam, p0.x + Math.sin(p0.heading) * 300, 0, p0.z + Math.cos(p0.heading) * 300);
    ctx.strokeStyle = 'rgba(20,30,40,0.7)';
    ctx.lineWidth = 4;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    segment(ctx, cam, a, b);
    ctx.stroke();
    ctx.setLineDash([]);
    const tip = project(cam, p0.x + Math.sin(p0.heading) * 300, 0, p0.z + Math.cos(p0.heading) * 300);
    if (tip && tip.y > cam.hy + 4 && tip.y < STAGE_H - 120) figure(`COURSE ${Math.round(((p0.heading * 180) / Math.PI + 360) % 360)}°`, tip.x, tip.y - 4, clamp(4000 / tip.d, 11, 18));
  }
  const storm = v.weather === 'storm';
  const windy = clamp(v.wind.knots / 30, 0.3, 1);
  const cell = storm ? 22 : 28;
  const bx = Math.floor(cam.x / cell);
  const bz = Math.floor(cam.z / cell);
  const crests = new Path2D();
  const troughs = new Path2D();
  const caps = new Path2D();
  for (let i = -14; i <= 14; i++) {
    for (let j = -2; j <= 20; j++) {
      const h = hash2(bx + i, bz + j, 5);
      if (h > 0.55) continue;
      const wx = (bx + i) * cell + h * cell;
      const wz = (bz + j) * cell + hash2(bx + i, bz + j, 6) * cell;
      const c = toCam(cam, wx, 0, wz);
      if (c[2] < 16 || c[2] > 520) continue;
      const sx = cam.cx + (cam.f * c[0]) / c[2];
      const sy = cam.hy + (cam.f * cam.y) / c[2] + Math.sin(v.time * 1.6 + h * 30) * 1.5;
      const w = Math.min(46, (cam.f * (storm ? 4.6 : 3.2)) / c[2]);
      crests.moveTo(sx - w, sy);
      crests.quadraticCurveTo(sx - w * 0.4, sy - w * 0.5, sx + w * 0.2, sy - w * 0.1);
      troughs.moveTo(sx - w * 0.6, sy + w * 0.25);
      troughs.quadraticCurveTo(sx, sy + w * 0.45, sx + w * 0.9, sy + w * 0.2);
      if (h < 0.1 * windy + (storm ? 0.12 : 0)) {
        caps.moveTo(sx - w * 0.3 + w * 0.45, sy - w * 0.25);
        caps.ellipse(sx - w * 0.3, sy - w * 0.25, w * 0.45, w * 0.12, 0, 0, Math.PI * 2);
      }
    }
  }
  ctx.lineWidth = storm ? 2.4 : 2;
  ctx.strokeStyle = 'rgba(4,22,36,0.42)';
  ctx.stroke(troughs);
  ctx.strokeStyle = storm ? 'rgba(240,246,250,0.75)' : 'rgba(255,255,255,0.55)';
  ctx.stroke(crests);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill(caps);
  const hz = ctx.createLinearGradient(0, cam.hy, 0, cam.hy + 60);
  hz.addColorStop(0, sky.haze + '0.9)');
  hz.addColorStop(1, sky.haze + '0)');
  ctx.fillStyle = hz;
  ctx.fillRect(0, cam.hy, STAGE_W, 60);
}

function ringOnWater(ctx, cam, x, z, r, style, width, dash) {
  const pts = [];
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    pts.push(toCam(cam, x + Math.sin(a) * r, 0, z + Math.cos(a) * r));
  }
  if (!pathPoly(ctx, cam, pts)) return;
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawWakes(ctx, cam, v) {
  for (const s of v.ships) {
    if (s.sunk || dist(s.x, s.z, cam.x, cam.z) > 700) continue;
    const L = s.cls.length;
    const B = s.cls.beam;
    const ch = Math.cos(s.heading);
    const sh = Math.sin(s.heading);
    const W = (lx, lz) => toCam(cam, s.x + lx * ch + lz * sh, 0, s.z - lx * sh + lz * ch);
    const surge = clamp(s.speed / 12, 0.15, 1.2);
    const foam = [];
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      foam.push(W(Math.sin(a) * (B * 0.62 + 0.8), Math.cos(a) * (L * 0.54 + 0.8)));
    }
    if (pathPoly(ctx, cam, foam)) {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
    }
    const bow = [W(0, L / 2 + 1.2 + surge * 2), W(B * 0.5 + 1.5 * surge, L * 0.32), W(B * 0.7 + 3 * surge, L * 0.12), W(B * 0.4, L * 0.3), W(-B * 0.4, L * 0.3), W(-B * 0.7 - 3 * surge, L * 0.12), W(-B * 0.5 - 1.5 * surge, L * 0.32)];
    if (pathPoly(ctx, cam, bow)) {
      ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.35 * Math.min(1, surge)})`;
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  for (const s of v.ships) {
    for (let i = 1; i < s.wake.length; i++) {
      const a = s.wake[i - 1];
      const b = s.wake[i];
      const life = clamp(1 - b.age / 6, 0, 1);
      if (life <= 0) continue;
      const spread = b.w + a.age * 1.6;
      for (const side of [-1, 1]) {
        const ox = Math.cos(s.heading) * spread * side;
        const oz = -Math.sin(s.heading) * spread * side;
        const pa = project(cam, a.x + ox, 0, a.z + oz);
        const pb = project(cam, b.x + ox * 0.9, 0, b.z + oz * 0.9);
        if (!pa || !pb || pa.d < 9 || pb.d < 9) continue;
        ctx.globalAlpha = life * 0.85;
        ctx.lineWidth = clamp(420 / pb.d, 1, 9);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawCannonArcs(ctx, cam, v) {
  const p = v.player;
  const t = v.target && !v.target.sunk && !v.target.struck && !v.target.captured ? v.target : null;
  cam.arcLabels = [];
  const label = (str, wx, wz, col, size, along = null) => cam.arcLabels.push({ str, wx, wz, col, size, along });
  const fan = (s, side, mine) => {
    const arc = cannonArc(s, side);
    const ready = s.reload[side] <= 0;
    const poly = [toCam(cam, s.x, 0, s.z)];
    for (let k = 0; k <= 18; k++) {
      const a = arc.center - arc.half + (k / 18) * arc.half * 2;
      poly.push(toCam(cam, s.x + Math.sin(a) * arc.range, 0, s.z + Math.cos(a) * arc.range));
    }
    if (!pathPoly(ctx, cam, poly)) return;
    ctx.fillStyle = mine ? (ready ? 'rgba(255,165,50,0.42)' : 'rgba(255,165,50,0.32)') : 'rgba(150,20,60,0.22)';
    ctx.fill();
    ctx.strokeStyle = mine ? 'rgba(255,214,120,1)' : 'rgba(205,40,90,0.95)';
    ctx.lineWidth = mine ? 4 : 3;
    ctx.setLineDash(mine ? [] : [12, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const f of [1 / 3, 2 / 3]) {
      ctx.strokeStyle = mine ? 'rgba(255,226,150,0.85)' : 'rgba(205,40,90,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 1; k <= 10; k++) {
        const a0 = arc.center - arc.half + ((k - 1) / 10) * arc.half * 2;
        const a1 = arc.center - arc.half + (k / 10) * arc.half * 2;
        segment(ctx, cam, toCam(cam, s.x + Math.sin(a0) * arc.range * f, 0, s.z + Math.cos(a0) * arc.range * f), toCam(cam, s.x + Math.sin(a1) * arc.range * f, 0, s.z + Math.cos(a1) * arc.range * f));
      }
      ctx.stroke();
      if (mine) label(`${Math.round(arc.range * f)} yd`, s.x + Math.sin(arc.center + arc.half * 0.82) * arc.range * f, s.z + Math.cos(arc.center + arc.half * 0.82) * arc.range * f, '#ffe2a6', 12);
    }
    const name = mine ? `${side === 'port' ? 'PORT' : 'STARBOARD'} ARC · ${Math.round(arc.range)} yd${ready ? '' : ` · ${s.reload[side].toFixed(1)}s`}` : `HER GUNS · ${Math.round(arc.range)} yd`;
    const spots = [];
    for (const f of mine ? [0.55, 0.75, 0.9, 0.38] : [0.8, 0.6]) {
      for (const side of mine ? [0, -0.6, 0.6] : [0]) {
        const a = arc.center + side * arc.half;
        spots.push([s.x + Math.sin(a) * arc.range * f, s.z + Math.cos(a) * arc.range * f]);
      }
    }
    label(name, spots[0][0], spots[0][1], mine ? '#ffd27a' : '#ff8fb0', mine ? 16 : 13, spots);
  };
  if (t) for (const side of ['port', 'starboard']) fan(t, side, false);
  const facing = t ? (angleDiff(bearing(p.x, p.z, t.x, t.z), p.heading) >= 0 ? 'starboard' : 'port') : null;
  for (const side of ['port', 'starboard']) {
    if (facing && side !== facing) continue;
    fan(p, side, true);
  }
}

function drawBuoy(ctx, cam, v) {
  const p = project(cam, v.buoy.x, 0, v.buoy.z);
  if (!p) return;
  const s = clamp(1800 / p.d, 3, 26);
  ringOnWater(ctx, cam, v.buoy.x, v.buoy.z, 80, 'rgba(120,255,190,0.6)', 2, [12, 8]);
  ctx.fillStyle = '#d23b2a';
  ctx.fillRect(p.x - s * 0.3, p.y - s * 2, s * 0.6, s * 2);
  ctx.fillStyle = '#ffe9a0';
  ctx.beginPath();
  ctx.arc(p.x, p.y - s * 2.2, s * 0.35 * (0.7 + 0.3 * Math.sin(v.time * 6)), 0, Math.PI * 2);
  ctx.fill();
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * k), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * k), 0, 255);
  const b = clamp(Math.round((n & 255) * k), 0, 255);
  return `rgb(${r},${g},${b})`;
}

let silhouette = null;

function polyItem(items, cam, pts, fill, stroke, lw = 1) {
  const c = clipNear(pts);
  if (c.length < 3) return;
  let d = 0;
  for (const p of pts) d += p[2];
  d /= pts.length;
  const scr = c.map((p) => [cam.cx + (cam.f * p[0]) / p[2], cam.hy - (cam.f * p[1]) / p[2]]);
  const xs = scr.map((q) => q[0]);
  const ys = scr.map((q) => q[1]);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  if (box.x1 - box.x0 > 3000 || box.y1 - box.y0 > 3000) return; // a face grazing the lens, not a thing to see
  if (silhouette) silhouette.push({ ...box, pts: scr });
  items.push({
    d,
    draw(ctx) {
      ctx.beginPath();
      scr.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    },
  });
}

function lineItem(items, cam, a, b, color, worldWidth) {
  if (a[2] < 1.5 || b[2] < 1.5) return;
  const d = (a[2] + b[2]) / 2;
  const w = Math.max(0.8, (cam.f * worldWidth) / d);
  const ax = cam.cx + (cam.f * a[0]) / a[2];
  const ay = cam.hy - (cam.f * a[1]) / a[2];
  const bx = cam.cx + (cam.f * b[0]) / b[2];
  const by = cam.hy - (cam.f * b[1]) / b[2];
  items.push({
    d,
    draw(ctx) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    },
  });
}

const LIGHT = [0.45, 0.75, -0.35];

export function shipFaces(s, cam, v, sky, items) {
  const c = s.cls;
  const L = c.length;
  const B = c.beam;
  const sw = swellAt(v.time, s.x, s.z, v.weather === 'storm');
  const sinkY = s.sunk ? -s.sinkT * 1.7 : 0;
  const roll = s.heel + sw.roll + (s.sunk ? Math.min(0.7, s.sinkT * 0.12) : 0);
  const pitch = sw.pitch + (s.sunk ? Math.min(0.4, s.sinkT * 0.05) : 0);
  const ch = Math.cos(s.heading);
  const sh = Math.sin(s.heading);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const bob = sw.bob * 0.35 + sinkY;
  const P = (lx, ly, lz) => {
    const x = lx * cr - ly * sr;
    const y = lx * sr + ly * cr + lz * pitch + bob;
    return toCam(cam, s.x + x * ch + lz * sh, y, s.z - x * sh + lz * ch);
  };
  const lightness = (nx, nz) => {
    const wx = nx * ch;
    const wz = -nx * sh;
    return 0.62 + 0.38 * clamp(wx * LIGHT[0] + wz * LIGHT[2] + 0.3, -1, 1) - (v.weather === 'night' ? 0.3 : 0);
  };
  const N = 9;
  const st = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const half = u < 0.45 ? 0.8 + 0.2 * Math.sin((u / 0.45) * (Math.PI / 2)) : Math.pow(Math.cos(((u - 0.45) / 0.55) * (Math.PI / 2)), 0.7);
    const deck = c.freeboard + 1.3 * ((u - 0.45) * 2) ** 2 + (u < 0.22 ? c.castle * (1 - u / 0.3) : 0) + (u > 0.86 && c.foreCastle ? c.foreCastle : 0);
    st.push({ z: (u - 0.5) * L, w: (half * B) / 2 + 0.05, d: deck });
  }
  const hullCol = s.side.hull;
  const flash = s.flash > 0 ? 1.4 : 1;
  const boot = s.faction === 'player' ? '#8a5a32' : '#2b2422';
  for (const side of [-1, 1]) {
    for (let i = 0; i < N - 1; i++) {
      const a = st[i];
      const b = st[i + 1];
      const k = lightness(side, 0) * flash;
      polyItem(items, cam, [P(side * a.w * 0.8, -0.6, a.z), P(side * b.w * 0.8, -0.6, b.z), P(side * b.w * 0.86, 0.45, b.z), P(side * a.w * 0.86, 0.45, a.z)], shade(boot, k), 'rgba(0,0,0,0.3)');
      polyItem(items, cam, [P(side * a.w * 0.86, 0.45, a.z), P(side * b.w * 0.86, 0.45, b.z), P(side * b.w, b.d, b.z), P(side * a.w, a.d, a.z)], shade(hullCol, k), 'rgba(0,0,0,0.25)');
      for (const f of [0.3, 0.86, 0.95]) {
        const ya = 0.45 + (a.d - 0.45) * f;
        const yb = 0.45 + (b.d - 0.45) * f;
        const wa = a.w * (0.86 + 0.14 * f) + 0.04;
        const wb = b.w * (0.86 + 0.14 * f) + 0.04;
        lineItem(items, cam, P(side * wa, ya, a.z), P(side * wb, yb, b.z), 'rgba(20,12,8,0.45)', 0.05);
      }
      if (i > 0 && i < N - 2) {
        const y0 = c.freeboard * 0.42;
        const y1 = c.freeboard * 0.72;
        polyItem(items, cam, [P(side * (a.w * 0.96 + 0.02), y0, a.z), P(side * (b.w * 0.96 + 0.02), y0, b.z), P(side * (b.w * 0.99 + 0.03), y1, b.z), P(side * (a.w * 0.99 + 0.03), y1, a.z)], shade(s.side.trim, k));
      }
    }
    for (let g = 0; g < c.guns; g++) {
      const gz = ((g + 0.5) / c.guns - 0.5) * L * 0.62;
      const y0 = c.freeboard * 0.47;
      const y1 = c.freeboard * 0.68;
      const w = B * 0.5 + 0.08;
      polyItem(items, cam, [P(side * w, y0, gz - 0.45), P(side * w, y0, gz + 0.45), P(side * w, y1, gz + 0.45), P(side * w, y1, gz - 0.45)], '#120c08');
    }
  }
  const tw = st[0].w;
  const td = st[0].d;
  polyItem(items, cam, [P(-tw * 0.8, -0.6, st[0].z), P(tw * 0.8, -0.6, st[0].z), P(tw, td, st[0].z), P(-tw, td, st[0].z)], shade(hullCol, 1.05), 'rgba(0,0,0,0.35)');
  polyItem(items, cam, [P(-tw * 0.9, td * 0.55, st[0].z - 0.05), P(tw * 0.9, td * 0.55, st[0].z - 0.05), P(tw * 0.95, td * 0.72, st[0].z - 0.05), P(-tw * 0.95, td * 0.72, st[0].z - 0.05)], shade(s.side.trim, 0.9));
  for (let k = -1; k <= 1; k++) {
    const wx = k * tw * 0.5;
    polyItem(items, cam, [P(wx - 0.35, td * 0.78, st[0].z - 0.08), P(wx + 0.35, td * 0.78, st[0].z - 0.08), P(wx + 0.35, td * 0.93, st[0].z - 0.08), P(wx - 0.35, td * 0.93, st[0].z - 0.08)], v.weather === 'clear' ? '#2a2a33' : '#ffd27a');
  }
  const deckPts = [];
  for (let i = 0; i < N; i++) deckPts.push(P(st[i].w * 0.97, st[i].d - 0.25, st[i].z));
  for (let i = N - 1; i >= 0; i--) deckPts.push(P(-st[i].w * 0.97, st[i].d - 0.25, st[i].z));
  polyItem(items, cam, deckPts, v.weather === 'night' ? '#3a2c1e' : '#9a7448', 'rgba(40,25,10,0.5)');
  const windRel = wrapAngle(v.wind.from - s.heading);
  const power = s.struck || s.captured || s.sunk ? 0 : [0, 0.62, 1][s.sail];
  const brace = Math.sign(windRel) * clamp((Math.PI - Math.abs(windRel)) * 0.42, 0, 0.72);
  const boom = -Math.sign(windRel || 1) * clamp(0.25 + (Math.abs(windRel) / Math.PI) * 1.05, 0.25, 1.25);
  const fill = (0.6 + 0.4 * (s.sailEff ?? 0.7)) * power;
  const sail = s.side.sail;
  const tear = s.sailDamage;
  for (let i = 1; i < N - 2; i++) {
    for (const x of [-0.33, 0, 0.33]) lineItem(items, cam, P(st[i].w * x, st[i].d - 0.2, st[i].z), P(st[i + 1].w * x, st[i + 1].d - 0.2, st[i + 1].z), 'rgba(60,40,20,0.35)', 0.04);
  }
  c.masts.forEach((m, mi) => {
    const mz = (m.at - 0.5) * L;
    const deckY = c.freeboard + 0.5;
    lineItem(items, cam, P(0, deckY, mz), P(0, m.h, mz), '#3b2a1c', 0.45);
    const wAt = (B / 2) * 0.95;
    for (const sd of [-1, 1]) {
      for (const dz of [-1.2, 0.2, 1.6]) lineItem(items, cam, P(0, m.h * 0.88, mz), P(sd * wAt, deckY, mz + dz), 'rgba(30,22,16,0.7)', 0.07);
    }
    lineItem(items, cam, P(0, m.h * 0.95, mz), P(0, c.freeboard + 1.5, mi === 0 ? -L / 2 : mz - L * 0.25), 'rgba(30,22,16,0.6)', 0.07);
    if (m.rig === 'square') {
      const tiers = [
        [0.3, 0.52, 1.55],
        [0.55, 0.76, 1.28],
        [0.79, 0.94, 0.95],
      ];
      tiers.forEach(([f0, f1, wf], ti) => {
        const set = power > 0 && !(power < 1 && ti !== 1);
        const w = B * wf;
        const y1 = m.h * f1;
        const y0 = set ? m.h * f0 : y1 - 0.6;
        const cb = Math.cos(brace);
        const sb = Math.sin(brace);
        lineItem(items, cam, P(-w / 2 * cb, y1 + 0.2, mz + (w / 2) * sb), P((w / 2) * cb, y1 + 0.2, mz - (w / 2) * sb), '#2d2016', 0.25);
        squareSail(items, cam, P, mz, w, y0, y1, brace, set ? fill * 1.8 : 0, sail, tear, s.id * 7 + mi * 3 + ti, ti === 1 && mi === c.masts.length - 1 ? s.side.mark : null);
      });
    } else if (m.rig === 'gaff' || m.rig === 'gafftop') {
      const len = Math.min(L * 0.42, m.h * 0.62);
      const y0 = deckY + 1.6;
      const y1 = m.h * 0.82;
      if (power > 0) {
        foreAftSail(items, cam, P, [[0, y0, mz], [0, y1, mz], [Math.sin(boom) * len * 0.9, y1 - 1.2, mz - Math.cos(boom) * len * 0.9], [Math.sin(boom) * len, y0, mz - Math.cos(boom) * len]], boom, fill, sail, tear, s.id + mi, mi === c.masts.length - 1 ? s.side.mark : null);
        if (m.rig === 'gafftop') foreAftSail(items, cam, P, [[0, y1 + 0.4, mz], [0, m.h * 0.98, mz], [Math.sin(boom) * len * 0.6, y1 + 0.4, mz - Math.cos(boom) * len * 0.6]], boom, fill, sail, tear, s.id + mi + 9);
      } else lineItem(items, cam, P(0, y0, mz), P(Math.sin(boom) * len, y0, mz - Math.cos(boom) * len), shade(sail, 0.8), 0.7);
    } else if (m.rig === 'lateen') {
      const len = m.h * 1.1;
      if (power > 0) foreAftSail(items, cam, P, [[0, deckY + 1.2, mz + len * 0.36], [Math.sin(boom) * len * 0.3, m.h * 1.05, mz - len * 0.42], [Math.sin(boom) * len * 0.42, deckY + 2, mz - len * 0.28]], boom, fill, sail, tear, s.id + mi);
      lineItem(items, cam, P(0, deckY + 1.2, mz + len * 0.36), P(Math.sin(boom) * len * 0.3, m.h * 1.05, mz - len * 0.42), '#2d2016', 0.3);
    }
  });
  if (c.jib) {
    const fm = c.masts.reduce((a, m) => (m.at > a.at ? m : a), c.masts[0]);
    const mz = (fm.at - 0.5) * L;
    const tip = [0, c.freeboard + 2.4, L / 2 + L * 0.28];
    lineItem(items, cam, P(0, st[N - 1].d, L / 2), P(...tip), '#3b2a1c', 0.3);
    if (power > 0) foreAftSail(items, cam, P, [tip, [0, fm.h * 0.86, mz], [Math.sin(boom) * 1.8, c.freeboard + 2, mz + 3]], boom * 0.6, fill, sail, tear, s.id + 40);
  }
  const top = c.masts.reduce((a, m) => (m.h > a.h ? m : a), c.masts[0]);
  const tz = (top.at - 0.5) * L;
  const flagCol = s.struck || s.captured ? '#f4f1e8' : s.side.flag;
  const dl = wrapAngle(v.wind.from + Math.PI - s.heading);
  const wave = Math.sin(v.time * 7 + s.id) * 0.5;
  polyItem(items, cam, [P(0, top.h + 1.2, tz), P(Math.sin(dl) * 3.6, top.h + 0.6 + wave * 0.6, tz + Math.cos(dl) * 3.6), P(0, top.h - 0.2, tz)], flagCol, 'rgba(0,0,0,0.3)');
  if (v.weather === 'night' || v.weather === 'dusk' || v.weather === 'storm') {
    const lp = P(0, st[0].d + 1.2, st[0].z - 0.3);
    if (lp[2] > 2) {
      const sx = cam.cx + (cam.f * lp[0]) / lp[2];
      const sy = cam.hy - (cam.f * lp[1]) / lp[2];
      const r = clamp((cam.f * 3) / lp[2], 2, 40);
      items.push({ d: lp[2] - 1, draw(ctx) {
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        g.addColorStop(0, 'rgba(255,220,130,0.95)');
        g.addColorStop(1, 'rgba(255,180,80,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      } });
    }
  }
}

function sailShade(base, n) {
  return shade(base, 0.68 + 0.36 * clamp(n, -1, 1));
}

function squareSail(items, cam, P, mz, w, y0, y1, brace, bulge, col, tear, seed, mark) {
  const cb = Math.cos(brace);
  const sb = Math.sin(brace);
  const at = (x, y, out) => P(x * cb + out * sb, y, mz - x * sb + out * cb);
  const ym = (y0 + y1) / 2;
  const tl = at(-w / 2, y1, 0);
  const tr = at(w / 2, y1, 0);
  const br = at(w / 2 * 0.95, y0, bulge * 0.5);
  const bl = at(-w / 2 * 0.95, y0, bulge * 0.5);
  const cc = at(0, ym, bulge);
  const ml = at(-w / 2, ym, bulge * 0.55);
  const mr = at(w / 2, ym, bulge * 0.55);
  const tris = [[tl, tr, cc, 0.9], [tr, mr, cc, 0.5], [mr, br, cc, 0.2], [br, bl, cc, -0.1], [bl, ml, cc, 0.25], [ml, tl, cc, 0.6]];
  for (const [a, b, c2, n] of tris) polyItem(items, cam, [a, b, c2], sailShade(col, n + brace * 0.3), 'rgba(80,60,40,0.18)');
  if (bulge > 0) {
    for (const fx of [-0.3, -0.1, 0.1, 0.3]) {
      lineItem(items, cam, at(w * fx, y1, 0), at(w * fx, ym, bulge * (1 - Math.abs(fx) * 1.5)), 'rgba(110,85,55,0.35)', 0.04);
      lineItem(items, cam, at(w * fx, ym, bulge * (1 - Math.abs(fx) * 1.5)), at(w * fx * 0.95, y0, bulge * 0.5), 'rgba(110,85,55,0.35)', 0.04);
    }
  }
  if (mark && bulge > 0) {
    const r = Math.min(w, y1 - y0) * 0.18;
    const pts = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      pts.push(at(Math.cos(a) * r, ym + Math.sin(a) * r, bulge * 1.02));
    }
    polyItem(items, cam, pts, mark);
  }
  if (tear > 0.05) {
    for (let k = 0; k < Math.floor(tear * 12); k++) {
      const x = (hash2(seed, k) - 0.5) * w * 0.8;
      const y = y0 + hash2(seed, k + 50) * (y1 - y0);
      polyItem(items, cam, [at(x, y, bulge * 0.8), at(x + 0.6, y + 0.4, bulge * 0.8), at(x + 0.2, y - 0.7, bulge * 0.8)], 'rgba(20,14,10,0.8)');
    }
  }
}

function foreAftSail(items, cam, P, pts, boom, fill, col, tear, seed, mark = null) {
  const bx = Math.cos(boom) * fill * 1.6;
  const bz = Math.sin(boom) * fill * 1.6;
  const cxp = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cyp = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const czp = pts.reduce((a, p) => a + p[2], 0) / pts.length;
  const mid = P(cxp + bx, cyp, czp + bz);
  const cp = pts.map((p) => P(...p));
  for (let i = 0; i < cp.length; i++) polyItem(items, cam, [cp[i], cp[(i + 1) % cp.length], mid], sailShade(col, 0.7 - i * 0.25), 'rgba(80,60,40,0.18)');
  if (tear > 0.1) polyItem(items, cam, [mid, P(cxp + 0.7, cyp + 0.5, czp), P(cxp, cyp - 0.7, czp + 0.4)], 'rgba(20,14,10,0.8)');
  if (mark && fill > 0) {
    const ys = pts.map((p) => p[1]);
    const r = (Math.max(...ys) - Math.min(...ys)) * 0.14;
    const ring = (rad, k) => {
      const out = [];
      for (let a = 0; a < 10; a++) {
        const t = (a / 10) * Math.PI * 2;
        out.push(P(cxp + bx * k + Math.sin(boom) * Math.cos(t) * rad, cyp + Math.sin(t) * rad, czp + bz * k - Math.cos(boom) * Math.cos(t) * rad));
      }
      return out;
    };
    polyItem(items, cam, ring(r, 1.04), mark);
    polyItem(items, cam, ring(r * 0.45, 1.06), '#2a1610');
  }
}

function islandFaces(isl, cam, sky, v, items) {
  const d = dist(isl.x, isl.z, cam.x, cam.z);
  if (d > 2600 || d < isl.r * 1.2 + 30) return;
  const n = 18;
  const shore = [];
  const top = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const r = isl.r * (0.85 + 0.25 * hash2(isl.seed, k));
    shore.push([isl.x + Math.sin(a) * r, isl.z + Math.cos(a) * r]);
    top.push([isl.x + Math.sin(a) * r * 0.62, isl.z + Math.cos(a) * r * 0.62]);
  }
  const sand = v.weather === 'night' ? '#4d4a44' : '#e3cf9a';
  const green = v.weather === 'night' ? '#1c2a22' : v.weather === 'dusk' ? '#5a6a3c' : '#4f7a45';
  polyItem(items, cam, shore.map(([x, z]) => toCam(cam, x, 0.3, z)), sand, 'rgba(60,40,20,0.4)');
  for (let k = 0; k < n; k++) {
    const a = shore[k];
    const b = shore[(k + 1) % n];
    const ta = top[k];
    const tb = top[(k + 1) % n];
    const lit = 0.65 + 0.35 * Math.cos((k / n) * Math.PI * 2 - 1);
    const pts = [toCam(cam, a[0], 0.3, a[1]), toCam(cam, b[0], 0.3, b[1]), toCam(cam, tb[0], isl.h, tb[1]), toCam(cam, ta[0], isl.h, ta[1])];
    polyItem(items, cam, pts, shade(v.weather === 'night' ? '#263428' : '#6f8a4e', lit));
  }
  polyItem(items, cam, top.map(([x, z]) => toCam(cam, x, isl.h, z)), green);
  if (isl.lantern) {
    const base = toCam(cam, isl.x, isl.h, isl.z);
    const tip = toCam(cam, isl.x, isl.h + 16, isl.z);
    if (base[2] > 2) {
      const sx = cam.cx + (cam.f * base[0]) / base[2];
      const sy0 = cam.hy - (cam.f * base[1]) / base[2];
      const sy1 = cam.hy - (cam.f * tip[1]) / tip[2];
      const w = Math.max(2, (cam.f * 2.4) / base[2]);
      const glow = v.weather !== 'clear';
      items.push({ d: base[2] - isl.r * 0.3, draw(ctx) {
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = k % 2 ? '#c8352a' : '#f4ecdc';
          ctx.fillRect(sx - w / 2, sy0 + ((sy1 - sy0) * k) / 4, w, (sy1 - sy0) / 4);
        }
        const r = w * (glow ? 5 : 2.2);
        const g = ctx.createRadialGradient(sx, sy1, 0, sx, sy1, r);
        g.addColorStop(0, 'rgba(255,235,150,1)');
        g.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - r, sy1 - r, r * 2, r * 2);
      } });
    }
  }
}

function effectItems(cam, v, items) {
  for (const f of v.fx) {
    if (f.age < 0) continue;
    const c = toCam(cam, f.x, f.y, f.z);
    if (c[2] < 2) continue;
    const sx = cam.cx + (cam.f * c[0]) / c[2];
    const sy = cam.hy - (cam.f * c[1]) / c[2];
    const k = f.age / f.life;
    if (f.kind === 'smoke') {
      const r = (cam.f * f.size * (0.6 + k * 1.6)) / c[2];
      items.push({ d: c[2], draw(ctx) {
        ctx.fillStyle = f.dark ? `rgba(40,36,34,${0.55 * (1 - k)})` : `rgba(236,232,222,${0.75 * (1 - k)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      } });
    } else if (f.kind === 'flash') {
      const r = (cam.f * f.size * (1.2 - k)) / c[2];
      items.push({ d: c[2] - 0.5, draw(ctx) {
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2);
        g.addColorStop(0, 'rgba(255,250,210,1)');
        g.addColorStop(0.4, 'rgba(255,170,60,0.9)');
        g.addColorStop(1, 'rgba(255,90,20,0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - r * 2, sy - r * 2, r * 4, r * 4);
      } });
    } else if (f.kind === 'splash') {
      const h = (cam.f * f.size * 3.2 * Math.sin(Math.min(1, k * 1.4) * Math.PI)) / c[2];
      const w = (cam.f * f.size * 0.6) / c[2];
      items.push({ d: c[2], draw(ctx) {
        ctx.fillStyle = `rgba(250,252,255,${0.85 * (1 - k)})`;
        ctx.beginPath();
        ctx.moveTo(sx - w, sy);
        ctx.quadraticCurveTo(sx, sy - h * 2, sx + w, sy);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - k)})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, w * (1 + k * 3), w * 0.3 * (1 + k * 3), 0, 0, Math.PI * 2);
        ctx.stroke();
      } });
    } else if (f.kind === 'splinter') {
      const r = Math.max(1, (cam.f * f.size) / c[2]);
      items.push({ d: c[2], draw(ctx) {
        ctx.fillStyle = '#5a3b22';
        ctx.fillRect(sx - r, sy - r * 0.4, r * 2, r * 0.8);
      } });
    } else if (f.kind === 'text') {
      items.push({ d: 0, draw(ctx) {
        ctx.font = 'bold 18px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(20,10,5,${1 - k})`;
        ctx.fillText(f.text, sx + 1, sy - k * 30 + 1);
        ctx.fillStyle = `rgba(255,214,120,${1 - k})`;
        ctx.fillText(f.text, sx, sy - k * 30);
      } });
    } else if (f.kind === 'bolt') {
      items.push({ d: 9999, draw(ctx) {
        ctx.strokeStyle = `rgba(235,240,255,${1 - k})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        let x = sx;
        let y = 0;
        ctx.moveTo(x, y);
        for (let i = 1; i <= 8; i++) {
          x += (hash2(f.seed, i) - 0.5) * 60;
          y = (cam.hy * i) / 8;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      } });
    }
  }
  for (const b of v.balls) {
    if (b.delay > 0) continue;
    const c = toCam(cam, b.x, b.y, b.z);
    if (c[2] < 12) continue;
    const sx = cam.cx + (cam.f * c[0]) / c[2];
    const sy = cam.hy - (cam.f * c[1]) / c[2];
    const r = clamp((cam.f * 0.6) / c[2], 2, 6);
    let tail = null;
    for (let k = b.trail.length - 1; k >= 0; k--) {
      const q = project(cam, b.trail[k].x, b.trail[k].y, b.trail[k].z);
      if (!q || q.d < 12) break;
      tail = q;
    }
    items.push({ d: c[2], draw(ctx) {
      if (tail) {
        ctx.strokeStyle = 'rgba(255,236,200,0.8)';
        ctx.lineWidth = Math.min(3, r);
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      ctx.fillStyle = '#16110e';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    } });
  }
}

function drawWeather(ctx, cam, sky, v) {
  if (v.weather === 'storm') {
    ctx.fillStyle = 'rgba(10,16,24,0.18)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.strokeStyle = 'rgba(205,220,232,0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 340; i++) {
      const x = (hash2(i, 41) * STAGE_W + v.time * 900 * (0.8 + hash2(i, 42) * 0.4)) % (STAGE_W + 100) - 50;
      const y = (hash2(i, 43) * STAGE_H + v.time * 1300) % STAGE_H;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 9, y + 26);
    }
    ctx.stroke();
    if (v.lightning > 0) {
      ctx.fillStyle = `rgba(230,236,255,${v.lightning * 0.35})`;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }
  }
  if (v.weather === 'fog') {
    const g = ctx.createLinearGradient(0, cam.hy - 120, 0, STAGE_H);
    g.addColorStop(0, 'rgba(216,219,211,0.95)');
    g.addColorStop(0.35, 'rgba(216,219,211,0.55)');
    g.addColorStop(1, 'rgba(216,219,211,0.1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, cam.hy - 120, STAGE_W, STAGE_H);
  }
  if (v.weather === 'night') {
    const g = ctx.createRadialGradient(STAGE_W / 2, STAGE_H * 0.6, 200, STAGE_W / 2, STAGE_H * 0.6, 700);
    g.addColorStop(0, 'rgba(0,0,10,0)');
    g.addColorStop(1, 'rgba(0,0,10,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  }
}

export function drawShipCard(ctx, x, y, w, h, clsKey, factionKey, classes, factions, t = 0, weather = 'clear') {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const sky = SKIES[weather];
  const cam = { x: 0, y: 0, z: 0, yaw: 0, f: w * 0.9, cx: x + w / 2, hy: y + h * 0.42, fx: 0, fz: 1, rx: 1, rz: 0 };
  const cls = classes[clsKey];
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, sky.mid);
  g.addColorStop(0.42, sky.hor);
  g.addColorStop(0.43, sky.sea0);
  g.addColorStop(1, sky.sea1);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const radius = cls.length * 1.25 + 14;
  cam.yaw = 0.35;
  orient(cam);
  cam.x = -cam.fx * radius;
  cam.z = -cam.fz * radius;
  cam.y = cls.masts[0].h * 0.42;
  const ship = { cls, side: factions[factionKey], x: 0, z: 0, heading: Math.PI / 2 + 0.25, heel: -0.05, sail: 2, sailEff: 0.9, sailDamage: 0, flash: 0, id: 3, struck: false, captured: false, sunk: false, sinkT: 0 };
  const v = { time: t, weather, wind: { from: Math.PI * 1.2 }, fx: [], balls: [] };
  const items = [];
  shipFaces(ship, cam, v, sky, items);
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw(ctx);
  ctx.restore();
}
