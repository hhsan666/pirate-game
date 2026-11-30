// The ships of the Lanternwake Shoals: eight hull classes with their own silhouettes, four flags,
// and the enemy captain's mind, a state machine you can read on the HUD.
import { clamp, dist, bearing, wrapAngle, angleDiff } from './rng.js';
import { steerToward, SAIL_PLAN } from './sailing.js';

/** Hull, rig and guns per class. masts: position along the hull (0 stern, 1 bow), height, rig. */
export const SHIP_CLASSES = {
  cutter: { name: 'Cutter', length: 16, beam: 5, freeboard: 1.6, castle: 0, speed: 17, turn: 0.75, hull: 60, crew: 18, guns: 3, gunRange: 150, hold: 24, rig: 'foreaft', jib: true, masts: [{ at: 0.55, h: 16, rig: 'gaff' }] },
  sloop: { name: 'Sloop', length: 21, beam: 6.4, freeboard: 1.9, castle: 0.7, speed: 16, turn: 0.66, hull: 110, crew: 46, guns: 5, gunRange: 165, hold: 40, rig: 'foreaft', jib: true, masts: [{ at: 0.56, h: 21, rig: 'gafftop' }] },
  schooner: { name: 'Schooner', length: 24, beam: 6.2, freeboard: 1.9, castle: 0, speed: 16.5, turn: 0.58, hull: 115, crew: 40, guns: 6, gunRange: 165, hold: 50, rig: 'foreaft', jib: true, masts: [{ at: 0.68, h: 19, rig: 'gaff' }, { at: 0.38, h: 22, rig: 'gaff' }] },
  brigantine: { name: 'Brigantine', length: 27, beam: 7.6, freeboard: 2.3, castle: 0.9, speed: 14.5, turn: 0.52, hull: 160, crew: 70, guns: 7, gunRange: 175, hold: 70, rig: 'square', jib: true, masts: [{ at: 0.68, h: 23, rig: 'square' }, { at: 0.38, h: 24, rig: 'gafftop' }] },
  brig: { name: 'War Brig', length: 29, beam: 8.2, freeboard: 2.5, castle: 1, speed: 13.5, turn: 0.47, hull: 190, crew: 90, guns: 9, gunRange: 180, hold: 60, rig: 'square', jib: true, masts: [{ at: 0.68, h: 24, rig: 'square' }, { at: 0.36, h: 26, rig: 'square' }] },
  xebec: { name: 'Xebec', length: 27, beam: 6.6, freeboard: 2, castle: 0.5, speed: 16.5, turn: 0.6, hull: 135, crew: 84, guns: 7, gunRange: 165, hold: 45, rig: 'foreaft', jib: false, masts: [{ at: 0.8, h: 17, rig: 'lateen' }, { at: 0.52, h: 22, rig: 'lateen' }, { at: 0.22, h: 15, rig: 'lateen' }] },
  frigate: { name: 'Frigate', length: 37, beam: 10, freeboard: 3, castle: 1.4, speed: 13, turn: 0.42, hull: 290, crew: 160, guns: 14, gunRange: 195, hold: 90, rig: 'square', jib: true, masts: [{ at: 0.75, h: 28, rig: 'square' }, { at: 0.5, h: 32, rig: 'square' }, { at: 0.25, h: 26, rig: 'gafftop' }] },
  galleon: { name: 'Galleon', length: 39, beam: 12, freeboard: 3.4, castle: 3.6, foreCastle: 1.8, speed: 10, turn: 0.33, hull: 350, crew: 180, guns: 16, gunRange: 185, hold: 160, rig: 'square', jib: true, masts: [{ at: 0.75, h: 26, rig: 'square' }, { at: 0.5, h: 30, rig: 'square' }, { at: 0.23, h: 22, rig: 'lateen' }] },
};

