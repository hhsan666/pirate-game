// The screens between voyages: the title over a dusk sea, the campaign chart of ports and contracts,
// the shipyard and market in port, and the results of a voyage with its graphs, replay and next choice.
import { clamp, hash2 } from './rng.js';
import { CONTRACTS, PORTS, UPGRADES, GOODS, PLAYER_HULLS, SCALE, contractState, priceAt, cargoWeight, upgradeMods } from './campaign.js';
import { SHIP_CLASSES, FACTIONS } from './fleet.js';
import { drawPortrait, moraleWord, averageMorale } from './crew.js';
import { drawShipCard, STAGE_W, STAGE_H } from './sea-view.js';
import { panel, bar, text, outlined, goodIcon } from './hud.js';

const INK = '#2a1c10';
const GOLD = '#f2c14e';
const EMBER = '#e2732d';

function parchment(ctx) {
  const g = ctx.createRadialGradient(512, 320, 100, 512, 320, 700);
  g.addColorStop(0, '#f3e4c0');
  g.addColorStop(1, '#c9a46a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  ctx.fillStyle = 'rgba(90,60,20,0.06)';
  for (let i = 0; i < 260; i++) ctx.fillRect(hash2(i, 3) * STAGE_W, hash2(i, 4) * STAGE_H, 2 + hash2(i, 5) * 6, 1);
}

/** Title: the name over the living sea, the scale of the game, and how to begin. */
export function drawTitle(ctx, hasSave, t) {
  const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  g.addColorStop(0, 'rgba(10,8,20,0.55)');
  g.addColorStop(0.45, 'rgba(10,8,20,0)');
  g.addColorStop(1, 'rgba(10,8,20,0.65)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  outlined(ctx, 'LANTERNWAKE', 512, 112, 86, '#f7d48a');
  outlined(ctx, 'THE  INKED  SEA', 512, 152, 26, '#fbe9c4');
  text(ctx, 'Sail a living sea chart · trim to the wind · read the cannon arcs on the water', 512, 182, 15, '#fbe9c4', 'center', 'normal');
  const items = [`${SCALE.contracts} CONTRACTS`, `${SCALE.ports} PORTS`, `${SCALE.classes} SHIP CLASSES`, `${SCALE.upgrades} UPGRADES`, `${SCALE.goods} CARGO GOODS`, '6 NAMED OFFICERS'];
  items.forEach((s, i) => {
    const x = 92 + i * 140;
    ctx.fillStyle = 'rgba(28,18,10,0.75)';
    ctx.fillRect(x - 64, 500, 128, 30);
    ctx.strokeStyle = EMBER;
    ctx.strokeRect(x - 64, 500, 128, 30);
    text(ctx, s, x, 520, 12, GOLD, 'center');
  });
  const pulse = 0.75 + 0.25 * Math.sin(t * 3);
  ctx.globalAlpha = pulse;
  outlined(ctx, hasSave ? 'ENTER  continue the campaign      N  new campaign' : 'PRESS ENTER TO SET SAIL', 512, 578, 22, '#fff3d6');
  ctx.globalAlpha = 1;
  text(ctx, 'A/D helm · W/S sails · Q/E broadsides · 1 2 3 orders · Tab target · mouse on the chart', 512, 616, 13, '#e6d3ab', 'center', 'normal');
}

/** The campaign chart: ports, contracts linked by routes, the selected contract and the progress of the campaign. */
export function drawChart(ctx, c, ui, t) {
  parchment(ctx);
  // sea wash and ink grid
  ctx.fillStyle = 'rgba(70,130,140,0.18)';
  ctx.fillRect(16, 52, 680, 500);
  ctx.strokeStyle = 'rgba(42,28,16,0.18)';
  ctx.lineWidth = 1;
  for (let x = 16; x <= 696; x += 68) {
    ctx.beginPath();
    ctx.moveTo(x, 52);
    ctx.lineTo(x, 552);
    ctx.stroke();
  }
  for (let y = 52; y <= 552; y += 50) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(696, y);
    ctx.stroke();
  }
  for (let k = 0; k < 10; k++) text(ctx, `${(61 - k * 0.5).toFixed(1)}°W`, 20 + k * 68, 548, 9, 'rgba(42,28,16,0.55)', 'left', 'italic');
  // rhumb lines from the rose
  ctx.strokeStyle = 'rgba(42,28,16,0.12)';
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(110, 150);
    ctx.lineTo(110 + Math.sin(a) * 900, 150 - Math.cos(a) * 900);
    ctx.stroke();
  }
  compassRose(ctx, 110, 150, 52);
  // islands of the shoals
  for (let i = 0; i < 22; i++) {
    const x = 40 + hash2(i, 61) * 640;
    const y = 70 + hash2(i, 62) * 460;
    const r = 6 + hash2(i, 63) * 16;
    islet(ctx, x, y, r, i);
  }
  for (const p of PORTS) islet(ctx, p.x, p.y, 26, p.x);
  // routes
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  for (const k of CONTRACTS) {
    for (const r of k.requires) {
      const from = CONTRACTS.find((x) => x.id === r);
      ctx.strokeStyle = c.done[r] ? 'rgba(163,38,28,0.7)' : 'rgba(42,28,16,0.35)';
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + k.x) / 2 + 20, (from.y + k.y) / 2 - 20, k.x, k.y);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for (const p of PORTS) {
    ctx.fillStyle = '#3b2412';
    ctx.fillRect(p.x - 4, p.y - 14, 8, 14);
    ctx.fillStyle = '#e2732d';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 16, 4, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, p.name, p.x, p.y + 38, 12, INK, 'center');
    text(ctx, p.kind, p.x, p.y + 50, 9, '#6b4a24', 'center', 'italic');
  }
  // contract markers
  CONTRACTS.forEach((k, i) => {
    const st = contractState(k, c);
    const sel = ui.selected === k.id;
    const r = sel ? 17 : 14;
    ctx.fillStyle = st === 'done' ? '#c79a22' : st === 'open' ? '#a3261c' : 'rgba(90,70,50,0.45)';
    ctx.beginPath();
    ctx.arc(k.x, k.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = sel ? '#fff3d6' : '#2a1c10';
    ctx.lineWidth = sel ? 3 : 1.5;
    ctx.stroke();
    if (st === 'open' && !sel) {
      ctx.strokeStyle = `rgba(163,38,28,${0.5 + 0.5 * Math.sin(t * 4)})`;
      ctx.beginPath();
      ctx.arc(k.x, k.y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, st === 'done' ? '✓' : String(i + 1), k.x, k.y + 5, 13, '#fff3d6', 'center');
  });
  // cartouche
  ctx.fillStyle = 'rgba(244,230,196,0.92)';
  ctx.fillRect(420, 60, 268, 48);
  ctx.strokeStyle = '#6b4a24';
  ctx.lineWidth = 2;
  ctx.strokeRect(424, 64, 260, 40);
  text(ctx, 'THE LANTERNWAKE SHOALS', 554, 84, 15, INK, 'center');
  text(ctx, 'a chart of contracts, ports and prizes', 554, 99, 10, '#6b4a24', 'center', 'italic');
  drawContractCard(ctx, c, CONTRACTS.find((k) => k.id === ui.selected) ?? CONTRACTS[0], t);
  drawProgress(ctx, c);
}

function compassRose(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const l = k % 4 === 0 ? r : k % 2 === 0 ? r * 0.7 : r * 0.45;
    ctx.fillStyle = k % 2 ? '#e9d6aa' : '#7a2a1c';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(a - 0.12) * l * 0.3, -Math.cos(a - 0.12) * l * 0.3);
    ctx.lineTo(Math.sin(a) * l, -Math.cos(a) * l);
    ctx.lineTo(Math.sin(a + 0.12) * l * 0.3, -Math.cos(a + 0.12) * l * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'N', 0, -r - 6, 13, INK, 'center');
  ctx.restore();
}

