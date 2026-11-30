// One voyage at sea: the contract's islands, wind and ships; the helm, sails and orders from the keys;
// objectives, storms, reefs, boarding, the replay of the deciding shot, and why a lost fight was lost.
import { makeRng, clamp, dist, bearing, angleDiff, wrapAngle } from './rng.js';
import { ShiftingWind, stepShipMotion, steerToward } from './sailing.js';
import { createShip, thinkEnemyCaptain, avoidIslands } from './fleet.js';
import { fireBroadside, updateCannonballs, hitChance, inArc, resolveBoarding, sinkShip, cannonArc } from './gunnery.js';
import { crewModifiers, averageMorale, shiftMorale } from './crew.js';
import { upgradeMods, cargoWeight, cargoValue, GOODS } from './campaign.js';
import { playBell, playFanfare } from './sound.js';

const PLACE_RANGE = { near: [330, 400], mid: [520, 640], horizon: [820, 960] };

export function startVoyage(campaign, contract, seed = 7) {
  const rng = makeRng(seed * 7919 + contract.id.length * 131 + contract.reward);
  const mods = upgradeMods(campaign);
  const cm = crewModifiers(campaign.crew);
  const windFrom = (contract.wind.from * Math.PI) / 180;
  const course = wrapAngle(windFrom + Math.PI * 0.56);
  const v = {
    contract, rng, time: 0, weather: contract.weather, campaign, mods, cm,
    wind: new ShiftingWind({ fromDeg: contract.wind.from, knots: contract.wind.knots, shifts: contract.wind.shifts ?? [], seed: seed + 3, gust: contract.weather === 'storm' ? 0.4 : 0.22 }),
    islands: [], ships: [], balls: [], fx: [], events: [], banners: [], damageLog: [], log: [], samples: [], replayFrames: [], replay: null,
    stats: { broadsides: 0, shots: 0, hits: 0, rakes: 0, prizes: 0, sunk: 0 },
    shake: 0, outcome: null, endT: 0, target: null, camMode: 'battle', boarding: null, order: null, shot: 'round',
    buoy: null, timeLeft: contract.duration ?? 0, loot: {}, coin: 0, morale: averageMorale(campaign.crew), lightning: 0, lastHurt: -99,
  };
  const pmods = { speed: mods.speed, turn: mods.turn * cm.turn, hull: mods.hull, reload: mods.reload * cm.reload, accuracy: mods.accuracy, range: mods.range, arc: mods.arc, damage: mods.damage, boarding: mods.boarding };
  const player = createShip({ cls: campaign.hull, faction: 'player', x: 0, z: 0, heading: course, mods: pmods, name: 'Cinderkeel', cargo: { ...campaign.cargo, ...(contract.cargo ?? {}) } });
  player.hull = Math.max(player.maxHull * 0.35, player.maxHull * campaign.hullPct);
  player.maxCrew = player.cls.crew + (mods.hands ?? 0);
  player.crew = Math.min(player.maxCrew, campaign.crew.hands + 6);
  player.morale = v.morale;
  player.speed = player.cls.speed * 0.55;
  v.player = player;
  v.startCrew = player.crew;
  v.ships.push(player);
  // Enemy sails, fanned out ahead of the bow.
  contract.enemies.forEach((e, i) => {
    const [r0, r1] = PLACE_RANGE[e.place];
    const a = course + (i % 2 ? 1 : -1) * (0.18 + 0.16 * i) + rng.range(-0.08, 0.08);
    const r = rng.range(r0, r1);
    const ship = createShip({ cls: e.cls, faction: e.faction, temper: e.temper, x: Math.sin(a) * r, z: Math.cos(a) * r, heading: a + Math.PI * rng.range(0.6, 1.2), target: !!e.target, cargo: e.cargo ?? { salt: 6 }, name: e.name, mods: e.mods });
    if (e.strikeAt) ship.strikeAt = e.strikeAt;
    ship.speed = ship.cls.speed * 0.4;
    v.ships.push(ship);
  });
  // Islands and reefs, kept clear of the opening ground.
  const count = contract.weather === 'storm' ? 11 : 8;
  for (let tries = 0; v.islands.length < count && tries < 400; tries++) {
    const x = rng.range(-1500, 1500);
    const z = rng.range(-1500, 1500);
    const r = rng.range(40, contract.weather === 'storm' ? 120 : 170);
    if (dist(0, 0, x, z) < 250 + r) continue;
    if (v.ships.some((s) => dist(s.x, s.z, x, z) < r + 140)) continue;
    if (v.islands.some((o) => dist(o.x, o.z, x, z) < o.r + r + 120)) continue;
    v.islands.push({ x, z, r, seed: tries * 31 + 5, lantern: rng.chance(0.4), h: rng.range(8, 26) });
  }
  if (contract.objective === 'escape') {
    const a = course + 0.25;
    v.buoy = { x: Math.sin(a) * 1250, z: Math.cos(a) * 1250 };
    v.islands = v.islands.filter((isl) => dist(isl.x, isl.z, v.buoy.x, v.buoy.z) > isl.r + 160);
  }
  v.startBoarding = (enemy, byPlayer) => {
    if (v.boarding || enemy.sunk || enemy.captured) return;
    v.boarding = { enemy, byPlayer, t: 0 };
    banner(v, byPlayer ? 'GRAPPLES AWAY!' : 'THEY BOARD US!', byPlayer ? 'crews meet on deck' : 'repel boarders', '#f2c14e');
  };
  v.woundOfficer = () => {
    const fit = campaign.crew.officers.filter((o) => o.wound < 2);
    if (!fit.length) return;
    const o = fit[Math.floor(rng.next() * fit.length)];
    o.wound++;
    logEvent(v, `${o.name} (${o.role}) is ${o.wound >= 2 ? 'down' : 'wounded'}`);
  };
  objectiveText(v);
  logEvent(v, `Weighed anchor: ${contract.name}`);
  return v;
}