export const FACTIONS = {
  player: { name: 'Cinderkeel', hull: '#4a3a33', trim: '#e2732d', sail: '#f1e4c4', mark: '#d4502a', flag: '#d4502a' },
  tithe: { name: 'Gilded Tithe', hull: '#e9e2d0', trim: '#c79a22', sail: '#e3b94e', mark: '#7a1f1f', flag: '#c79a22' },
  mourngull: { name: 'Mourngull Raiders', hull: '#3a3e46', trim: '#9c2f2f', sail: '#8a1a1a', mark: '#1b1717', flag: '#8a1a1a' },
  brinewick: { name: 'Brinewick Traders', hull: '#6e4b2e', trim: '#2f7069', sail: '#b9894a', mark: '#2f7069', flag: '#2f7069' },
};

export const CAPTAIN_STATES = ['PATROL', 'CHASE', 'BROADSIDE', 'FLEE', 'BOARD', 'STRUCK'];

const SHIP_NAMES = {
  tithe: ['Steadfast Ledger', 'Gilded Abacus', 'Prudent Halloway', 'Sum of Mercy', 'Tallied Dawn', 'Admiral Quillon'],
  mourngull: ["Widow's Gull", 'Red Lament', 'Scald Crow', 'Ninth Bell', 'Marrow Kite'],
  brinewick: ['Salt Maiden', 'Patient Kettle', 'Tallow Rose', 'Good Barrel', 'Ninefold Hope', 'Copper Hen'],
  player: ['Cinderkeel'],
};

const TEMPERS = {
  merchant: { fleeAt: 1.01, strikeAt: 0.6, sight: 420 },
  warship: { fleeAt: 0.22, strikeAt: 0.16, sight: 520 },
  raider: { fleeAt: 0.18, strikeAt: 0.1, sight: 560 },
};

let nextId = 1;

export function createShip({ cls, faction, x, z, heading, temper = 'warship', name, target = false, cargo = {}, mods = {} }) {
  const c = SHIP_CLASSES[cls];
  const t = TEMPERS[temper];
  const names = SHIP_NAMES[faction];
  const id = nextId++;
  const m = { speed: 1, turn: 1, hull: 1, reload: 1, accuracy: faction === 'player' ? 1 : 0.78, range: 1, arc: 1, damage: 1, boarding: 1, ...mods };
  return {
    id, cls: c, clsKey: cls, faction, side: FACTIONS[faction], name: name ?? names[id % names.length],
    x, z, heading, speed: 0, vx: 0, vz: 0, rudder: 0, turnRate: 0, sail: 2, heel: 0,
    hull: c.hull * m.hull, maxHull: c.hull * m.hull, sailDamage: 0, crew: c.crew, maxCrew: c.crew,
    reload: { port: 0, starboard: 0 }, mods: m, cargo: { ...cargo }, cargoLoad: 0,
    temper, fleeAt: t.fleeAt, strikeAt: t.strikeAt, sightRange: t.sight, target,
    state: 'PATROL', stateTime: 0, struck: false, sunk: false, sinkT: 0, captured: false, shoal: false,
    wake: [], wakeClock: 0, waypoint: null, hitsTaken: 0, fireCooldown: 0, flash: 0,
  };
}

