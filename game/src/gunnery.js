// Broadsides: the arc each battery covers on the water, the odds of a hit, rippling fire,
// cannonballs in flight, raking shots, splinters, sinking, striking colours and boarding.
import { clamp, dist, bearing, angleDiff } from './rng.js';
import { playCannon, playSplash, playTimberCrack } from './sound.js';

const ARC_HALF = 0.5; // radians either side of the beam (about 29 degrees)
const BALL_SPEED = 200;
const GRAVITY = 32;

export const SHOT_TYPES = {
  round: { name: 'ROUND SHOT', hull: 5.5, sails: 0.008, crew: 0.35 },
  chain: { name: 'CHAIN SHOT', hull: 1.5, sails: 0.045, crew: 0.15 },
  grape: { name: 'GRAPESHOT', hull: 1, sails: 0.01, crew: 1.4 },
};

/** The water a battery can reach: its centre bearing, half width and range. */
export function cannonArc(ship, side) {
  const sign = side === 'starboard' ? 1 : -1;
  return { center: ship.heading + sign * (Math.PI / 2), half: ARC_HALF * ship.mods.arc, range: ship.cls.gunRange * ship.mods.range };
}

export function inArc(ship, side, target) {
  const arc = cannonArc(ship, side);
  const d = dist(ship.x, ship.z, target.x, target.z);
  const off = Math.abs(angleDiff(bearing(ship.x, ship.z, target.x, target.z), arc.center));
  return d <= arc.range && off <= arc.half + Math.atan2(target.cls.length * 0.4, Math.max(d, 1));
}

/** Odds that a ball strikes home: closer, broadside-on, steadier and better drilled means likelier. */
export function hitChance(ship, side, target, v) {
  if (!target || target.sunk || !inArc(ship, side, target)) return 0;
  const arc = cannonArc(ship, side);
  const d = dist(ship.x, ship.z, target.x, target.z);
  const line = bearing(ship.x, ship.z, target.x, target.z);
  const aspect = Math.abs(Math.sin(angleDiff(line, target.heading)));
  const size = 0.42 + 0.58 * aspect;
  const falloff = 1 - Math.pow(d / arc.range, 1.5) * 0.78;
  const motion = 1 - Math.min(0.2, Math.abs(target.speed) * 0.01);
  const skill = ship.mods.accuracy * (ship.morale !== undefined ? 0.8 + 0.2 * (ship.morale / 100) : 0.9);
  const swell = v.weather === 'storm' ? 0.75 : 1;
  return clamp(falloff * size * motion * skill * swell, 0.03, 0.96);
}

export function reloadTime(ship) {
  return 5.2 * ship.mods.reload * (0.7 + 0.3 * (ship.maxCrew / Math.max(8, ship.crew)) ** 0.5);
}

