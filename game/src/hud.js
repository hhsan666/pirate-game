// The captain's instruments at sea: wind and helm gauge, the enemy captain's state, a tactical chart that
// replays the deciding broadside, the crew and cargo panel, three orders with their odds and risks,
// labels for your ship and for every enemy sail on the horizon, and the big words of a broadside.
import { clamp, dist, bearing, angleDiff, compassPoint } from './rng.js';
import { CAPTAIN_STATES } from './fleet.js';
import { SAIL_PLAN } from './sailing.js';
import { hitChance, inArc, cannonArc, SHOT_TYPES } from './gunnery.js';
import { drawPortrait, moraleWord } from './crew.js';
import { GOODS, CONTRACTS } from './campaign.js';
import { project, STAGE_W, STAGE_H } from './sea-view.js';
import { tacticalOptions, bestSide, visibleRange, describeMoment } from './voyage.js';

const INK = '#2a1c10';
const PAPER = 'rgba(244,230,196,0.93)';
const GOLD = '#f2c14e';
const EMBER = '#e2732d';

export function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#6b4a24';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = 'rgba(107,74,36,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  if (title) {
    ctx.fillStyle = '#3b2412';
    ctx.fillRect(x, y, w, 20);
    ctx.fillStyle = '#f6e2b3';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 8, y + 14.5);
  }
}

export function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(40,25,12,0.25)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(40,25,12,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (label) {
    ctx.fillStyle = INK;
    ctx.font = 'bold 10px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 3);
  }
}

