// The campaign of the Lanternwake Shoals: six ports, fourteen contracts linked on the chart,
// eight cargo goods with port prices, twenty-four shipyard upgrades, and the captain's log of records.
import { createCrew } from './crew.js';

export const PORTS = [
  { id: 'saltmarrow', name: 'Saltmarrow Haven', x: 150, y: 470, kind: 'free town', prices: { salt: 0.7, oil: 1, glass: 1.2, clove: 1.3, silk: 1.2, powder: 0.9, timber: 0.8, tea: 1.1 } },
  { id: 'gullwick', name: 'Gullwick Rock', x: 300, y: 300, kind: "smugglers' den", prices: { salt: 1.5, oil: 1.2, glass: 0.8, clove: 1.1, silk: 0.9, powder: 0.7, timber: 1.2, tea: 1 } },
  { id: 'brinefall', name: 'Brinefall Quay', x: 470, y: 470, kind: 'merchant city', prices: { salt: 1.1, oil: 0.8, glass: 1.4, clove: 0.9, silk: 1.3, powder: 1.2, timber: 1, tea: 0.8 } },
  { id: 'mourne', name: 'Mourne Light', x: 420, y: 150, kind: 'lighthouse isle', prices: { salt: 1.2, oil: 1.6, glass: 1, clove: 1.2, silk: 1, powder: 1.1, timber: 1.4, tea: 1.3 } },
  { id: 'ashenreach', name: 'Ashenreach', x: 610, y: 280, kind: 'cinder cone', prices: { salt: 1.3, oil: 1.1, glass: 0.7, clove: 1.4, silk: 1.1, powder: 1.4, timber: 1.5, tea: 1.2 } },
  { id: 'bastion', name: 'Tithe Bastion', x: 618, y: 512, kind: 'navy fortress', prices: { salt: 1, oil: 1.3, glass: 1.5, clove: 1.6, silk: 1.5, powder: 1, timber: 1.1, tea: 1.4 } },
];

export const GOODS = {
  salt: { name: 'Salt', unit: 'casks', base: 8, weight: 1 },
  oil: { name: 'Lantern Oil', unit: 'casks', base: 14, weight: 1.2 },
  glass: { name: 'Saltglass', unit: 'crates', base: 30, weight: 0.6 },
  clove: { name: 'Clove Spice', unit: 'sacks', base: 45, weight: 0.5 },
  silk: { name: 'Silk Bolts', unit: 'bolts', base: 60, weight: 0.4 },
  powder: { name: 'Black Powder', unit: 'kegs', base: 22, weight: 1.5 },
  timber: { name: 'Timber', unit: 'beams', base: 6, weight: 2 },
  tea: { name: 'Tea Bricks', unit: 'chests', base: 18, weight: 0.7 },
};

const E = (cls, faction, temper, place, extra = {}) => ({ cls, faction, temper, place, ...extra });