export function banner(v, text, sub = '', color = '#f6e7c1') {
  v.banners.push({ text, sub, color, t: 0 });
  if (v.banners.length > 2) v.banners.shift();
}

export function logEvent(v, text) {
  v.log.push({ t: v.time, text });
  if (v.log.length > 40) v.log.shift();
}

function objectiveText(v) {
  const c = v.contract;
  const left = (f) => v.ships.filter((s) => s !== v.player && f(s) && !s.sunk && !s.captured).length;
  if (c.objective === 'capture') v.objective = `TAKE ${left((s) => s.target)} MARKED PRIZE${left((s) => s.target) === 1 ? '' : 'S'}`;
  else if (c.objective === 'sink') v.objective = `SINK ${left((s) => s.temper !== 'merchant' && !s.struck)} HOSTILE SAIL`;
  else if (c.objective === 'escape') v.objective = `REACH THE BUOY · ${Math.round(dist(v.player.x, v.player.z, v.buoy.x, v.buoy.z))} yd`;
  else v.objective = `HOLD ON · ${Math.max(0, Math.ceil(v.timeLeft))} s`;
}

export const hostiles = (v) => v.ships.filter((s) => s !== v.player && !s.sunk && !s.captured);

export function visibleRange(v) {
  return v.weather === 'fog' ? 300 : v.weather === 'night' ? 520 : v.campaign.upgrades.includes('glass') ? 1500 : 1200;
}

/** One tick of the voyage: helm and orders, the captains' minds, the sea, the guns and the score. */
export function updateVoyage(v, input, dt) {
  const p = v.player;
  v.time += dt;
  v.wind.update(dt);
  v.shake = Math.max(0, v.shake - dt * 2);
  for (const b of v.banners) b.t += dt;
  v.banners = v.banners.filter((b) => b.t < 3.2);
  if (!v.target || v.target.sunk || v.target.captured) v.target = nearestHostile(v);
  if (!v.outcome) playerControls(v, input, dt);
  for (const s of v.ships) {
    if (s !== p) thinkEnemyCaptain(s, v, dt);
    if (s.sunk) {
      s.sinkT += dt;
      s.speed *= 0.97;
      continue;
    }
    s.reload.port = Math.max(0, s.reload.port - dt);
    s.reload.starboard = Math.max(0, s.reload.starboard - dt);
    s.flash = Math.max(0, s.flash - dt);
    s.cargoLoad = s === p ? clamp(cargoWeight(s.cargo) / (s.cls.hold * (v.mods.hold ?? 1)), 0, 1.3) : 0.4;
    stepShipMotion(s, v.wind, dt);
    reefCheck(v, s);
    if (s !== p && !s.struck && s.state === 'BROADSIDE') enemyGunnery(v, s);
  }
  updateCannonballs(v, dt);
  updateEffects(v, dt);
  weather(v, dt);
  boarding(v, dt);
  handleEvents(v);
  if (v.time - v.lastHurt > 8 && p.hull < p.maxHull * 0.92) p.hull = Math.min(p.maxHull, p.hull + ((v.mods.repair ?? 0) + v.cm.repair) * 0.8 * dt);
  p.morale = v.morale;
  recordReplay(v, dt);
  sample(v);
  checkObjective(v, dt);
  objectiveText(v);
}