function islet(ctx, x, y, r, seed) {
  ctx.fillStyle = '#d9c08a';
  ctx.strokeStyle = 'rgba(42,28,16,0.75)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let k = 0; k <= 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const rr = r * (0.8 + 0.35 * hash2(seed | 0, k));
    k ? ctx.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr) : ctx.moveTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = 'rgba(42,28,16,0.35)';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawContractCard(ctx, c, k, t) {
  const x = 708;
  const y = 52;
  panel(ctx, x, y, 306, 500, `CONTRACT ${CONTRACTS.indexOf(k) + 1} OF ${CONTRACTS.length}`);
  text(ctx, k.name, x + 12, y + 44, 19, INK);
  text(ctx, `${'★'.repeat(k.stars)}${'☆'.repeat(5 - k.stars)}  ·  ${PORTS.find((p) => p.id === k.port).name}`, x + 12, y + 64, 12, '#7a3e12');
  const goal = { capture: 'CAPTURE THE MARKED PRIZE', sink: 'SINK THE HOSTILE SAILS', escape: 'RUN TO THE BUOY', survive: `SURVIVE ${k.duration ?? 60} SECONDS` }[k.objective];
  ctx.fillStyle = '#3b2412';
  ctx.fillRect(x + 10, y + 74, 286, 22);
  text(ctx, goal, x + 18, y + 90, 12, GOLD);
  wrap(ctx, k.brief, x + 12, y + 116, 282, 15, 12);
  text(ctx, `WEATHER ${k.weather.toUpperCase()} · WIND ${k.wind.knots} KN`, x + 12, y + 158, 11, '#245a32');
  text(ctx, `REWARD ${k.reward} GOLD + PRIZES`, x + 12, y + 174, 12, '#7a3e12');
  text(ctx, 'ENEMY SAILS', x + 12, y + 198, 11, '#6b4a24');
  k.enemies.slice(0, 4).forEach((e, i) => {
    const cx = x + 12 + (i % 2) * 144;
    const cy = y + 206 + Math.floor(i / 2) * 104;
    drawShipCard(ctx, cx, cy, 138, 80, e.cls, e.faction, SHIP_CLASSES, FACTIONS, t, k.weather === 'night' ? 'night' : k.weather === 'dusk' ? 'dusk' : 'clear');
    ctx.strokeStyle = e.target ? GOLD : INK;
    ctx.lineWidth = e.target ? 3 : 1;
    ctx.strokeRect(cx, cy, 138, 80);
    text(ctx, `${e.target ? '★ ' : ''}${SHIP_CLASSES[e.cls].name} · ${SHIP_CLASSES[e.cls].guns * 2}g`, cx + 2, cy + 94, 11, INK);
  });
  const st = contractState(k, c);
  ctx.fillStyle = st === 'locked' ? '#7a6a5a' : '#a3261c';
  ctx.fillRect(x + 10, y + 432, 286, 56);
  text(ctx, st === 'locked' ? 'LOCKED · finish the linked contracts' : st === 'done' ? 'ENTER  sail it again' : 'ENTER  SET SAIL', x + 153, y + 458, st === 'locked' ? 13 : 18, '#fff3d6', 'center');
  text(ctx, 'Y shipyard · M market · ←/→ choose · click a marker', x + 153, y + 478, 10, '#f6e2b3', 'center', 'normal');
}