/** Fourteen contracts. objective: capture the marked ships, sink the hostiles, escape to the buoy, or survive the clock. */
export const CONTRACTS = [
  { id: 'first-light', name: 'First Light Run', port: 'saltmarrow', x: 190, y: 430, stars: 1, reward: 140, objective: 'capture', weather: 'clear', wind: { from: 60, knots: 13 }, requires: [], brief: 'A Brinewick cutter runs salt past the Haven. Take her.', enemies: [E('cutter', 'brinewick', 'merchant', 'near', { target: true, cargo: { salt: 18, tea: 6 }, mods: { speed: 0.42 } })] },
  { id: 'salt-gullwick', name: 'Salt for Gullwick', port: 'gullwick', x: 250, y: 360, stars: 1, reward: 170, objective: 'escape', weather: 'clear', wind: { from: 120, knots: 15 }, requires: [], brief: 'Carry 20 casks of salt to the Gullwick buoy past a Tithe patrol.', cargo: { salt: 20 }, enemies: [E('cutter', 'tithe', 'warship', 'mid'), E('schooner', 'tithe', 'warship', 'horizon')] },
  { id: 'tithe-collector', name: 'The Tithe Collector', port: 'brinefall', x: 400, y: 420, stars: 2, reward: 280, objective: 'capture', weather: 'dusk', wind: { from: 30, knots: 15 }, requires: ['first-light'], brief: 'The tax brig sails home heavy with coin. Make her strike.', enemies: [E('brig', 'tithe', 'warship', 'near', { target: true, cargo: { silk: 10, clove: 12 }, strikeAt: 0.45, mods: { hull: 0.75 } }), E('cutter', 'tithe', 'warship', 'horizon')] },
  { id: 'squall-teeth', name: 'Squall at the Teeth', port: 'gullwick', x: 330, y: 250, stars: 2, reward: 240, objective: 'survive', duration: 75, weather: 'storm', wind: { from: 200, knots: 29, shifts: [{ at: 30, byDeg: 50 }] }, requires: ['first-light'], brief: 'Ride out the squall among the reefs. Reef your sails or lose them.', enemies: [E('xebec', 'mourngull', 'raider', 'horizon')] },
  { id: 'mourngull-ambush', name: 'Mourngull Ambush', port: 'mourne', x: 450, y: 210, stars: 3, reward: 390, objective: 'sink', weather: 'clear', wind: { from: 300, knots: 17 }, requires: ['tithe-collector'], brief: 'Red sails at the Light. Sink both raiders.', enemies: [E('xebec', 'mourngull', 'raider', 'near'), E('cutter', 'mourngull', 'raider', 'mid')] },
  { id: 'lantern-oil', name: 'Lantern Oil Convoy', port: 'brinefall', x: 520, y: 400, stars: 3, reward: 460, objective: 'capture', weather: 'dusk', wind: { from: 80, knots: 16 }, requires: ['tithe-collector', 'squall-teeth'], brief: 'Three oil traders under one escort. Take the two marked hulls.', enemies: [E('brigantine', 'brinewick', 'merchant', 'near', { target: true, cargo: { oil: 40 } }), E('schooner', 'brinewick', 'merchant', 'mid', { target: true, cargo: { oil: 26, glass: 8 } }), E('cutter', 'tithe', 'warship', 'mid'), E('sloop', 'brinewick', 'merchant', 'horizon', { cargo: { oil: 18 } })] },
  { id: 'fog-brinefall', name: 'Fog off Brinefall', port: 'brinefall', x: 470, y: 520, stars: 3, reward: 410, objective: 'sink', weather: 'fog', wind: { from: 160, knots: 11 }, requires: ['squall-teeth'], brief: 'A Tithe schooner hunts smugglers in the fog. Hunt her first.', enemies: [E('schooner', 'tithe', 'warship', 'mid'), E('cutter', 'tithe', 'warship', 'horizon')] },
  { id: 'wardens-bell', name: "The Wardens' Bell", port: 'mourne', x: 380, y: 120, stars: 3, reward: 430, objective: 'survive', duration: 90, weather: 'dusk', wind: { from: 250, knots: 14 }, requires: ['mourngull-ambush'], brief: 'Guard Mourne Light while the keepers relight the lamp.', enemies: [E('cutter', 'mourngull', 'raider', 'near'), E('xebec', 'mourngull', 'raider', 'mid'), E('sloop', 'mourngull', 'raider', 'horizon')] },
  { id: 'clove-galleon', name: 'The Clove Galleon', port: 'ashenreach', x: 600, y: 330, stars: 4, reward: 820, objective: 'capture', weather: 'clear', wind: { from: 20, knots: 18 }, requires: ['lantern-oil'], brief: 'A galleon of clove and silk. Slow her with chain, then board.', enemies: [E('galleon', 'tithe', 'merchant', 'near', { target: true, cargo: { clove: 40, silk: 20 }, strikeAt: 0.35 }), E('brig', 'tithe', 'warship', 'mid')] },
  { id: 'tithe-line', name: 'Breaking the Tithe Line', port: 'bastion', x: 560, y: 522, stars: 4, reward: 660, objective: 'escape', weather: 'dusk', wind: { from: 100, knots: 17 }, requires: ['fog-brinefall'], brief: 'Run the blockade past two frigates to the open-sea buoy.', enemies: [E('frigate', 'tithe', 'warship', 'mid'), E('brig', 'tithe', 'warship', 'mid'), E('frigate', 'tithe', 'warship', 'horizon')] },
  { id: 'red-sail-duel', name: 'Red Sail Duel', port: 'mourne', x: 520, y: 140, stars: 4, reward: 720, objective: 'sink', weather: 'dusk', wind: { from: 330, knots: 19 }, requires: ['wardens-bell'], brief: 'The Mourngull flagship calls you out. Sink the xebec and her brig.', enemies: [E('xebec', 'mourngull', 'raider', 'near'), E('brig', 'mourngull', 'raider', 'mid')] },
  { id: 'ashen-smugglers', name: 'Ashenreach Smugglers', port: 'ashenreach', x: 655, y: 222, stars: 3, reward: 520, objective: 'capture', weather: 'night', wind: { from: 210, knots: 14 }, requires: ['lantern-oil'], brief: 'Smugglers slip out by lantern-light. Take the schooner.', enemies: [E('schooner', 'brinewick', 'merchant', 'mid', { target: true, cargo: { powder: 20, glass: 14 } }), E('sloop', 'mourngull', 'raider', 'near')] },
  { id: 'gilded-armada', name: 'The Gilded Armada', port: 'bastion', x: 662, y: 468, stars: 5, reward: 1250, objective: 'sink', weather: 'clear', wind: { from: 40, knots: 18 }, requires: ['clove-galleon', 'tithe-line'], brief: 'The Tithe fleet sails to burn the Haven. Break it.', enemies: [E('frigate', 'tithe', 'warship', 'near'), E('brig', 'tithe', 'warship', 'mid'), E('cutter', 'tithe', 'warship', 'mid')] },
  { id: 'last-lantern', name: 'The Last Lantern', port: 'bastion', x: 668, y: 384, stars: 5, reward: 2000, objective: 'sink', weather: 'storm', wind: { from: 290, knots: 24, shifts: [{ at: 40, byDeg: -60 }] }, requires: ['red-sail-duel', 'gilded-armada'], brief: "Admiral Quillon's frigate in a gale. End the Tithe.", enemies: [E('frigate', 'tithe', 'warship', 'near', { name: 'Admiral Quillon' }), E('frigate', 'tithe', 'warship', 'mid'), E('brig', 'tithe', 'warship', 'horizon')] },
];