function nearestHostile(v) {
  let best = null;
  let bd = Infinity;
  for (const s of hostiles(v)) {
    const d = dist(s.x, s.z, v.player.x, v.player.z) - (s.target ? 200 : 0) + (s.struck ? 150 : 0);
    if (d < bd && d < visibleRange(v) + 200) {
      bd = d;
      best = s;
    }
  }
  return best;
}

function playerControls(v, input, dt) {
  const p = v.player;
  const t = v.target;
  const manual = input.held('KeyA', 'ArrowLeft') ? -1 : input.held('KeyD', 'ArrowRight') ? 1 : 0;
  if (manual) v.order = null;
  if (input.hit('KeyW', 'ArrowUp')) p.sail = Math.min(2, p.sail + 1);
  if (input.hit('KeyS', 'ArrowDown')) p.sail = Math.max(0, p.sail - 1);
  if (input.hit('Tab')) cycleTarget(v);
  if (input.hit('KeyC')) v.camMode = v.camMode === 'battle' ? 'helm' : 'battle';
  if (input.hit('KeyH')) v.deckView = !v.deckView;
  if (input.hit('KeyR')) v.shot = 'round';
  if (input.hit('Digit4') && v.mods.flags.chain) v.shot = 'chain';
  if (input.hit('Digit5') && v.mods.flags.grape) v.shot = 'grape';
  p.shot = v.shot;
  if (input.hit('KeyQ')) fireBroadside(v, p, 'port', t);
  if (input.hit('KeyE')) fireBroadside(v, p, 'starboard', t);
  if (input.hit('Space', 'Digit1')) {
    const side = bestSide(v);
    if (side && t && inArc(p, side, t)) fireBroadside(v, p, side, t);
    else if (t) v.order = { kind: 'bring', side: side ?? 'starboard' };
  }
  if (input.hit('Digit2') && t) v.order = { kind: 'gauge' };
  if (input.hit('Digit3', 'KeyB') && t) {
    if (dist(p.x, p.z, t.x, t.z) < 34) v.startBoarding(t, true);
    else v.order = { kind: 'board' };
  }
  if (manual) p.rudder = manual;
  else if (v.order && t) autopilot(v, dt);
  else p.rudder *= 0.8;
}

function cycleTarget(v) {
  const list = hostiles(v).filter((s) => dist(s.x, s.z, v.player.x, v.player.z) < visibleRange(v));
  if (!list.length) return;
  const i = list.indexOf(v.target);
  v.target = list[(i + 1) % list.length];
}

/** Which battery the target lies on, or the readier one. */
export function bestSide(v) {
  const p = v.player;
  const t = v.target;
  if (!t) return null;
  const rel = angleDiff(bearing(p.x, p.z, t.x, t.z), p.heading);
  const facing = rel >= 0 ? 'starboard' : 'port';
  if (inArc(p, facing, t) && p.reload[facing] <= 0) return facing;
  const other = facing === 'starboard' ? 'port' : 'starboard';
  if (inArc(p, other, t) && p.reload[other] <= 0) return other;
  return p.reload[facing] <= p.reload[other] ? facing : other;
}

function autopilot(v) {
  const p = v.player;
  const t = v.target;
  const d = dist(p.x, p.z, t.x, t.z);
  const toT = bearing(p.x, p.z, t.x, t.z);
  let wanted = p.heading;
  if (v.order.kind === 'bring') {
    wanted = toT - (v.order.side === 'starboard' ? Math.PI / 2 : -Math.PI / 2);
    if (inArc(p, v.order.side, t) && p.reload[v.order.side] <= 0) {
      fireBroadside(v, p, v.order.side, t);
      v.order = null;
    }
  } else if (v.order.kind === 'gauge') {
    const gx = t.x + Math.sin(v.wind.from) * 150;
    const gz = t.z + Math.cos(v.wind.from) * 150;
    wanted = bearing(p.x, p.z, gx, gz);
    if (dist(p.x, p.z, gx, gz) < 50) v.order = { kind: 'bring', side: bestSide(v) ?? 'starboard' };
  } else if (v.order.kind === 'board') {
    wanted = bearing(p.x, p.z, t.x + t.vx * 2, t.z + t.vz * 2);
    p.sail = 2;
    if (d < 34) {
      v.startBoarding(t, true);
      v.order = null;
    }
  }
  steerToward(p, avoidIslands(p, v, wanted), v.wind);
}