/** Fire one battery: guns ripple from bow to stern, each ball aimed with its own error. */
export function fireBroadside(v, ship, side, target) {
  if (ship.reload[side] > 0 || ship.sunk || ship.struck) return false;
  const chance = target ? hitChance(ship, side, target, v) : 0;
  const arc = cannonArc(ship, side);
  const guns = ship.cls.guns;
  const shot = SHOT_TYPES[ship.shot ?? 'round'];
  const fwdX = Math.sin(ship.heading);
  const fwdZ = Math.cos(ship.heading);
  const sign = side === 'starboard' ? 1 : -1;
  const sideX = Math.cos(ship.heading) * sign;
  const sideZ = -Math.sin(ship.heading) * sign;
  for (let i = 0; i < guns; i++) {
    const along = (i / Math.max(1, guns - 1) - 0.5) * ship.cls.length * 0.62;
    const mx = ship.x + fwdX * along + sideX * ship.cls.beam * 0.55;
    const mz = ship.z + fwdZ * along + sideZ * ship.cls.beam * 0.55;
    let ax, az;
    if (target && v.rng.next() < chance) {
      const lead = dist(mx, mz, target.x, target.z) / BALL_SPEED;
      const spreadAlong = (v.rng.next() - 0.5) * target.cls.length * 0.6;
      ax = target.x + target.vx * lead + Math.sin(target.heading) * spreadAlong;
      az = target.z + target.vz * lead + Math.cos(target.heading) * spreadAlong;
    } else {
      const a = arc.center + (v.rng.next() - 0.5) * arc.half * 1.6;
      const r = target ? dist(mx, mz, target.x, target.z) + v.rng.range(-45, 55) : arc.range * v.rng.range(0.55, 1);
      ax = mx + Math.sin(a) * r + v.rng.range(-18, 18);
      az = mz + Math.cos(a) * r + v.rng.range(-18, 18);
    }
    const d = Math.max(20, dist(mx, mz, ax, az));
    const t = d / BALL_SPEED;
    v.balls.push({
      x: mx, y: ship.cls.freeboard + 1.2, z: mz, vx: ((ax - mx) / d) * BALL_SPEED + ship.vx, vz: ((az - mz) / d) * BALL_SPEED + ship.vz,
      vy: (GRAVITY * t) / 2 - 0.5, from: ship, shot, delay: i * 0.07, life: t + 2, trail: [],
    });
    v.fx.push({ kind: 'smoke', x: mx + sideX * 3, y: ship.cls.freeboard + 1, z: mz + sideZ * 3, vx: sideX * 5 + ship.vx * 0.5, vy: 1.5, vz: sideZ * 5 + ship.vz * 0.5, age: -i * 0.07, life: 3.4 + v.rng.next(), size: 6 });
    v.fx.push({ kind: 'flash', x: mx + sideX * 1.5, y: ship.cls.freeboard + 1, z: mz + sideZ * 1.5, age: -i * 0.07, life: 0.16, size: 4.5 });
  }
  ship.reload[side] = reloadTime(ship);
  ship.flash = 0.25;
  const fromPlayer = dist(ship.x, ship.z, v.player.x, v.player.z);
  playCannon(fromPlayer, 0);
  if (guns > 3) playCannon(fromPlayer + 40, 0.12);
  if (ship === v.player) {
    v.shake = Math.max(v.shake, 0.6);
    v.stats.broadsides++;
    v.stats.shots += guns;
    const theirSide = target ? (angleDiff(bearing(target.x, target.z, ship.x, ship.z), target.heading) >= 0 ? 'starboard' : 'port') : 'port';
    v.lastBroadside = { t: v.time, side, chance, target: target?.id ?? null, hits: 0, range: target ? Math.round(dist(ship.x, ship.z, target.x, target.z)) : 0, targetHull: target ? target.hull / target.maxHull : null, safe: target ? target.struck || !inArc(target, theirSide, ship) : true };
    v.banners.push({ text: 'BROADSIDE!', sub: `${guns} guns from ${side} · hit chance ${Math.round(chance * 100)}%`, color: '#ffb35c', t: 0 });
    if (v.banners.length > 2) v.banners.shift();
  }
  return true;
}

/** Move every ball; a ball that meets a hull or rigging strikes it, one that meets the sea splashes. */
export function updateCannonballs(v, dt) {
  for (const b of v.balls) {
    if (b.delay > 0) {
      b.delay -= dt;
      continue;
    }
    b.life -= dt;
    b.trail.push({ x: b.x, y: b.y, z: b.z });
    if (b.trail.length > 12) b.trail.shift();
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.y += b.vy * dt;
    b.vy -= GRAVITY * dt;
    for (const s of v.ships) {
      if (s === b.from || s.sunk) continue;
      const dx = b.x - s.x;
      const dz = b.z - s.z;
      const lx = dx * Math.cos(s.heading) - dz * Math.sin(s.heading);
      const lz = dx * Math.sin(s.heading) + dz * Math.cos(s.heading);
      const e = (lx / (s.cls.beam * 0.55)) ** 2 + (lz / (s.cls.length * 0.5)) ** 2;
      if (e < 1 && b.y < s.cls.freeboard + 2.5) {
        strikeHull(v, b, s);
        b.dead = true;
        break;
      }
      if (e < 1.3 && b.y >= s.cls.freeboard + 2.5 && b.y < s.cls.masts[0].h) {
        s.sailDamage = clamp(s.sailDamage + b.shot.sails * 1.4, 0, 0.9);
        b.from === v.player && v.stats.hits++;
        v.fx.push({ kind: 'splinter', x: b.x, y: b.y, z: b.z, vx: b.vx * 0.05, vy: 2, vz: b.vz * 0.05, age: 0, life: 1.2, size: 1.2 });
      }
    }
    if (!b.dead && b.y <= 0) {
      b.dead = true;
      v.fx.push({ kind: 'splash', x: b.x, y: 0, z: b.z, age: 0, life: 1.1, size: 3.5 });
      playSplash(dist(b.x, b.z, v.player.x, v.player.z));
    }
    if (b.life <= 0) b.dead = true;
  }
  v.balls = v.balls.filter((b) => !b.dead);
}