export function text(ctx, s, x, y, size = 12, color = INK, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

export function outlined(ctx, s, x, y, size, color, align = 'center') {
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(25,12,4,0.9)';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** Every instrument, drawn over the sea view; in deck view (H) only a thin strip and three cards explaining the moment. */
export function drawVoyageHud(ctx, cam, v) {
  if (v.deckView) return drawDeckView(ctx, cam, v);
  const shipBox = playerScreenBox(cam, v.player);
  drawSailTags(ctx, cam, v, shipBox);
  drawPlayerLabel(ctx, cam, v, shipBox);
  drawTopBar(ctx, v);
  drawWindGauge(ctx, v, 10, 48);
  drawEnemyCaptain(ctx, v, 10, 206);
  drawTacticalChart(ctx, v, 10, 400, 204, 150);
  drawCrewCargo(ctx, v, 812, 48, 202, 506);
  drawOrders(ctx, v);
  drawBanners(ctx, v, shipBox);
  if (v.boarding) drawBoarding(ctx, v);
}

/** Deck view: the scene fills the screen; a thin strip on top and three cards below say what is happening. */
function drawDeckView(ctx, cam, v) {
  const box = playerScreenBox(cam, v.player);
  drawSailTags(ctx, cam, v, box, 14, 1010);
  drawPlayerLabel(ctx, cam, v, box, 500);
  ctx.fillStyle = 'rgba(20,12,6,0.74)';
  ctx.fillRect(0, 0, STAGE_W, 30);
  ctx.fillStyle = EMBER;
  ctx.fillRect(0, 30, STAGE_W, 2);
  const idx = CONTRACTS.indexOf(v.contract) + 1;
  text(ctx, `CONTRACT ${idx}/${CONTRACTS.length} · ${v.contract.name.toUpperCase()}`, 12, 20, 13, '#fbe9c4');
  text(ctx, v.objective, STAGE_W / 2, 20, 14, GOLD, 'center');
  text(ctx, `${v.weather.toUpperCase()} · WIND ${Math.round(v.wind.knots)} KN ${compassPoint(v.wind.from)} · H: INSTRUMENTS`, STAGE_W - 12, 20, 12, '#d9b77a', 'right');
  drawBanners(ctx, v, box);
  const cards = describeMoment(v);
  const colors = ['#1f6f8b', '#a3261c', '#4f6a2f'];
  const heads = ['SEAMANSHIP', 'GUNNERY', 'CREW & CARGO'];
  cards.forEach((c, i) => {
    const x = 10 + i * 338;
    const y = 530;
    const w = 328;
    const h = 102;
    ctx.fillStyle = 'rgba(244,230,196,0.95)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colors[i];
    ctx.fillRect(x, y, w, 36);
    ctx.strokeStyle = '#3b2412';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    text(ctx, heads[i], x + 10, y + 12, 9, '#f6e2b3');
    ctx.font = 'bold 17px Georgia, serif';
    const fit = Math.min(1, (w - 20) / ctx.measureText(c.title).width);
    text(ctx, c.title, x + 10, y + 31, Math.floor(17 * fit), '#fff8e6');
    let ty = y + 54;
    if (c.portraits) {
      v.campaign.crew.officers.forEach((o, k) => drawPortrait(ctx, x + 8 + k * 36, y + 40, 32, o));
      ty = y + 92;
      text(ctx, c.lines[0], x + w - 10, ty, 12, INK, 'right', 'normal');
      return;
    }
    for (const line of c.lines) ty = wrapText(ctx, line, x + 10, ty, w - 20, 16, 13) + 17;
  });
}

function wrapText(ctx, s, x, y, w, lh, size) {
  ctx.font = `${size}px Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  let line = '';
  for (const word of s.split(' ')) {
    if (line && ctx.measureText(line + word).width > w) {
      ctx.fillText(line, x, y);
      y += lh;
      line = '';
    }
    line += `${word} `;
  }
  ctx.fillText(line, x, y);
  return y;
}

function playerScreenBox(cam, p) {
  const pts = [];
  const L = p.cls.length / 2;
  const top = p.cls.masts.reduce((a, m) => Math.max(a, m.h), 0) + 2;
  for (const [lz, y] of [[L * 1.3, 2], [-L, 0], [0, top], [L * 0.6, top * 0.7], [-L * 0.7, top * 0.7]]) {
    for (const lx of [-p.cls.beam * 0.6, p.cls.beam * 0.6]) {
      const q = project(cam, p.x + lx * Math.cos(p.heading) + lz * Math.sin(p.heading), y, p.z - lx * Math.sin(p.heading) + lz * Math.cos(p.heading));
      if (q) pts.push(q);
    }
  }
  if (!pts.length) return null;
  return { x0: Math.min(...pts.map((q) => q.x)), x1: Math.max(...pts.map((q) => q.x)), y0: Math.min(...pts.map((q) => q.y)), y1: Math.max(...pts.map((q) => q.y)) };
}

const overlaps = (b, x, y, w, h) => b && x < b.x1 && x + w > b.x0 && y < b.y1 && y + h > b.y0;
const overShip = (cam, x, y, w, h) => (cam.playerParts ?? []).some((b) => overlaps(b, x - 4, y - 4, w + 8, h + 8));

function drawSailTags(ctx, cam, v, box, left = 230, right = 800) {
  const p = v.player;
  for (const s of v.ships) {
    if (s === p || s.sunk || s.captured) continue;
    const d = dist(p.x, p.z, s.x, s.z);
    if (d > visibleRange(v)) continue;
    const top = s.cls.masts.reduce((a, m) => Math.max(a, m.h), 0);
    const q = project(cam, s.x, top + 4, s.z);
    if (!q || q.x < left || q.x > right || q.y < 50) continue;
    const isTarget = s === v.target;
    const far = d > 300;
    const label = s.struck ? 'STRUCK · BOARD HER' : far ? 'ENEMY SAIL ON THE HORIZON' : `ENEMY SAIL · ${s.temper === 'merchant' ? 'MERCHANT' : s.cls.name.toUpperCase()}`;
    const sub = `“${s.name}” · ${s.cls.name} · ${Math.round(d)} yd`;
    ctx.font = 'bold 12px Georgia, serif';
    const w = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 14;
    // above the sail if that is clear of your ship, else beside it, else above your mastheads
    const spots = [[q.x - w / 2, q.y - 40], [q.x + 16, q.y - 34], [q.x - w - 16, q.y - 34], [q.x + 60, q.y - 80], [q.x - w / 2, q.y - 100], [q.x + 110, q.y + 10], [right - w, q.y - 60], [q.x - w / 2, (box ? box.y0 : q.y) - 40]];
    let x = 0;
    let y = 0;
    let found = false;
    for (const [sx, sy] of spots) {
      x = clamp(sx, left - 4, right + 6 - w);
      y = clamp(sy, 48, 520);
      const underBanner = v.banners.length > 0 && y < 112;
      if (!overShip(cam, x, y, w, 34) && !underBanner) {
        found = true;
        break;
      }
    }
    if (!found) continue;
    ctx.fillStyle = isTarget ? 'rgba(130,18,14,0.92)' : 'rgba(30,20,12,0.85)';
    ctx.fillRect(x, y, w, 32);
    ctx.strokeStyle = isTarget ? '#ffb199' : 'rgba(246,226,179,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, 32);
    text(ctx, label, x + 7, y + 14, 12, '#ffe6b0');
    text(ctx, sub, x + 7, y + 27, 11, '#fff3d6', 'left', 'normal');
    ctx.strokeStyle = isTarget ? '#ff9a7a' : 'rgba(246,226,179,0.8)';
    ctx.beginPath();
    ctx.moveTo(q.x, y + 30);
    ctx.lineTo(q.x, q.y - 2);
    ctx.stroke();
    if (s.target && !s.struck) text(ctx, '★ MARKED PRIZE', x + w / 2, y - 5, 11, GOLD, 'center');
  }
}

function drawPlayerLabel(ctx, cam, v, box, maxY = 548) {
  if (!box) return;
  const p = v.player;
  const x = clamp((box.x0 + box.x1) / 2, 300, 720);
  const y = Math.min(box.y1 + 14, maxY);
  const label = `YOUR SHIP · ${p.name.toUpperCase()} · ${p.cls.name.toUpperCase()}, ${p.cls.guns * 2} GUNS`;
  ctx.font = 'bold 12px Georgia, serif';
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = 'rgba(28,18,10,0.78)';
  ctx.fillRect(x - w / 2, y, w, 19);
  ctx.strokeStyle = EMBER;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - w / 2, y, w, 19);
  text(ctx, label, x, y + 13.5, 12, '#ffd9a0', 'center');
}

function drawTopBar(ctx, v) {
  ctx.fillStyle = 'rgba(28,18,10,0.86)';
  ctx.fillRect(0, 0, STAGE_W, 40);
  ctx.fillStyle = EMBER;
  ctx.fillRect(0, 40, STAGE_W, 2);
  const idx = CONTRACTS.indexOf(v.contract) + 1;
  text(ctx, `CONTRACT ${idx}/${CONTRACTS.length}`, 12, 16, 11, '#d9b77a');
  text(ctx, v.contract.name.toUpperCase(), 12, 33, 16, '#fbe9c4');
  text(ctx, 'OBJECTIVE', STAGE_W / 2, 15, 10, '#d9b77a', 'center');
  text(ctx, v.objective, STAGE_W / 2, 33, 17, GOLD, 'center');
  const w = v.weather.toUpperCase();
  text(ctx, `${w} · WIND ${Math.round(v.wind.knots)} KN FROM ${compassPoint(v.wind.from)}`, STAGE_W - 12, 16, 11, '#d9b77a', 'right');
  text(ctx, `${Math.floor(v.time / 60)}:${String(Math.floor(v.time % 60)).padStart(2, '0')} AT SEA · DAY ${v.campaign.day}`, STAGE_W - 12, 33, 13, '#fbe9c4', 'right');
}

function drawWindGauge(ctx, v, x, y) {
  const p = v.player;
  panel(ctx, x, y, 204, 150, 'WIND & HELM');
  const cx = x + 62;
  const cy = y + 86;
  const r = 50;
  ctx.fillStyle = '#efe0bb';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // point-of-sail sectors around the hull, fixed to the ship
  const sectors = [[0, 32, 'rgba(180,40,30,0.35)'], [32, 66, 'rgba(230,170,60,0.35)'], [66, 152, 'rgba(60,150,80,0.35)'], [152, 180, 'rgba(230,190,80,0.3)']];
  for (const sgn of [-1, 1]) {
    for (const [a0, a1, col] of sectors) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const w0 = v.wind.from + (sgn * a0 * Math.PI) / 180;
      const w1 = v.wind.from + (sgn * a1 * Math.PI) / 180;
      ctx.arc(cx, cy, r - 4, Math.min(w0, w1) - Math.PI / 2, Math.max(w0, w1) - Math.PI / 2);
      ctx.fill();
    }
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const l = k % 4 === 0 ? 9 : 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
    ctx.lineTo(cx + Math.sin(a) * (r - l), cy - Math.cos(a) * (r - l));
    ctx.stroke();
  }
  text(ctx, 'N', cx, cy - r + 19, 11, INK, 'center');
  // wind arrow blowing in from its quarter
  const wx = Math.sin(v.wind.from);
  const wy = -Math.cos(v.wind.from);
  ctx.strokeStyle = '#1f6f8b';
  ctx.fillStyle = '#1f6f8b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx + wx * (r + 10), cy + wy * (r + 10));
  ctx.lineTo(cx + wx * 16, cy + wy * 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + wx * 10, cy + wy * 10);
  ctx.lineTo(cx + wx * 20 - wy * 6, cy + wy * 20 + wx * 6);
  ctx.lineTo(cx + wx * 20 + wy * 6, cy + wy * 20 - wx * 6);
  ctx.fill();
  // the ship's heading
  const hx = Math.sin(p.heading);
  const hy = -Math.cos(p.heading);
  ctx.fillStyle = EMBER;
  ctx.beginPath();
  ctx.moveTo(cx + hx * 34, cy + hy * 34);
  ctx.lineTo(cx - hx * 14 - hy * 7, cy - hy * 14 + hx * 7);
  ctx.lineTo(cx - hx * 14 + hy * 7, cy - hy * 14 - hx * 7);
  ctx.fill();
  const tx = x + 122;
  text(ctx, `${(p.speed * 0.62).toFixed(1)}`, tx, y + 50, 22, INK);
  text(ctx, 'KNOTS', tx + 2, y + 62, 9, '#6b4a24');
  text(ctx, p.pointOfSail?.name ?? '', tx, y + 82, 11, p.offWind < 32 ? '#a3261c' : '#245a32');
  text(ctx, `${Math.round((p.sailEff ?? 0) * 100)}% of wind`, tx, y + 96, 10, INK, 'left', 'normal');
  text(ctx, SAIL_PLAN[p.sail].name, tx, y + 114, 11, '#7a3e12');
  text(ctx, `W/S sails`, tx, y + 128, 9, '#6b4a24', 'left', 'normal');
  text(ctx, `HDG ${compassPoint(p.heading)}`, tx, y + 141, 10, INK);
}

function drawEnemyCaptain(ctx, v, x, y) {
  const t = v.target;
  panel(ctx, x, y, 204, 188, 'ENEMY CAPTAIN · TAB');
  if (!t) {
    text(ctx, 'No sail in sight', x + 12, y + 44, 12, INK, 'left', 'normal');
    return;
  }
  text(ctx, `${t.side.name}`, x + 10, y + 36, 10, '#6b4a24');
  text(ctx, `${t.cls.name} “${t.name}”`, x + 10, y + 51, 12, INK);
  bar(ctx, x + 10, y + 64, 88, 7, t.hull / t.maxHull, '#b3412e', 'HULL');
  bar(ctx, x + 106, y + 64, 88, 7, 1 - t.sailDamage, '#c9a44e', 'SAILS');
  bar(ctx, x + 10, y + 86, 88, 7, t.crew / t.maxCrew, '#3f7a8c', `CREW ${t.crew}`);
  text(ctx, `${t.cls.guns * 2} GUNS`, x + 106, y + 93, 11, INK);
  CAPTAIN_STATES.forEach((s, i) => {
    const cx = x + 10 + (i % 2) * 94;
    const cy = y + 104 + Math.floor(i / 2) * 22;
    const on = t.state === s;
    ctx.fillStyle = on ? (s === 'STRUCK' ? '#e7dcc0' : '#a3261c') : 'rgba(60,40,20,0.12)';
    ctx.fillRect(cx, cy, 88, 18);
    if (on) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx, cy, 88, 18);
    }
    text(ctx, `${on ? '▶ ' : ''}${s}`, cx + 6, cy + 13, 11, on ? (s === 'STRUCK' ? INK : '#fff3d6') : 'rgba(42,28,16,0.55)');
  });
  const side = angleDiff(bearing(t.x, t.z, v.player.x, v.player.z), t.heading) >= 0 ? 'starboard' : 'port';
  const danger = t.struck ? 0 : Math.round(hitChance(t, side, v.player, v) * 100);
  text(ctx, danger ? `⚠ YOU ARE IN HER ARC · ${danger}%` : '✓ OUTSIDE HER GUNS', x + 10, y + 180, 11, danger ? '#a3261c' : '#245a32');
}

function drawTacticalChart(ctx, v, x, y, w, h) {
  const rp = v.replay && v.time - (v.replayShownAt ?? -99) < 0 ? null : v.replay;
  const replaying = rp && v.lastBroadside && v.time - v.lastBroadside.t < 7;
  panel(ctx, x, y, w, h, replaying ? `REPLAY · ${rp.label}` : 'TACTICAL CHART');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 22, w - 8, h - 26);
  ctx.clip();
  ctx.fillStyle = '#cfe0d6';
  ctx.fillRect(x + 4, y + 22, w - 8, h - 26);
  const p = v.player;
  const scale = (w - 8) / 900;
  const ox = x + w / 2;
  const oy = y + 22 + (h - 26) / 2;
  let frame = null;
  if (replaying) frame = rp.frames[Math.floor((v.time * 10) % rp.frames.length)];
  const center = frame ? frame.ships.find((s) => s.id === rp.playerId) ?? p : p;
  const map = (wx, wz) => [ox + (wx - center.x) * scale, oy - (wz - center.z) * scale];
  ctx.strokeStyle = 'rgba(42,28,16,0.18)';
  ctx.lineWidth = 1;
  for (let g = -1200; g <= 1200; g += 150) {
    const [gx] = map(Math.round(center.x / 150) * 150 + g, 0);
    const [, gy] = map(0, Math.round(center.z / 150) * 150 + g);
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }
  for (const isl of v.islands) {
    const [ix, iy] = map(isl.x, isl.z);
    ctx.fillStyle = '#c9b27a';
    ctx.beginPath();
    ctx.arc(ix, iy, isl.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(42,28,16,0.5)';
    ctx.beginPath();
    ctx.arc(ix, iy, (isl.r + 45) * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (v.buoy) {
    const [bx, by] = map(v.buoy.x, v.buoy.z);
    ctx.fillStyle = '#d23b2a';
    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!frame) {
    for (const side of ['port', 'starboard']) {
      const arc = cannonArc(p, side);
      const [px, py] = map(p.x, p.z);
      ctx.fillStyle = p.reload[side] <= 0 ? 'rgba(226,115,45,0.35)' : 'rgba(120,120,120,0.2)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, arc.range * scale, arc.center - arc.half - Math.PI / 2, arc.center + arc.half - Math.PI / 2);
      ctx.closePath();
      ctx.fill();
    }
  }
  const ships = frame ? frame.ships : v.ships.map((s) => ({ id: s.id, x: s.x, z: s.z, h: s.heading, len: s.cls.length, f: s.faction, sunk: s.sunk, struck: s.struck }));
  for (const s of ships) {
    const [sx, sy] = map(s.x, s.z);
    const col = s.f === 'player' ? EMBER : s.f === 'brinewick' ? '#8a6a3a' : s.f === 'tithe' ? '#e9e2d0' : '#9c2f2f';
    hullGlyph(ctx, sx, sy, s.h, Math.max(5, s.len * scale * 1.6), s.sunk ? 'rgba(60,60,60,0.5)' : col);
    if (v.target && s.id === v.target.id && !frame) {
      ctx.strokeStyle = '#a3261c';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx - 8, sy - 8, 16, 16);
    }
  }
  if (frame) {
    ctx.fillStyle = '#16110e';
    for (const b of frame.balls) {
      const [bx, by] = map(b.x, b.z);
      ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
    }
    text(ctx, `▶ ${Math.floor(((v.time * 10) % rp.frames.length) / 10)}.${Math.floor((v.time * 10) % 10)}s`, x + w - 10, y + h - 8, 10, '#a3261c', 'right');
  }
  ctx.restore();
}

function hullGlyph(ctx, x, y, h, len, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(h);
  ctx.fillStyle = col;
  ctx.strokeStyle = 'rgba(20,12,6,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -len / 2);
  ctx.quadraticCurveTo(len * 0.25, 0, len * 0.16, len / 2);
  ctx.lineTo(-len * 0.16, len / 2);
  ctx.quadraticCurveTo(-len * 0.25, 0, 0, -len / 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCrewCargo(ctx, v, x, y, w, h) {
  const c = v.campaign;
  const p = v.player;
  panel(ctx, x, y, w, h, 'CREW & CARGO');
  c.crew.officers.forEach((o, i) => {
    const oy = y + 26 + i * 41;
    drawPortrait(ctx, x + 8, oy, 36, o);
    text(ctx, o.name, x + 50, oy + 12, 12, INK);
    text(ctx, o.role.toUpperCase(), x + 50, oy + 24, 9, '#6b4a24');
    if (o.wound >= 1) text(ctx, o.wound >= 2 ? 'DOWN' : 'WOUNDED', x + w - 10, oy + 24, 10, '#a3261c', 'right');
    bar(ctx, x + 50, oy + 29, w - 62, 5, o.morale / 100, o.morale > 55 ? '#4f8a4a' : o.morale > 30 ? '#c9a44e' : '#b3412e');
  });
  const my = y + 278;
  ctx.fillStyle = 'rgba(60,40,20,0.12)';
  ctx.fillRect(x + 6, my, w - 12, 34);
  text(ctx, `HANDS ${p.crew}/${p.maxCrew}`, x + 12, my + 14, 12, INK);
  text(ctx, `MORALE ${moraleWord(v.morale)}`, x + 12, my + 28, 11, v.morale > 55 ? '#245a32' : '#a3261c');
  text(ctx, `HULL ${Math.round((p.hull / p.maxHull) * 100)}%`, x + w - 10, my + 14, 12, p.hull / p.maxHull > 0.5 ? INK : '#a3261c', 'right');
  text(ctx, `SAILS ${Math.round((1 - p.sailDamage) * 100)}%`, x + w - 10, my + 28, 11, INK, 'right');
  text(ctx, 'IN THE HOLD', x + 10, my + 52, 11, '#6b4a24');
  const items = Object.entries(p.cargo).filter(([, q]) => q > 0);
  items.slice(0, 5).forEach(([g, q], i) => {
    const gy = my + 68 + i * 16;
    goodIcon(ctx, x + 12, gy - 9, g);
    text(ctx, GOODS[g].name, x + 26, gy, 11, INK, 'left', 'normal');
    text(ctx, `${q} ${GOODS[g].unit}`, x + w - 10, gy, 11, INK, 'right');
  });
  const load = clamp(p.cargoLoad, 0, 1.3);
  bar(ctx, x + 10, my + 158, w - 20, 7, load, load > 0.8 ? '#b3412e' : '#8a6a3a', `HOLD ${Math.round(load * 100)}% · −${Math.round(load * 32)}% SPEED`);
  const plunder = Object.values(v.loot).reduce((a, b) => a + b, 0);
  ctx.fillStyle = '#3b2412';
  ctx.fillRect(x + 6, my + 172, w - 12, 46);
  text(ctx, 'PLUNDER THIS VOYAGE', x + 12, my + 187, 10, '#d9b77a');
  text(ctx, `${plunder} loads · ${v.coin} gold`, x + 12, my + 207, 14, GOLD);
}

export function goodIcon(ctx, x, y, g) {
  const col = { salt: '#e8e4da', oil: '#c48a2a', glass: '#7fc4c0', clove: '#6b3a22', silk: '#c45a8a', powder: '#2b2b2b', timber: '#8a5a2a', tea: '#5a6a2a' }[g] ?? '#888';
  ctx.fillStyle = col;
  ctx.fillRect(x, y, 10, 10);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, 9, 9);
}

function drawOrders(ctx, v) {
  const opts = tacticalOptions(v);
  const y = 572;
  ctx.fillStyle = 'rgba(28,18,10,0.82)';
  ctx.fillRect(0, y - 8, STAGE_W, STAGE_H - y + 8);
  ctx.fillStyle = EMBER;
  ctx.fillRect(0, y - 10, STAGE_W, 2);
  text(ctx, 'ORDERS', 14, y + 14, 11, '#d9b77a');
  text(ctx, `SHOT: ${SHOT_TYPES[v.shot].name}`, 14, y + 30, 11, '#fbe9c4');
  text(ctx, 'A/D helm · Q/E fire', 14, y + 46, 10, '#cdb58a', 'left', 'normal');
  text(ctx, 'C camera · Esc pause', 14, y + 60, 10, '#cdb58a', 'left', 'normal');
  const levels = ['#4f8a4a', '#c98a2a', '#b3412e'];
  opts.forEach((o, i) => {
    const x = 168 + i * 232;
    ctx.fillStyle = 'rgba(244,230,196,0.95)';
    ctx.fillRect(x, y, 224, 58);
    ctx.fillStyle = levels[o.level];
    ctx.fillRect(x, y, 6, 58);
    ctx.fillStyle = '#3b2412';
    ctx.fillRect(x + 12, y + 8, 22, 22);
    text(ctx, o.key, x + 23, y + 25, 15, GOLD, 'center');
    text(ctx, o.name, x + 42, y + 21, 12, INK);
    text(ctx, o.odds, x + 42, y + 38, 12, '#245a32');
    ctx.fillStyle = levels[o.level];
    ctx.font = 'bold 10px Georgia, serif';
    const rw = ctx.measureText(o.risk).width + 10;
    ctx.fillRect(x + 42, y + 43, rw, 13);
    text(ctx, o.risk, x + 47, y + 53, 10, '#fff7e6');
  });
  const p = v.player;
  ['port', 'starboard'].forEach((side, i) => {
    const x = 870 + i * 74;
    const ready = p.reload[side] <= 0;
    ctx.fillStyle = ready ? '#e2732d' : '#5a4a3a';
    ctx.fillRect(x, y, 66, 58);
    text(ctx, side === 'port' ? 'Q PORT' : 'E STBD', x + 33, y + 18, 11, '#fff3d6', 'center');
    text(ctx, ready ? 'READY' : `${p.reload[side].toFixed(1)}s`, x + 33, y + 38, 14, '#fff3d6', 'center');
    if (v.target && inArc(p, side, v.target)) text(ctx, `${Math.round(hitChance(p, side, v.target, v) * 100)}%`, x + 33, y + 53, 11, GOLD, 'center');
  });
}

function drawBanners(ctx, v, box) {
  const b = v.banners[v.banners.length - 1];
  if (!b) return;
  const k = b.t;
  const pop = k < 0.25 ? 0.6 + (k / 0.25) * 0.5 : k < 0.4 ? 1.1 - ((k - 0.25) / 0.15) * 0.1 : 1;
  const alpha = k > 2.6 ? 1 - (k - 2.6) / 0.6 : 1;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  let cx = 518;
  let size = 50;
  if (box && box.y0 < 132) {
    cx = 676;
    size = 40;
  }
  ctx.font = `bold ${size}px Georgia, serif`;
  const tw = ctx.measureText(b.text).width;
  const maxW = cx === 518 ? 560 : 270;
  const fit = Math.min(1, maxW / tw);
  ctx.translate(cx, v.deckView ? 74 : 92);
  ctx.scale(pop * fit, pop * fit);
  outlined(ctx, b.text, 0, 0, size, b.color);
  ctx.restore();
  if (b.sub) {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = 'bold 14px Georgia, serif';
    const sw = ctx.measureText(b.sub).width;
    const sx = cx === 518 ? cx : Math.min(cx, 806 - sw / 2);
    outlined(ctx, b.sub, sx, v.deckView ? 98 : 116, 14, '#fff3d6');
    ctx.restore();
  }
}

function drawBoarding(ctx, v) {
  const b = v.boarding;
  ctx.fillStyle = 'rgba(28,18,10,0.85)';
  ctx.fillRect(262, 470, 500, 74);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.strokeRect(262, 470, 500, 74);
  text(ctx, b.byPlayer ? `BOARDING ${b.enemy.name.toUpperCase()}` : 'REPEL BOARDERS!', 512, 494, 18, GOLD, 'center');
  text(ctx, `our ${v.player.crew} hands against their ${b.enemy.crew}${b.enemy.struck ? ' (struck, little fight left)' : ''}`, 512, 514, 12, '#fbe9c4', 'center', 'normal');
  bar(ctx, 292, 526, 440, 8, b.t / 2.4, GOLD);
}

/** Paused at sea: resume or give up the contract. */
export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,6,2,0.6)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  panel(ctx, 312, 200, 400, 200, 'PAUSED');
  text(ctx, 'Esc  resume the voyage', 512, 268, 18, INK, 'center');
  text(ctx, 'X  abandon the contract', 512, 304, 18, '#a3261c', 'center');
  text(ctx, 'M  music and sound on/off', 512, 340, 14, INK, 'center', 'normal');
}