function enemyGunnery(v, s) {
  for (const side of ['port', 'starboard']) {
    if (s.reload[side] > 0 || !inArc(s, side, v.player)) continue;
    if (hitChance(s, side, v.player, v) > 0.22) fireBroadside(v, s, side, v.player);
  }
}

function reefCheck(v, s) {
  s.shoal = false;
  for (const isl of v.islands) {
    const d = dist(s.x, s.z, isl.x, isl.z);
    if (d < isl.r + 45 && !(s === v.player && v.mods.flags.shoalProof)) s.shoal = true;
    if (d < isl.r + 6) {
      const a = bearing(isl.x, isl.z, s.x, s.z);
      s.x = isl.x + Math.sin(a) * (isl.r + 7);
      s.z = isl.z + Math.cos(a) * (isl.r + 7);
      if (s.speed > 3) {
        const dmg = s.speed * (s === v.player && v.mods.flags.shoalProof ? 0.2 : 0.9);
        s.hull -= dmg;
        if (s === v.player) {
          v.damageLog.push({ t: v.time, cause: 'aground', amount: dmg });
          v.lastHurt = v.time;
          banner(v, 'AGROUND!', 'the reef bites the keel', '#e0703a');
          v.shake = 1;
        }
        if (s.hull <= 0) sinkShip(v, s, null);
      }
      s.speed = 0;
    }
  }
}

function weather(v, dt) {
  const p = v.player;
  if (v.weather === 'storm') {
    v.lightning = Math.max(0, v.lightning - dt * 3);
    if (v.rng.next() < dt / 5) {
      v.lightning = 1;
      v.fx.push({ kind: 'bolt', x: p.x + v.rng.range(-500, 500), y: 0, z: p.z + v.rng.range(200, 700), age: 0, life: 0.35, seed: v.rng.int(1, 9999) });
    }
    if (p.sail === 2 && !v.mods.flags.stormProof && v.wind.knots > 22) {
      p.sailDamage = clamp(p.sailDamage + dt * 0.012 * (v.wind.knots / 24), 0, 0.85);
      if (p.sailDamage > 0.15 && v.rng.next() < dt / 3) {
        v.damageLog.push({ t: v.time, cause: 'storm', amount: 2 });
        p.hull -= 2;
        v.lastHurt = v.time;
        banner(v, 'CANVAS TEARING!', 'press S to reef sails', '#e0703a');
      }
    }
  }
  const lastShift = v.wind.lastShift;
  if (lastShift && !lastShift.told) {
    lastShift.told = true;
    banner(v, lastShift.by > 0 ? 'THE WIND VEERS' : 'THE WIND BACKS', `${Math.abs(lastShift.by)}° — trim to the new wind`, '#9fd3df');
    logEvent(v, `Wind shifted ${lastShift.by}°`);
  }
}

function boarding(v, dt) {
  const b = v.boarding;
  if (!b) return;
  b.t += dt;
  const p = v.player;
  const e = b.enemy;
  p.sail = 0;
  e.sail = 0;
  const a = bearing(e.x, e.z, p.x, p.z);
  const d = dist(e.x, e.z, p.x, p.z);
  if (d > 16) {
    e.x += Math.sin(a) * Math.min(d - 16, 8 * dt);
    e.z += Math.cos(a) * Math.min(d - 16, 8 * dt);
  }
  if (b.t < 2.4) return;
  v.boarding = null;
  if (b.byPlayer) {
    const r = resolveBoarding(v, p, e);
    logEvent(v, `Boarded ${e.name}: ${r.atk} against ${r.def}, lost ${r.atkLoss} hands`);
    if (r.won) capture(v, e, r.fought ? 2 : 1);
    else {
      banner(v, 'REPELLED!', `lost ${r.atkLoss} hands`, '#e0703a');
      shiftMorale(v.campaign.crew, -8 * v.cm.moraleHold);
      v.damageLog.push({ t: v.time, cause: 'boarding', amount: r.atkLoss });
    }
  } else {
    const r = resolveBoarding(v, e, p);
    if (r.won) {
      p.crew = Math.min(p.crew, 5);
      v.damageLog.push({ t: v.time, cause: 'boarded', amount: 50 });
      endVoyage(v, false, 'boarded');
    } else {
      banner(v, 'BOARDERS REPELLED!', `${r.defLoss} of theirs fell`, '#f2c14e');
      if (e.crew < e.maxCrew * 0.4) {
        e.struck = true;
        v.events.push({ type: 'struck', ship: e, by: p });
      }
    }
  }
}