/** The enemy captain decides: patrol, chase, swing the broadside, flee, board, or strike colours. */
export function thinkEnemyCaptain(ship, v, dt) {
  const p = v.player;
  if (ship.sunk || ship.captured) return;
  ship.stateTime += dt;
  if (ship.struck) {
    ship.state = 'STRUCK';
    ship.sail = 0;
    ship.rudder = 0;
    return;
  }
  const d = dist(ship.x, ship.z, p.x, p.z);
  const toPlayer = bearing(ship.x, ship.z, p.x, p.z);
  const hullPct = ship.hull / ship.maxHull;
  const range = ship.cls.gunRange * ship.mods.range;
  let s = ship.state;
  const seen = d < (v.weather === 'fog' ? Math.min(300, ship.sightRange) : ship.sightRange) || ship.hitsTaken > 0;
  if (s === 'PATROL' && seen) s = ship.temper === 'merchant' ? 'FLEE' : 'CHASE';
  if (s === 'CHASE' && d < range * 0.92) s = 'BROADSIDE';
  if (s === 'BROADSIDE' && d > range * 1.4) s = 'CHASE';
  if ((s === 'CHASE' || s === 'BROADSIDE' || s === 'BOARD') && hullPct < ship.fleeAt) s = 'FLEE';
  if (s === 'BROADSIDE' && ship.temper === 'raider' && d < 90 && ship.crew > p.crew * 1.3) s = 'BOARD';
  if (s === 'BOARD' && (d > 140 || ship.crew <= p.crew)) s = 'BROADSIDE';
  const cornered = ship.temper === 'merchant' && d < 70 && ship.stateTime > 6;
  if (s === 'FLEE' && ((hullPct < ship.strikeAt && d < 260) || cornered)) {
    ship.struck = true;
    s = 'STRUCK';
    v.events.push({ type: 'struck', ship });
  }
  if (s !== ship.state) {
    ship.state = s;
    ship.stateTime = 0;
  }
  let wanted = ship.heading;
  if (s === 'PATROL') {
    if (!ship.waypoint || dist(ship.x, ship.z, ship.waypoint.x, ship.waypoint.z) < 60) {
      const a = v.rng.range(0, Math.PI * 2);
      ship.waypoint = { x: ship.x + Math.sin(a) * 400, z: ship.z + Math.cos(a) * 400 };
    }
    wanted = bearing(ship.x, ship.z, ship.waypoint.x, ship.waypoint.z);
    ship.sail = 1;
  } else if (s === 'CHASE') {
    const lead = clamp(d / Math.max(4, ship.speed + 4), 0, 6);
    wanted = bearing(ship.x, ship.z, p.x + p.vx * lead, p.z + p.vz * lead);
    ship.sail = 2;
  } else if (s === 'BROADSIDE') {
    const side = pickBroadsideSide(ship, toPlayer);
    wanted = toPlayer - (side === 'starboard' ? Math.PI / 2 : -Math.PI / 2);
    if (d > range * 0.75) wanted += side === 'starboard' ? 0.35 : -0.35;
    if (d < 55) wanted -= side === 'starboard' ? 0.45 : -0.45;
    ship.sail = 1;
  } else if (s === 'FLEE') {
    wanted = bestEscapeHeading(ship, toPlayer + Math.PI, v.wind);
    ship.sail = 2;
  } else if (s === 'BOARD') {
    wanted = bearing(ship.x, ship.z, p.x + p.vx, p.z + p.vz);
    ship.sail = 2;
    if (d < 24 && !v.boarding) v.startBoarding(ship, false);
  }
  steerToward(ship, avoidIslands(ship, v, wanted), v.wind);
}

function pickBroadsideSide(ship, toPlayer) {
  const rel = angleDiff(toPlayer, ship.heading);
  const preferred = rel >= 0 ? 'starboard' : 'port';
  const other = preferred === 'starboard' ? 'port' : 'starboard';
  return ship.reload[preferred] > 1.5 && ship.reload[other] <= 0 ? other : preferred;
}

function bestEscapeHeading(ship, away, wind) {
  let best = away;
  let bestScore = -1;
  for (let k = -4; k <= 4; k++) {
    const h = away + k * 0.22;
    const off = Math.abs(wrapAngle(h - wind.from));
    const eff = off < 0.7 ? 0 : Math.sin(Math.min(off, 2.1)) * 0.9 + 0.1;
    const score = eff - Math.abs(k) * 0.05;
    if (score > bestScore) {
      bestScore = score;
      best = h;
    }
  }
  return best;
}

/** Look one long cable ahead; if a reef lies there, bear off to the side away from it. */
export function avoidIslands(ship, v, wanted) {
  for (const isl of v.islands) {
    const ax = ship.x + Math.sin(wanted) * 120;
    const az = ship.z + Math.cos(wanted) * 120;
    if (dist(ax, az, isl.x, isl.z) < isl.r + 45) {
      const toIsl = bearing(ship.x, ship.z, isl.x, isl.z);
      return wanted + (angleDiff(wanted, toIsl) >= 0 ? 0.9 : -0.9);
    }
  }
  return wanted;
}

export function shipWeight(ship) {
  return Object.values(ship.cargo).reduce((a, b) => a + b, 0);
}

export const sailName = (ship) => SAIL_PLAN[ship.sail].name;