/** Twenty-four shipyard upgrades in four yards. effect keys map onto ship.mods or campaign perks. */
export const UPGRADES = [
  { id: 'copper', yard: 'Hull', name: 'Copper Sheathing', cost: 180, effect: { speed: 0.08 }, text: '+8% speed' },
  { id: 'oak', yard: 'Hull', name: 'Oak Ribs', cost: 160, effect: { hull: 0.15 }, text: '+15% hull' },
  { id: 'knees', yard: 'Hull', name: 'Iron Knees', cost: 260, effect: { hull: 0.2 }, text: '+20% hull' },
  { id: 'keel', yard: 'Hull', name: 'Shoal Keel', cost: 140, effect: { shoalProof: 1 }, text: 'reefs scrape, never ground' },
  { id: 'pumps', yard: 'Hull', name: 'Chain Pumps', cost: 200, effect: { repair: 0.25 }, text: 'patch hull at sea' },
  { id: 'hold', yard: 'Hull', name: 'Deep Hold', cost: 120, effect: { hold: 0.4 }, text: '+40% cargo room' },
  { id: 'topgallant', yard: 'Rigging', name: 'Topgallant Sails', cost: 220, effect: { speed: 0.1 }, text: '+10% speed' },
  { id: 'storm-canvas', yard: 'Rigging', name: 'Storm Canvas', cost: 150, effect: { stormProof: 1 }, text: 'gales cannot tear sails' },
  { id: 'jib', yard: 'Rigging', name: 'Flying Jib', cost: 130, effect: { pointing: 1 }, text: 'sails closer to the wind' },
  { id: 'bunting', yard: 'Rigging', name: 'Silk Bunting', cost: 170, effect: { turn: 0.12 }, text: '+12% helm' },
  { id: 'glass', yard: 'Rigging', name: "Crow's-nest Glass", cost: 90, effect: { sight: 1 }, text: 'see sails farther' },
  { id: 'chain', yard: 'Guns', name: 'Chain Shot', cost: 150, effect: { chain: 1 }, text: 'shreds sails (key 4)' },
  { id: 'grape', yard: 'Guns', name: 'Grapeshot', cost: 150, effect: { grape: 1 }, text: 'sweeps decks (key 5)' },
  { id: 'long-nines', yard: 'Guns', name: 'Long Nines', cost: 240, effect: { range: 0.18 }, text: '+18% range' },
  { id: 'carronades', yard: 'Guns', name: 'Carronades', cost: 260, effect: { damage: 0.25, range: -0.08 }, text: '+25% damage, shorter' },
  { id: 'swivels', yard: 'Guns', name: 'Swivel Mounts', cost: 210, effect: { arc: 0.3 }, text: 'wider cannon arc' },
  { id: 'monkeys', yard: 'Guns', name: 'Powder Monkeys', cost: 190, effect: { reload: -0.15 }, text: 'reload 15% faster' },
  { id: 'bronze', yard: 'Guns', name: 'Bronze Barrels', cost: 280, effect: { accuracy: 0.12 }, text: '+12% accuracy' },
  { id: 'drills', yard: 'Crew', name: 'Gunnery Drills', cost: 160, effect: { accuracy: 0.08 }, text: '+8% accuracy' },
  { id: 'pikes', yard: 'Crew', name: 'Boarding Pikes', cost: 140, effect: { boarding: 0.25 }, text: '+25% boarding' },
  { id: 'hammocks', yard: 'Crew', name: 'Extra Hammocks', cost: 110, effect: { hands: 12 }, text: '+12 hands' },
  { id: 'fiddler', yard: 'Crew', name: "Ship's Fiddler", cost: 100, effect: { morale: 12 }, text: '+12 morale each port' },
  { id: 'chest', yard: 'Crew', name: "Surgeon's Chest", cost: 130, effect: { heal: 1 }, text: 'wounds heal in port' },
  { id: 'ledger', yard: 'Crew', name: "Quartermaster's Ledger", cost: 170, effect: { loot: 0.15 }, text: '+15% prize value' },
];