function capture(v, e, mult) {
  e.captured = true;
  e.sail = 0;
  const lootMod = v.mods.loot * v.cm.loot;
  let count = 0;
  for (const [g, q] of Object.entries(e.cargo)) {
    const n = Math.round(q * mult * lootMod);
    v.loot[g] = (v.loot[g] ?? 0) + n;
    count += n;
  }
  v.coin += Math.round((40 + e.cls.hull * 0.6) * mult);
  v.stats.prizes++;
  shiftMorale(v.campaign.crew, 8);
  v.morale = averageMorale(v.campaign.crew);
  banner(v, 'PRIZE TAKEN!', `${e.name} · ${count} ${count === 1 ? 'load' : 'loads'} of cargo${mult > 1 ? ' · ×2 for boarding' : ''}`, '#f2c14e');
  logEvent(v, `Took ${e.name} as a prize (${count} cargo)`);
  playFanfare(true);
  keepReplay(v, `PRIZE: ${e.name.toUpperCase()}`, e.id);
}

function handleEvents(v) {
  for (const ev of v.events) {
    const s = ev.ship;
    if (ev.type === 'struck' && s !== v.player) {
      banner(v, 'SHE STRIKES HER COLOURS!', `${s.name} gives up · board her to claim the hold`, '#f6e7c1');
      logEvent(v, `${s.name} struck her colours`);
      shiftMorale(v.campaign.crew, 5);
      playBell(2);
      if (ev.by === v.player) keepReplay(v, 'THE DECIDING BROADSIDE', s.id);
    } else if (ev.type === 'sunk') {
      if (s === v.player) {
        keepReplay(v, 'THE SHOT THAT SANK YOU', s.id);
        endVoyage(v, false, 'sunk');
      } else {
        if (ev.by === v.player) {
          v.stats.sunk++;
          for (const [g, q] of Object.entries(s.cargo)) v.loot[g] = (v.loot[g] ?? 0) + Math.round(q * 0.3);
          keepReplay(v, `SUNK: ${s.name.toUpperCase()}`, s.id);
        }
        banner(v, 'SUNK!', `${s.name} goes down · salvage 30% of her hold`, '#f6e7c1');
        logEvent(v, `${s.name} sank`);
        shiftMorale(v.campaign.crew, 4);
      }
    }
  }
  v.events.length = 0;
  v.morale = averageMorale(v.campaign.crew);
  if (v.lastBroadside && !v.lastBroadside.told && v.time - v.lastBroadside.t > 1.6) {
    v.lastBroadside.told = true;
    const lb = v.lastBroadside;
    if (lb.hits > 0) {
      logEvent(v, `Broadside: ${lb.hits} hits`);
      if (lb.hits >= 2 && !v.replay?.final) keepReplay(v, `LAST BROADSIDE · ${lb.hits} HITS`, lb.target);
    } else logEvent(v, 'Broadside fell short');
  }
}

function checkObjective(v, dt) {
  const p = v.player;
  if (v.outcome) {
    v.endT += dt;
    return;
  }
  if (p.crew <= 6) return endVoyage(v, false, 'crew');
  const c = v.contract;
  if (c.objective === 'capture') {
    const targets = v.ships.filter((s) => s.target);
    if (targets.every((s) => s.captured || s.sunk)) endVoyage(v, targets.some((s) => s.captured), targets.some((s) => s.captured) ? 'captured' : 'sank-prize');
  } else if (c.objective === 'sink') {
    if (v.ships.every((s) => s === p || s.temper === 'merchant' || s.sunk || s.captured || s.struck)) endVoyage(v, true, 'sunk-all');
  } else if (c.objective === 'escape') {
    if (dist(p.x, p.z, v.buoy.x, v.buoy.z) < 80) endVoyage(v, true, 'escaped');
  } else if (c.objective === 'survive') {
    v.timeLeft -= dt;
    if (v.timeLeft <= 0) endVoyage(v, true, 'survived');
  }
}

