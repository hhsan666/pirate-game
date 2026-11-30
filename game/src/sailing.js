// Wind and sail: the angle between the bow and the wind sets the speed, the helm answers at once,
// cargo weighs the hull down, and torn canvas slows her. The swell rocks the ship but never steers it.
import { clamp, lerp, wrapAngle, noise1, toDeg } from './rng.js';

/** Speed fraction by degrees off the wind, for square rigs and fore-and-aft rigs (they point higher). */
const POLAR = {
  square: [[0, 0], [30, 0.03], [45, 0.3], [60, 0.64], [90, 0.95], [120, 1], [150, 0.92], [180, 0.8]],
  foreaft: [[0, 0], [30, 0.1], [45, 0.56], [60, 0.82], [90, 1], [120, 0.93], [150, 0.78], [180, 0.64]],
};

export const POINTS_OF_SAIL = [
  { max: 32, name: 'IN IRONS', hint: 'bear away: the wind is on the bow' },
  { max: 66, name: 'CLOSE-HAULED', hint: 'pinching upwind' },
  { max: 112, name: 'BEAM REACH', hint: 'fastest point of sail' },
  { max: 152, name: 'BROAD REACH', hint: 'wind on the quarter' },
  { max: 181, name: 'RUNNING', hint: 'wind from astern' },
];

export const SAIL_PLAN = [
  { name: 'FURLED', power: 0 },
  { name: 'BATTLE SAIL', power: 0.62 },
  { name: 'FULL SAIL', power: 1 },
];

export function angleOffWind(heading, windFrom) {
  return Math.abs(toDeg(wrapAngle(heading - windFrom)));
}

export function sailEfficiency(offDeg, rig) {
  const table = POLAR[rig] ?? POLAR.square;
  for (let i = 1; i < table.length; i++) {
    const [a1, v1] = table[i];
    if (offDeg <= a1) {
      const [a0, v0] = table[i - 1];
      return lerp(v0, v1, (offDeg - a0) / (a1 - a0));
    }
  }
  return table[table.length - 1][1];
}

export const pointOfSail = (offDeg) => POINTS_OF_SAIL.find((p) => offDeg < p.max) ?? POINTS_OF_SAIL[4];

/** The wind of one voyage: a base direction that drifts, gusts, and backs or veers at set times. */
export class ShiftingWind {
  constructor({ fromDeg = 45, knots = 14, gust = 0.25, shifts = [], seed = 1 }) {
    this.base = (fromDeg * Math.PI) / 180;
    this.baseKnots = knots;
    this.gust = gust;
    this.shifts = shifts.map((s) => ({ ...s, done: false }));
    this.seed = seed;
    this.t = 0;
    this.offset = 0;
    this.from = this.base;
    this.knots = knots;
    this.lastShift = null;
  }

  update(dt) {
    this.t += dt;
    for (const s of this.shifts) {
      if (!s.done && this.t >= s.at) {
        s.done = true;
        this.lastShift = { by: s.byDeg, t: this.t };
      }
      if (s.done) continue;
    }
    const target = this.shifts.filter((s) => s.done).reduce((sum, s) => sum + (s.byDeg * Math.PI) / 180, 0);
    this.offset = lerp(this.offset, target, clamp(dt * 0.4, 0, 1));
    const drift = (noise1(this.t * 0.03, this.seed) - 0.5) * 0.5;
    this.from = wrapAngle(this.base + this.offset + drift);
    this.knots = this.baseKnots * (1 - this.gust * 0.5 + this.gust * noise1(this.t * 0.2, this.seed + 9));
  }
}

/** One step of a hull through the water: speed from the wind angle, turning from the helm, heel and wake. */
export function stepShipMotion(ship, wind, dt) {
  const cls = ship.cls;
  const off = angleOffWind(ship.heading, wind.from);
  ship.offWind = off;
  ship.pointOfSail = pointOfSail(off);
  ship.sailEff = sailEfficiency(off, cls.rig);
  const windFactor = clamp(wind.knots / 16, 0.45, 1.45);
  const power = SAIL_PLAN[ship.sail].power;
  const loadDrag = 1 - 0.32 * clamp(ship.cargoLoad ?? 0, 0, 1);
  const target =
    cls.speed * ship.mods.speed * ship.sailEff * power * windFactor * loadDrag * (1 - 0.55 * ship.sailDamage) * (ship.shoal ? 0.45 : 1);
  ship.speed = lerp(ship.speed, target, clamp(dt * (target > ship.speed ? 0.45 : 0.7), 0, 1));
  // The rudder bites harder with way on, but she always answers a little.
  const bite = clamp(0.4 + (0.6 * ship.speed) / (cls.speed * 0.7), 0.4, 1);
  ship.turnRate = lerp(ship.turnRate, ship.rudder * cls.turn * ship.mods.turn * bite, clamp(dt * 7, 0, 1));
  ship.heading = wrapAngle(ship.heading + ship.turnRate * dt);
  const lee = wind.from + Math.PI;
  const leeway = 0.9 * power * (1 - ship.sailEff) * windFactor;
  ship.vx = Math.sin(ship.heading) * ship.speed + Math.sin(lee) * leeway;
  ship.vz = Math.cos(ship.heading) * ship.speed + Math.cos(lee) * leeway;
  ship.x += ship.vx * dt;
  ship.z += ship.vz * dt;
  const windSide = Math.sign(wrapAngle(wind.from - ship.heading)) || 1;
  const heelTarget = -windSide * 0.16 * power * windFactor * Math.sin((off * Math.PI) / 180) - ship.turnRate * 0.22;
  ship.heel = lerp(ship.heel, heelTarget, clamp(dt * 1.8, 0, 1));
  ship.wakeClock += dt;
  if (ship.wakeClock > 0.15 && ship.speed > 1) {
    ship.wakeClock = 0;
    ship.wake.push({ x: ship.x - Math.sin(ship.heading) * cls.length * 0.45, z: ship.z - Math.cos(ship.heading) * cls.length * 0.45, age: 0, w: cls.beam * 0.5 });
    if (ship.wake.length > 48) ship.wake.shift();
  }
  for (const w of ship.wake) w.age += dt;
}

/** Turn toward a wanted heading, never pointing closer than 42 degrees to the wind (a ship tacks instead). */
export function steerToward(ship, wanted, wind) {
  let h = wanted;
  const off = wrapAngle(h - wind.from);
  if (Math.abs(off) < 0.74) h = wind.from + (off >= 0 ? 0.74 : -0.74);
  const err = wrapAngle(h - ship.heading);
  ship.rudder = clamp(err * 2.4, -1, 1);
  return err;
}

/** Swell for the camera and hulls: small pitch and roll from layered noise, never applied to the helm. */
export function swellAt(t, x, z, storm) {
  const amp = storm ? 2.6 : 1;
  return {
    bob: (Math.sin(t * 1.1 + x * 0.02) * 0.35 + Math.sin(t * 0.7 + z * 0.015) * 0.25) * amp,
    pitch: Math.sin(t * 0.9 + z * 0.01) * 0.03 * amp,
    roll: Math.sin(t * 0.75 + x * 0.012) * 0.035 * amp,
  };
}