export const PLAYER_HULLS = [
  { cls: 'sloop', cost: 0 },
  { cls: 'brigantine', cost: 900 },
  { cls: 'frigate', cost: 2400 },
];

export const SCALE = {
  contracts: CONTRACTS.length,
  ports: PORTS.length,
  upgrades: UPGRADES.length,
  goods: Object.keys(GOODS).length,
  classes: 8,
};

export function newCampaign() {
  return {
    gold: 250, day: 1, hull: 'sloop', upgrades: [], crew: createCrew(), cargo: { salt: 6, tea: 4 }, hullPct: 1,
    done: {}, selected: 'first-light',
    records: { voyages: 0, wins: 0, losses: 0, prizes: 0, sunk: 0, bestHaul: 0, goldEarned: 0, shots: 0, hits: 0 },
    history: [],
  };
}

export function contractState(c, campaign) {
  if (campaign.done[c.id]) return 'done';
  return c.requires.every((r) => campaign.done[r]) ? 'open' : 'locked';
}

/** Sum the effects of owned upgrades into multipliers for the ship. */
export function upgradeMods(campaign) {
  const m = { speed: 1, turn: 1, hull: 1, reload: 1, accuracy: 1, range: 1, arc: 1, damage: 1, boarding: 1, loot: 1, hold: 1, hands: 0, morale: 0, repair: 0 };
  const flags = {};
  for (const id of campaign.upgrades) {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u) continue;
    for (const [k, val] of Object.entries(u.effect)) {
      if (k in m) m[k] += val;
      else flags[k] = true;
    }
  }
  return { ...m, flags };
}

export function priceAt(portId, good) {
  const port = PORTS.find((p) => p.id === portId) ?? PORTS[0];
  return Math.round(GOODS[good].base * (port.prices[good] ?? 1));
}

export function cargoValue(cargo, portId = 'saltmarrow') {
  return Object.entries(cargo).reduce((s, [g, q]) => s + priceAt(portId, g) * q, 0);
}

export function cargoWeight(cargo) {
  return Object.entries(cargo).reduce((s, [g, q]) => s + GOODS[g].weight * q, 0);
}

const SAVE_KEY = 'lanternwake-save-1';

export function saveCampaign(c) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(c));
  } catch {
    // private windows refuse storage: the voyage goes on unsaved
  }
}

export function loadCampaign() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? { ...newCampaign(), ...JSON.parse(raw) } : null;
  } catch {
    return null;
  }
}