export function endVoyage(v, win, why) {
  if (v.outcome) return;
  v.outcome = { win, why, t: v.time };
  playFanfare(win);
  if (win) banner(v, why === 'escaped' ? 'CLEAR OF THE LINE!' : why === 'survived' ? 'THE STORM BREAKS!' : 'VICTORY!', v.contract.name, '#f2c14e');
  else banner(v, why === 'sunk' ? 'THE CINDERKEEL GOES DOWN' : why === 'boarded' ? 'OVERRUN!' : 'THE CREW IS SPENT', 'the contract is lost', '#e0703a');
}

function updateEffects(v, dt) {
  for (const f of v.fx) {
    f.age += dt;
    if (f.age < 0) continue;
    if (f.vx !== undefined) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      if (f.kind === 'splinter') {
        f.vy -= 30 * dt;
        if (f.y < 0) {
          f.y = 0;
          f.vx *= 0.3;
          f.vz *= 0.3;
          f.vy = 0;
        }
      } else {
        f.vx *= 0.98;
        f.vz *= 0.98;
      }
    }
  }
  v.fx = v.fx.filter((f) => f.age < f.life);
  if (v.fx.length > 700) v.fx.splice(0, v.fx.length - 700);
}

function recordReplay(v, dt) {
  v.replayClock = (v.replayClock ?? 0) + dt;
  if (v.replayClock < 0.1) return;
  v.replayClock = 0;
  v.replayFrames.push({
    t: v.time,
    ships: v.ships.map((s) => ({ id: s.id, x: s.x, z: s.z, h: s.heading, len: s.cls.length, f: s.faction, sunk: s.sunk, struck: s.struck })),
    balls: v.balls.filter((b) => b.delay <= 0).map((b) => ({ x: b.x, z: b.z })),
  });
  if (v.replayFrames.length > 70) v.replayFrames.shift();
}

function keepReplay(v, label, focusId) {
  v.replay = { label, focusId, frames: v.replayFrames.slice(-60), playerId: v.player.id, final: label.startsWith('THE') };
}

function sample(v) {
  v.sampleClock = (v.sampleClock ?? 1) + 0;
  const sec = Math.floor(v.time);
  if (v.samples.length && v.samples[v.samples.length - 1].sec === sec) return;
  const t = v.target;
  v.samples.push({ sec, hull: v.player.hull / v.player.maxHull, crew: v.player.crew / v.player.maxCrew, enemy: t ? t.hull / t.maxHull : null });
}

/** Is the ship upwind of the other, holding the weather gauge? */
export function holdsWeatherGauge(v, a, b) {
  return Math.abs(angleDiff(bearing(b.x, b.z, a.x, a.z), v.wind.from)) < 1.05;
}