function strikeHull(v, b, s) {
  const travel = Math.atan2(b.vx, b.vz);
  const raking = Math.abs(Math.cos(angleDiff(travel, s.heading))) > 0.82;
  const mult = (raking ? 1.7 : 1) * b.from.mods.damage;
  const dmg = b.shot.hull * mult;
  s.hull -= dmg;
  s.hitsTaken++;
  let lost = 0;
  if (v.rng.next() < b.shot.crew * (raking ? 2 : 1)) lost = 1 + (v.rng.next() < 0.3 ? 1 : 0);
  s.crew = Math.max(0, s.crew - lost);
  s.flash = 0.2;
  for (let i = 0; i < 7; i++) {
    v.fx.push({ kind: 'splinter', x: b.x, y: s.cls.freeboard, z: b.z, vx: v.rng.range(-9, 9), vy: v.rng.range(4, 12), vz: v.rng.range(-9, 9), age: 0, life: 1.4, size: 0.9 });
  }
  v.fx.push({ kind: 'smoke', x: b.x, y: s.cls.freeboard, z: b.z, vx: 0, vy: 2, vz: 0, age: 0, life: 2.2, size: 3.5, dark: true });
  v.fx.push({ kind: 'text', x: b.x, y: s.cls.freeboard + 6, z: b.z, age: 0, life: 1.3, text: raking ? `RAKED −${Math.round(dmg)}` : `−${Math.round(dmg)}` });
  playTimberCrack();
  v.fx.push({ kind: 'flash', x: b.x, y: s.cls.freeboard + 1, z: b.z, age: 0, life: 0.3, size: 7 });
  if (b.from === v.player) {
    v.stats.hits++;
    if (raking) v.stats.rakes++;
    const lb = v.lastBroadside;
    if (lb) {
      lb.hits++;
      lb.damage = (lb.damage ?? 0) + dmg;
      const head = v.banners.find((x) => x.text.startsWith('BROADSIDE!'));
      if (head) {
        head.text = `BROADSIDE! ${lb.hits} HIT${lb.hits > 1 ? 'S' : ''}`;
        head.sub = `${lb.hits} of ${v.player.cls.guns} balls home · −${Math.round(lb.damage)} hull${raking ? ' · RAKED' : ''}`;
        head.t = Math.min(head.t, 0.3);
      }
    }
  }
  if (s === v.player) {
    v.shake = Math.max(v.shake, raking ? 1.1 : 0.7);
    v.damageLog.push({ t: v.time, cause: raking ? 'raked' : 'broadside', amount: dmg, by: b.from.id, crew: lost });
    if (lost && v.rng.next() < 0.25) v.woundOfficer();
  }
  if (s.hull <= 0) sinkShip(v, s, b.from);
  else if (!s.struck && s !== v.player && s.hull / s.maxHull < s.strikeAt && v.rng.next() < 0.5) {
    s.struck = true;
    v.events.push({ type: 'struck', ship: s, by: b.from });
  }
}

export function sinkShip(v, s, by) {
  if (s.sunk) return;
  s.sunk = true;
  s.hull = 0;
  s.sinkT = 0;
  v.events.push({ type: 'sunk', ship: s, by });
  for (let i = 0; i < 26; i++) {
    v.fx.push({ kind: 'splinter', x: s.x + v.rng.range(-8, 8), y: 2, z: s.z + v.rng.range(-8, 8), vx: v.rng.range(-14, 14), vy: v.rng.range(6, 20), vz: v.rng.range(-14, 14), age: 0, life: 2.2, size: 1.4 });
  }
  for (let i = 0; i < 6; i++) {
    v.fx.push({ kind: 'smoke', x: s.x + v.rng.range(-6, 6), y: 3, z: s.z + v.rng.range(-6, 6), vx: 0, vy: 3, vz: 0, age: -i * 0.3, life: 5, size: 8, dark: true });
  }
}

/** Grapples away: crews meet on deck. A struck ship gives up its hold; a fighting one must be overrun. */
export function resolveBoarding(v, attacker, defender) {
  const pBoard = attacker === v.player ? attacker.mods.boarding * (0.65 + v.morale / 200) : 1;
  const dBoard = defender === v.player ? defender.mods.boarding * (0.65 + v.morale / 200) : 1;
  const atk = attacker.crew * pBoard * v.rng.range(0.85, 1.15);
  const def = defender.crew * dBoard * (defender.struck ? 0.25 : 1) * v.rng.range(0.85, 1.15);
  const won = atk > def;
  const atkLoss = Math.round(Math.min(attacker.crew * 0.5, def * (won ? 0.18 : 0.3)));
  const defLoss = Math.round(Math.min(defender.crew, atk * (won ? 0.45 : 0.15)));
  attacker.crew = Math.max(0, attacker.crew - atkLoss);
  defender.crew = Math.max(0, defender.crew - defLoss);
  return { won, atk: Math.round(atk), def: Math.round(def), atkLoss, defLoss, fought: !defender.struck };
}