function wrap(ctx, s, x, y, w, lh, size) {
  ctx.font = `${size}px Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  let line = '';
  for (const word of s.split(' ')) {
    if (ctx.measureText(line + word).width > w) {
      ctx.fillText(line, x, y);
      y += lh;
      line = '';
    }
    line += `${word} `;
  }
  ctx.fillText(line, x, y);
}

function drawProgress(ctx, c) {
  const y = 562;
  ctx.fillStyle = 'rgba(28,18,10,0.88)';
  ctx.fillRect(0, y, STAGE_W, STAGE_H - y);
  const done = Object.keys(c.done).length;
  const ports = new Set(CONTRACTS.filter((k) => c.done[k.id]).map((k) => k.port)).size;
  const cells = [
    ['CONTRACTS', `${done}/${CONTRACTS.length}`, done / CONTRACTS.length],
    ['PORTS OPENED', `${ports}/${PORTS.length}`, ports / PORTS.length],
    ['UPGRADES', `${c.upgrades.length}/${UPGRADES.length}`, c.upgrades.length / UPGRADES.length],
    ['GOLD', `${c.gold}`, null],
    ['PRIZES TAKEN', `${c.records.prizes}`, null],
    ['SHIPS SUNK', `${c.records.sunk}`, null],
    ['BEST HAUL', `${c.records.bestHaul}`, null],
  ];
  cells.forEach(([k, val, frac], i) => {
    const x = 14 + i * 144;
    text(ctx, k, x, y + 22, 10, '#d9b77a');
    text(ctx, val, x, y + 48, 20, '#fbe9c4');
    if (frac !== null) bar(ctx, x + 66, y + 38, 66, 8, frac, GOLD);
  });
  text(ctx, `DAY ${c.day} · ${c.hull.toUpperCase()} · CREW ${c.crew.hands + 6} · MORALE ${moraleWord(averageMorale(c.crew))}`, 14, y + 70, 11, '#cdb58a', 'left', 'normal');
  text(ctx, `THE SHOALS: ${SCALE.contracts} CONTRACTS · ${SCALE.ports} PORTS · ${SCALE.upgrades} UPGRADES · ${SCALE.classes} SHIP CLASSES · ${SCALE.goods} GOODS`, STAGE_W - 14, y + 70, 11, GOLD, 'right');
}

/** Port: the shipyard's twenty-four upgrades and three hulls, and the market's eight goods. */
export function drawPort(ctx, c, ui, input, t, onBuy) {
  parchment(ctx);
  const port = PORTS.find((p) => p.id === (CONTRACTS.find((k) => k.id === ui.selected)?.port ?? 'saltmarrow'));
  text(ctx, `${port.name.toUpperCase()} · ${ui.tab === 'market' ? 'MARKET' : 'SHIPYARD'}`, 20, 34, 22, INK);
  text(ctx, `GOLD ${c.gold}   ·   Y shipyard   M market   Esc back to the chart`, 1004, 34, 13, '#7a3e12', 'right');
  if (ui.tab === 'market') return drawMarket(ctx, c, port, input, onBuy);
  const yards = ['Hull', 'Rigging', 'Guns', 'Crew'];
  yards.forEach((yard, col) => {
    const x = 16 + col * 202;
    text(ctx, `${yard.toUpperCase()} YARD`, x, 64, 13, '#7a3e12');
    UPGRADES.filter((u) => u.yard === yard).forEach((u, row) => {
      const y = 74 + row * 80;
      const owned = c.upgrades.includes(u.id);
      const afford = c.gold >= u.cost;
      const hover = input.hover(x, y, 194, 72);
      ctx.fillStyle = owned ? '#d8c690' : hover && afford ? '#fff3d6' : 'rgba(244,230,196,0.9)';
      ctx.fillRect(x, y, 194, 72);
      ctx.strokeStyle = owned ? '#7a5a1a' : INK;
      ctx.lineWidth = owned ? 2.5 : 1;
      ctx.strokeRect(x, y, 194, 72);
      text(ctx, u.name, x + 8, y + 20, 13, INK);
      text(ctx, u.text, x + 8, y + 38, 11, '#245a32', 'left', 'normal');
      text(ctx, owned ? '✓ FITTED' : `${u.cost} GOLD`, x + 8, y + 60, 12, owned ? '#7a5a1a' : afford ? '#a3261c' : '#8a7a6a');
      if (!owned && afford && input.clickIn(x, y, 194, 72)) onBuy({ kind: 'upgrade', id: u.id });
    });
  });
  const hx = 830;
  text(ctx, 'HULLS', hx, 64, 13, '#7a3e12');
  PLAYER_HULLS.forEach((h, i) => {
    const y = 74 + i * 160;
    const owned = c.hull === h.cls;
    drawShipCard(ctx, hx, y, 180, 100, h.cls, 'player', SHIP_CLASSES, FACTIONS, t, 'clear');
    ctx.strokeStyle = owned ? GOLD : INK;
    ctx.lineWidth = owned ? 3 : 1;
    ctx.strokeRect(hx, y, 180, 100);
    const cl = SHIP_CLASSES[h.cls];
    text(ctx, `${cl.name} · ${cl.guns * 2} guns · hold ${cl.hold}`, hx, y + 116, 12, INK);
    text(ctx, owned ? '✓ YOUR SHIP' : `${h.cost} GOLD`, hx, y + 134, 12, owned ? '#7a5a1a' : '#a3261c');
    if (!owned && c.gold >= h.cost && input.clickIn(hx, y, 180, 140)) onBuy({ kind: 'hull', cls: h.cls, cost: h.cost });
  });
  const mods = upgradeMods(c);
  text(ctx, `Fitted: speed ×${mods.speed.toFixed(2)} · hull ×${mods.hull.toFixed(2)} · reload ×${mods.reload.toFixed(2)} · range ×${mods.range.toFixed(2)}`, 16, 570, 12, INK, 'left', 'normal');
  return null;
}

function drawMarket(ctx, c, port, input, onBuy) {
  const hold = SHIP_CLASSES[c.hull].hold * upgradeMods(c).hold;
  const used = cargoWeight(c.cargo);
  bar(ctx, 20, 74, 400, 10, used / hold, '#8a6a3a', `HOLD ${Math.round(used)}/${Math.round(hold)} · heavier holds sail slower`);
  Object.entries(GOODS).forEach(([g, info], i) => {
    const y = 104 + i * 56;
    const price = priceAt(port.id, g);
    ctx.fillStyle = 'rgba(244,230,196,0.9)';
    ctx.fillRect(20, y, 640, 48);
    ctx.strokeStyle = INK;
    ctx.strokeRect(20, y, 640, 48);
    goodIcon(ctx, 32, y + 18, g);
    text(ctx, info.name, 52, y + 22, 15, INK);
    text(ctx, `weight ${info.weight} per ${info.unit.replace(/s$/, '')}`, 52, y + 39, 10, '#6b4a24', 'left', 'normal');
    text(ctx, `${price} gold`, 300, y + 30, 15, price < info.base ? '#245a32' : price > info.base ? '#a3261c' : INK);
    text(ctx, `owned ${c.cargo[g] ?? 0}`, 400, y + 30, 13, INK);
    for (const [label, dx, kind] of [['BUY 5', 490, 'buy'], ['SELL 5', 572, 'sell']]) {
      ctx.fillStyle = kind === 'buy' ? '#3b2412' : '#7a3e12';
      ctx.fillRect(dx, y + 10, 76, 28);
      text(ctx, label, dx + 38, y + 29, 12, '#fff3d6', 'center');
      if (input.clickIn(dx, y + 10, 76, 28)) onBuy({ kind, good: g, price });
    }
  });
  text(ctx, 'Buy low in one port and sell high in another: every port sets its own prices.', 700, 120, 13, INK, 'left', 'normal');
  PORTS.forEach((p, i) => {
    text(ctx, p.name, 700, 160 + i * 22, 12, INK);
    text(ctx, `salt ${priceAt(p.id, 'salt')} · oil ${priceAt(p.id, 'oil')} · silk ${priceAt(p.id, 'silk')}`, 850, 160 + i * 22, 11, '#6b4a24', 'left', 'normal');
  });
  return null;
}

/** Results: the headline with the numbers, hull and crew over time, the replay or the cause of defeat, and the next choice. */
export function drawResults(ctx, r, c, input, t, offers, onPick) {
  parchment(ctx);
  ctx.fillStyle = r.win ? '#3b2412' : '#4a1410';
  ctx.fillRect(0, 0, STAGE_W, 112);
  const head = r.win ? (r.stats.prizes ? 'PRIZE TAKEN!' : r.why === 'escaped' ? 'CLEAR OF THE LINE!' : r.why === 'survived' ? 'THE STORM BREAKS!' : 'VICTORY!') : r.why === 'sunk' ? 'SUNK!' : 'DEFEATED';
  outlined(ctx, head, 30, 66, 54, r.win ? GOLD : '#ff9a7a', 'left');
  const line = r.win
    ? `${r.cargoCount} LOADS OF CARGO · ${r.goldGain} GOLD · DAMAGE ${r.damagePct}%`
    : `CONTRACT LOST · DAMAGE ${r.damagePct}% · ${r.crewLost} HANDS LOST`;
  text(ctx, line, 32, 98, 18, '#fbe9c4');
  text(ctx, r.contract.name.toUpperCase(), STAGE_W - 24, 40, 16, '#d9b77a', 'right');
  text(ctx, `${Math.floor(r.secs / 60)}m ${r.secs % 60}s at sea`, STAGE_W - 24, 62, 13, '#d9b77a', 'right', 'normal');
  // graph
  panel(ctx, 16, 124, 420, 250, 'HULL, CREW AND ENEMY HULL OVER THE FIGHT');
  graph(ctx, r.samples, 30, 156, 392, 190);
  // ledger
  panel(ctx, 448, 124, 260, 250, 'THE LEDGER');
  const acc = r.stats.shots ? Math.round((r.stats.hits / r.stats.shots) * 100) : 0;
  const rows = [
    ['Contract reward', `${r.reward} gold`],
    ['Prize coin', `${r.coin} gold`],
    ['Cargo taken', `${r.cargoCount} loads (${r.lootValue} g)`],
    ['Broadsides', `${r.stats.broadsides}`],
    ['Hits / shots', `${r.stats.hits}/${r.stats.shots} (${acc}%)`],
    ['Raking hits', `${r.stats.rakes}`],
    ['Prizes · sunk', `${r.stats.prizes} · ${r.stats.sunk}`],
    ['Hands lost', `${r.crewLost}`],
  ];
  rows.forEach(([k, val], i) => {
    text(ctx, k, 460, 158 + i * 22, 12, INK, 'left', 'normal');
    text(ctx, val, 696, 158 + i * 22, 12, INK, 'right');
  });
  if (r.diff) {
    const arrow = (n, good) => (n === 0 ? '±0' : `${(n > 0) === good ? '▲' : '▼'} ${n > 0 ? '+' : ''}${n}`);
    text(ctx, `vs last voyage (${r.diff.prevName}):`, 460, 340, 10, '#6b4a24', 'left', 'italic');
    text(ctx, `haul ${arrow(r.diff.loot, true)} · damage ${arrow(r.diff.damage, false)}%`, 460, 356, 11, r.diff.loot >= 0 ? '#245a32' : '#a3261c');
  } else text(ctx, 'First voyage of the log', 460, 350, 11, '#6b4a24', 'left', 'italic');
  // replay or cause of defeat
  if (!r.win && r.defeat) {
    panel(ctx, 720, 124, 288, 250, 'WHY THE FIGHT WAS LOST');
    ctx.fillStyle = '#a3261c';
    ctx.fillRect(730, 152, 268, 4);
    wrap(ctx, r.defeat.reason, 732, 178, 262, 16, 13);
    text(ctx, 'HOW TO WIN IT NEXT TIME', 732, 262, 12, '#245a32');
    wrap(ctx, r.defeat.fix, 732, 282, 262, 16, 13);
  } else {
    panel(ctx, 720, 124, 288, 250, r.replay ? `REPLAY · ${r.replay.label}` : 'REPLAY');
    replay(ctx, r.replay, 726, 148, 276, 220, t);
  }
  // next choice
  panel(ctx, 16, 386, 992, 192, 'NEXT VOYAGE: CHOOSE ONE REFIT AT HALF PRICE (1 / 2 / 3), OR ENTER FOR THE CHART');
  offers.forEach((u, i) => {
    const x = 32 + i * 250;
    const y = 418;
    const cost = Math.round(u.cost / 2);
    const can = c.gold >= cost && !c.upgrades.includes(u.id);
    const hover = input.hover(x, y, 236, 140);
    ctx.fillStyle = hover && can ? '#fff3d6' : 'rgba(244,230,196,0.95)';
    ctx.fillRect(x, y, 236, 140);
    ctx.strokeStyle = can ? EMBER : '#8a7a6a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 236, 140);
    ctx.fillStyle = '#3b2412';
    ctx.fillRect(x + 10, y + 10, 26, 26);
    text(ctx, String(i + 1), x + 23, y + 29, 16, GOLD, 'center');
    text(ctx, u.name, x + 44, y + 29, 15, INK);
    text(ctx, `${u.yard} yard`, x + 12, y + 58, 11, '#6b4a24', 'left', 'italic');
    text(ctx, u.text, x + 12, y + 80, 13, '#245a32');
    text(ctx, c.upgrades.includes(u.id) ? '✓ FITTED' : `${cost} gold (was ${u.cost})`, x + 12, y + 118, 13, can ? '#a3261c' : '#8a7a6a');
    if (can && (input.clickIn(x, y, 236, 140) || input.hit(`Digit${i + 1}`))) onPick(u, cost);
  });
  ctx.fillStyle = '#3b2412';
  ctx.fillRect(790, 418, 202, 140);
  text(ctx, 'ENTER', 891, 470, 24, GOLD, 'center');
  text(ctx, 'back to the chart', 891, 494, 13, '#fbe9c4', 'center', 'normal');
  text(ctx, `gold ${c.gold}`, 891, 530, 15, '#fbe9c4', 'center');
  text(ctx, `${Object.keys(c.done).length}/${CONTRACTS.length} contracts done`, 512, 600, 13, INK, 'center');
  c.crew.officers.forEach((o, i) => drawPortrait(ctx, 300 + i * 74, 606, 30, o));
}

function graph(ctx, samples, x, y, w, h) {
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(42,28,16,0.2)';
  ctx.lineWidth = 1;
  for (let k = 0; k <= 4; k++) {
    ctx.beginPath();
    ctx.moveTo(x, y + (h * k) / 4);
    ctx.lineTo(x + w, y + (h * k) / 4);
    ctx.stroke();
    text(ctx, `${100 - k * 25}%`, x + 2, y + (h * k) / 4 + 11, 9, '#6b4a24', 'left', 'normal');
  }
  if (!samples.length) return;
  const n = samples.length;
  const series = [['hull', '#b3412e', 'YOUR HULL'], ['crew', '#3f7a8c', 'YOUR CREW'], ['enemy', '#2a1c10', 'ENEMY HULL']];
  series.forEach(([key, col, label], si) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = key === 'enemy' ? 1.5 : 3;
    if (key === 'enemy') ctx.setLineDash([5, 4]);
    ctx.beginPath();
    let started = false;
    samples.forEach((s, i) => {
      if (s[key] === null || s[key] === undefined) return;
      const px = x + (i / Math.max(1, n - 1)) * w;
      const py = y + h - clamp(s[key], 0, 1) * h;
      started ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      started = true;
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = col;
    ctx.fillRect(x + 40 + si * 118, y + h + 8, 14, 5);
    text(ctx, label, x + 58 + si * 118, y + h + 14, 10, INK);
  });
  text(ctx, `${n}s`, x + w - 2, y + h - 4, 9, '#6b4a24', 'right', 'normal');
}

export function replay(ctx, rp, x, y, w, h, t) {
  ctx.fillStyle = '#cfe0d6';
  ctx.fillRect(x, y, w, h);
  if (!rp || !rp.frames.length) {
    text(ctx, 'No broadside was fired.', x + w / 2, y + h / 2, 12, INK, 'center', 'italic');
    return;
  }
  const f = rp.frames[Math.floor((t * 10) % rp.frames.length)];
  const focus = rp.frames[rp.frames.length - 1].ships.find((s) => s.id === rp.focusId) ?? f.ships[0];
  const me = f.ships.find((s) => s.id === rp.playerId) ?? f.ships[0];
  const cx = (focus.x + me.x) / 2;
  const cz = (focus.z + me.z) / 2;
  const span = Math.max(220, Math.hypot(focus.x - me.x, focus.z - me.z) * 1.6);
  const sc = Math.min(w, h) / span;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(42,28,16,0.15)';
  for (let g = -6; g <= 6; g++) {
    ctx.beginPath();
    ctx.moveTo(x + w / 2 + g * 30, y);
    ctx.lineTo(x + w / 2 + g * 30, y + h);
    ctx.stroke();
  }
  for (const s of f.ships) {
    const sx = x + w / 2 + (s.x - cx) * sc;
    const sy = y + h / 2 - (s.z - cz) * sc;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(s.h);
    ctx.fillStyle = s.f === 'player' ? EMBER : s.f === 'tithe' ? '#f4f0e4' : s.f === 'brinewick' ? '#8a6a3a' : '#9c2f2f';
    ctx.strokeStyle = INK;
    const L = Math.max(10, s.len * sc);
    ctx.beginPath();
    ctx.moveTo(0, -L / 2);
    ctx.quadraticCurveTo(L * 0.25, 0, L * 0.15, L / 2);
    ctx.lineTo(-L * 0.15, L / 2);
    ctx.quadraticCurveTo(-L * 0.25, 0, 0, -L / 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#16110e';
  for (const b of f.balls) ctx.fillRect(x + w / 2 + (b.x - cx) * sc - 2, y + h / 2 - (b.z - cz) * sc - 2, 4, 4);
  ctx.restore();
  text(ctx, `▶ ${(((t * 10) % rp.frames.length) / 10).toFixed(1)}s / ${(rp.frames.length / 10).toFixed(1)}s`, x + w - 6, y + h - 6, 10, '#a3261c', 'right');
}