/** The moment in three cards: the seamanship, the gunnery and the crew, in sea terms and numbers. */
export function describeMoment(v) {
  const p = v.player;
  const t = v.target;
  const knots = (p.speed * 0.62).toFixed(1);
  const sail = { title: `${p.pointOfSail?.name ?? 'UNDER WAY'} ${Math.round(p.offWind ?? 0)}° · ${knots} KN`, lines: [`${Math.round(v.wind.knots)}-knot wind, ${['sails furled', 'battle sail', 'full sail'][p.sail]}: ${Math.round((p.sailEff ?? 0) * 100)}% of its drive.`] };
  if (t && !t.sunk) {
    const gauge = holdsWeatherGauge(v, p, t);
    sail.lines.push(gauge ? 'Weather gauge: upwind of her, she must beat up to reach you.' : `She holds the weather gauge, ${Math.round(dist(p.x, p.z, t.x, t.z))} yd upwind.`);
  }
  let guns = { title: 'GUNS LOADED', lines: ['No target in sight: run down on the next sail.'] };
  const lb = v.lastBroadside;
  if (lb && v.time - lb.t < 7) {
    const side = lb.side === 'port' ? 'Port' : 'Starboard';
    const after = t ? Math.round((t.hull / t.maxHull) * 100) : 0;
    const before = Math.round((lb.targetHull ?? 1) * 100);
    guns = lb.told
      ? { title: `${lb.hits}/${p.cls.guns} HITS · HULL ${before}→${after}%`, lines: [`${side} broadside at ${lb.range} yd, odds ${Math.round(lb.chance * 100)}%.`, lb.safe ? 'Fired from outside her arc: she cannot answer.' : 'Her guns bear on you too.'] }
      : lb.hits > 0
        ? { title: `${lb.hits}/${p.cls.guns} HITS · HULL ${before}→${after}%`, lines: [`${side} broadside at ${lb.range} yd, odds ${Math.round(lb.chance * 100)}%.`, lb.safe ? 'Fired from outside her arc: she cannot answer.' : 'Her guns bear on you too.'] }
        : { title: `BROADSIDE · ${p.cls.guns} GUNS · ${lb.range} YD`, lines: [`${side} battery, odds ${Math.round(lb.chance * 100)}%.`, lb.safe ? 'Fired from outside her arc: she cannot answer.' : 'Her guns bear on you too.'] };
  } else if (t && !t.sunk) {
    const side = bestSide(v) ?? 'starboard';
    const odds = Math.round(hitChance(p, side, t, v) * 100);
    guns = { title: `${Math.round(dist(p.x, p.z, t.x, t.z))} YD · HIT ${odds}%`, lines: [odds ? `${side === 'port' ? 'Port' : 'Starboard'} guns bear on the ${t.cls.name}.` : 'Turn to bring a battery to bear.', `She mounts ${t.cls.guns * 2} guns, hull at ${Math.round((t.hull / t.maxHull) * 100)}%.`] };
  }
  const hold = Object.entries(p.cargo).filter(([, q]) => q > 0).map(([g, q]) => `${q} ${GOODS[g].name.toLowerCase()}`).slice(0, 2).join(', ');
  const crew = { title: `${p.crew} HANDS · HOLD ${Math.round(clamp(p.cargoLoad, 0, 1.3) * 100)}%`, lines: [`Morale ${Math.round(v.morale)} · hold: ${hold || 'empty'}.`], portraits: true };
  return [sail, guns, crew];
}

/** Three orders for the moment, each with its odds and its risk. */
export function tacticalOptions(v) {
  const p = v.player;
  const t = v.target;
  if (!t) return [];
  const side = bestSide(v) ?? 'starboard';
  const chance = Math.round(hitChance(p, side, t, v) * 100);
  const theirSide = angleDiff(bearing(t.x, t.z, p.x, p.z), t.heading) >= 0 ? 'starboard' : 'port';
  const exposed = !t.struck && inArc(t, theirSide, p);
  const odds = p.crew / Math.max(1, t.crew * (t.struck ? 0.25 : 1));
  return [
    { key: '1', name: chance > 0 ? `${side === 'port' ? 'PORT' : 'STARBOARD'} BROADSIDE NOW` : `SWING TO ${side === 'port' ? 'PORT' : 'STARBOARD'} GUNS`, odds: chance > 0 ? `hit ${chance}%` : 'turn to bear', risk: exposed ? 'TRADES FIRE' : 'LOW RISK', level: exposed ? 1 : 0 },
    { key: '2', name: 'TAKE THE WEATHER GAUGE', odds: 'circle upwind', risk: 'SAFE', level: 0 },
    { key: '3', name: 'BOARD HER', odds: `crew ${p.crew} vs ${t.struck ? Math.round(t.crew * 0.25) : t.crew}`, risk: odds > 1.3 ? 'PRIZE ×2' : odds > 0.9 ? 'RISKY · PRIZE ×2' : 'DEADLY', level: odds > 1.3 ? 0 : odds > 0.9 ? 1 : 2 },
  ];
}

/** Why the voyage was lost, and what would have saved it. */
export function analyseDefeat(v) {
  const by = {};
  for (const d of v.damageLog) by[d.cause] = (by[d.cause] ?? 0) + d.amount;
  const count = (c) => v.damageLog.filter((d) => d.cause === c).length;
  const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] ?? v.outcome?.why;
  const t = v.ships.find((s) => s !== v.player && s.hitsTaken >= 0 && s.temper !== 'merchant');
  const table = {
    raked: { reason: `Raked ${count('raked')} times: shots ran the length of your deck from bow or stern.`, fix: 'Never cross ahead of or behind her guns: turn your bow toward her as she swings, then show your broadside.' },
    broadside: { reason: `Traded broadsides with ${t ? `a ${t.cls.guns * 2}-gun ${t.cls.name}` : 'heavier guns'} (you carry ${v.player.cls.guns * 2}).`, fix: 'Fight from her bow or stern quarter where her arc cannot bear, or press 2 to take the weather gauge first.' },
    aground: { reason: `Ran onto the reefs ${count('aground')} times.`, fix: 'Keep outside the dashed sounding rings on the chart; reef to battle sail near the shoals.' },
    storm: { reason: 'Full sail in a gale tore the canvas and strained the hull.', fix: 'Press S to reef to battle sail when the wind tops 22 knots, or fit Storm Canvas.' },
    boarded: { reason: 'Boarded by a larger crew.', fix: 'Keep moving and fire grapeshot into their deck before they close; Boarding Pikes help.' },
    boarding: { reason: 'Your boarding party was thrown back.', fix: 'Board only struck ships or crews smaller than yours: watch the crew odds on order 3.' },
    sunk: { reason: 'The hull gave way under fire.', fix: 'Keep your stern out of their arc and repair between fights.' },
    abandoned: { reason: 'You broke off and left the contract unfinished.', fix: 'Fit an upgrade in the shipyard (Y on the chart) and try again: every contract can be sailed again.' },
    crew: { reason: 'Too few hands left to work the ship.', fix: 'Avoid grapeshot ranges and refill hands in port.' },
  };
  return { cause: top, ...(table[top] ?? table.sunk) };
}

/** Close the books: prize, damage, crew, records, the change from last voyage, and three offers. */
export function settleVoyage(v) {
  const c = v.campaign;
  const p = v.player;
  const win = !!v.outcome?.win;
  const lootValue = cargoValue(v.loot, v.contract.port);
  const reward = win ? v.contract.reward : 0;
  const goldGain = reward + v.coin;
  const crewLost = Math.max(0, v.startCrew - p.crew);
  const damagePct = Math.round((1 - Math.max(0, p.hull) / p.maxHull) * 100);
  const prev = c.history[c.history.length - 1] ?? null;
  const entry = { contract: v.contract.id, name: v.contract.name, win, lootValue, gold: goldGain, damagePct, crewLost, secs: Math.round(v.time), hits: v.stats.hits, shots: v.stats.shots };
  c.history.push(entry);
  if (c.history.length > 30) c.history.shift();
  c.records.voyages++;
  c.records[win ? 'wins' : 'losses']++;
  c.records.prizes += v.stats.prizes;
  c.records.sunk += v.stats.sunk;
  c.records.shots += v.stats.shots;
  c.records.hits += v.stats.hits;
  c.records.goldEarned += goldGain;
  c.records.bestHaul = Math.max(c.records.bestHaul, lootValue + goldGain);
  c.gold += goldGain;
  if (win) c.done[v.contract.id] = true;
  for (const [g, q] of Object.entries(v.loot)) c.cargo[g] = (c.cargo[g] ?? 0) + q;
  if (v.contract.cargo && win) for (const [g, q] of Object.entries(v.contract.cargo)) c.cargo[g] = Math.max(0, (c.cargo[g] ?? 0) - q);
  c.hullPct = win ? Math.max(0.4, p.hull / p.maxHull) : 0.6;
  c.crew.hands = Math.max(12, p.crew - 6);
  shiftMorale(c.crew, win ? 6 : -10);
  c.day += Math.max(1, Math.round(v.time / 60));
  const cargoCount = Object.values(v.loot).reduce((a, b) => a + b, 0);
  return {
    win, why: v.outcome?.why, contract: v.contract, lootValue, loot: { ...v.loot }, cargoCount, reward, coin: v.coin, goldGain, crewLost, damagePct,
    samples: v.samples, log: v.log.slice(-8), replay: v.replay, stats: { ...v.stats }, defeat: win ? null : analyseDefeat(v), secs: Math.round(v.time),
    diff: prev ? { loot: lootValue + goldGain - (prev.lootValue + prev.gold), damage: damagePct - prev.damagePct, crew: crewLost - prev.crewLost, prevName: prev.name } : null,
    goods: GOODS,
  };
}
