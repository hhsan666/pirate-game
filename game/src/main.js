// Lanternwake: The Inked Sea. The frame loop and the five scenes: title, chart, port, voyage and results.
import { startVoyage, updateVoyage, settleVoyage, endVoyage } from './voyage.js';
import { createInput } from './input.js';
import { createCamera, aimCamera, orbitCamera, renderSea, STAGE_W, STAGE_H } from './sea-view.js';
import { drawVoyageHud, drawPause } from './hud.js';
import { drawTitle, drawChart, drawPort, drawResults } from './screens.js';
import { newCampaign, loadCampaign, saveCampaign, CONTRACTS, UPGRADES, contractState, cargoWeight, upgradeMods } from './campaign.js';
import { createShip, SHIP_CLASSES } from './fleet.js';
import { ShiftingWind, stepShipMotion } from './sailing.js';
import { inArc, hitChance } from './gunnery.js';
import { unlockAudio, setMusic, setSeaLevel, playClick } from './sound.js';
import { makeRng, dist } from './rng.js';

const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d');
function fitStage() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const s = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
  canvas.style.width = `${Math.floor(STAGE_W * s)}px`;
  canvas.style.height = `${Math.floor(STAGE_H * s)}px`;
  canvas.width = Math.round(STAGE_W * s * dpr);
  canvas.height = Math.round(STAGE_H * s * dpr);
}
addEventListener('resize', fitStage);
fitStage();

const input = createInput(canvas, (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * STAGE_W, y: ((e.clientY - r.top) / r.height) * STAGE_H };
});
const wake = () => {
  unlockAudio();
  setMusic(game.scene !== 'voyage' && !game.muted);
};
addEventListener('keydown', wake);
addEventListener('mousedown', wake);

const seed = Number(new URLSearchParams(location.search).get('seed')) || 7;
const game = {
  scene: 'title', campaign: loadCampaign(), voyage: null, results: null, offers: [], note: '',
  ui: { selected: 'first-light', tab: 'shipyard' }, paused: false, muted: false, time: 0, cam: createCamera(), titleSea: null,
};

function go(scene) {
  game.scene = scene;
  game.paused = false;
  setMusic(scene !== 'voyage' && !game.muted);
}

/** A dusk sea under the title: the Cinderkeel at easy sail, a Tithe frigate and a red-sailed xebec beyond. */
function makeTitleSea() {
  const player = createShip({ cls: 'sloop', faction: 'player', x: 0, z: 0, heading: 1.1 });
  const frigate = createShip({ cls: 'frigate', faction: 'tithe', x: 180, z: 430, heading: 4.2 });
  const xebec = createShip({ cls: 'xebec', faction: 'mourngull', x: -380, z: 620, heading: 2.2 });
  for (const s of [player, frigate, xebec]) s.sail = 1;
  return {
    time: 0, weather: 'dusk', wind: new ShiftingWind({ fromDeg: 300, knots: 14, seed: 2 }), ships: [player, frigate, xebec], fx: [], balls: [], player, target: null, buoy: null,
    islands: [{ x: 320, z: 260, r: 80, seed: 3, lantern: true, h: 18 }, { x: -280, z: 380, r: 60, seed: 8, lantern: false, h: 12 }],
  };
}

function titleScene(dt) {
  const ts = (game.titleSea ??= makeTitleSea());
  ts.time += dt;
  ts.wind.update(dt);
  for (const s of ts.ships) {
    s.rudder = 0.12;
    stepShipMotion(s, ts.wind, dt);
  }
  orbitCamera(game.cam, ts.player.x, ts.player.z, ts.time, 52, 11);
  renderSea(ctx, game.cam, ts, { noArcs: true });
  drawTitle(ctx, !!game.campaign, game.time);
  if (input.hit('KeyN')) startCampaign(true);
  else if (input.hit('Enter', 'Space') || input.mouse.clicked) startCampaign(false);
}

function startCampaign(fresh) {
  if (fresh || !game.campaign) game.campaign = newCampaign();
  game.ui.selected = firstOpen(game.campaign);
  playClick();
  go('chart');
}

function firstOpen(c) {
  return (CONTRACTS.find((k) => contractState(k, c) === 'open') ?? CONTRACTS[0]).id;
}

function chartScene() {
  const c = game.campaign;
  drawChart(ctx, c, game.ui, game.time);
  if (game.note) {
    ctx.fillStyle = 'rgba(28,18,10,0.85)';
    ctx.fillRect(16, 16, 680, 30);
    ctx.fillStyle = '#fbe9c4';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(game.note, 26, 36);
  }
  for (const k of CONTRACTS) {
    if (input.clickIn(k.x - 17, k.y - 17, 34, 34)) {
      game.ui.selected = k.id;
      playClick();
    }
  }
  const step = input.hit('ArrowRight', 'ArrowDown', 'Tab') ? 1 : input.hit('ArrowLeft', 'ArrowUp') ? -1 : 0;
  if (step) {
    const list = CONTRACTS.filter((k) => contractState(k, c) !== 'locked');
    const i = list.findIndex((k) => k.id === game.ui.selected);
    game.ui.selected = list[(i + step + list.length) % list.length].id;
    playClick();
  }
  const k = CONTRACTS.find((x) => x.id === game.ui.selected);
  if ((input.hit('Enter') || input.clickIn(718, 484, 286, 56)) && contractState(k, c) !== 'locked') {
    game.voyage = startVoyage(c, k, seed + c.records.voyages);
    game.cam = createCamera();
    game.note = '';
    go('voyage');
  } else if (input.hit('KeyY')) {
    game.ui.tab = 'shipyard';
    go('port');
  } else if (input.hit('KeyM')) {
    game.ui.tab = 'market';
    go('port');
  }
}

function portScene() {
  const c = game.campaign;
  drawPort(ctx, c, game.ui, input, game.time, (act) => {
    if (act.kind === 'upgrade') {
      const u = UPGRADES.find((x) => x.id === act.id);
      c.gold -= u.cost;
      c.upgrades.push(u.id);
    } else if (act.kind === 'hull') {
      c.gold -= act.cost;
      c.hull = act.cls;
      c.hullPct = 1;
    } else if (act.kind === 'buy') {
      const room = SHIP_CLASSES[c.hull].hold * upgradeMods(c).hold - cargoWeight(c.cargo);
      if (c.gold >= act.price * 5 && room >= 5) {
        c.gold -= act.price * 5;
        c.cargo[act.good] = (c.cargo[act.good] ?? 0) + 5;
      }
    } else if (act.kind === 'sell' && (c.cargo[act.good] ?? 0) >= 5) {
      c.gold += act.price * 5;
      c.cargo[act.good] -= 5;
    }
    playClick();
    saveCampaign(c);
  });
  if (input.hit('KeyY')) game.ui.tab = 'shipyard';
  if (input.hit('KeyM')) game.ui.tab = 'market';
  if (input.hit('Escape', 'Enter')) go('chart');
}

function voyageScene(dt) {
  const v = game.voyage;
  if (input.hit('Escape')) game.paused = !game.paused;
  if (game.paused) {
    if (input.hit('KeyX')) {
      endVoyage(v, false, 'abandoned');
      v.endT = 99;
      game.paused = false;
    }
    if (input.hit('KeyM')) {
      game.muted = !game.muted;
      setMusic(false);
    }
  } else {
    updateVoyage(v, input, dt);
    setSeaLevel(game.muted ? 0 : v.wind.knots, v.weather === 'storm');
  }
  aimCamera(game.cam, v, game.paused ? 0 : dt);
  renderSea(ctx, game.cam, v);
  drawVoyageHud(ctx, game.cam, v);
  if (game.paused) drawPause(ctx);
  if (v.outcome && v.endT > 3.2) {
    game.results = settleVoyage(v);
    game.offers = refitOffers(game.campaign);
    saveCampaign(game.campaign);
    go('results');
  }
}

function refitOffers(c) {
  const rng = makeRng(c.records.voyages * 97 + seed);
  const pool = UPGRADES.filter((u) => !c.upgrades.includes(u.id));
  const picks = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
  return picks;
}

function resultsScene() {
  const c = game.campaign;
  drawResults(ctx, game.results, c, input, game.time, game.offers, (u, cost) => {
    c.gold -= cost;
    c.upgrades.push(u.id);
    playClick();
    saveCampaign(c);
  });
  if (input.hit('Enter') || input.clickIn(790, 418, 202, 140)) {
    game.note = portServices(c);
    if (contractState(CONTRACTS.find((k) => k.id === game.ui.selected), c) === 'done') game.ui.selected = firstOpen(c);
    saveCampaign(c);
    go('chart');
  }
}

/** Back in port: patch the hull, sign on hands, tend the wounded, as far as the purse allows. */
function portServices(c) {
  const notes = [];
  const repair = Math.round((1 - c.hullPct) * 140);
  if (repair > 0) {
    const paid = Math.min(repair, c.gold);
    c.gold -= paid;
    c.hullPct = Math.min(1, c.hullPct + (paid / Math.max(1, repair)) * (1 - c.hullPct));
    notes.push(`hull repaired for ${paid} gold`);
  }
  const cap = SHIP_CLASSES[c.hull].crew + upgradeMods(c).hands - 6;
  const want = Math.max(0, cap - c.crew.hands);
  const hire = Math.min(want, Math.floor(c.gold / 4));
  if (hire > 0) {
    c.crew.hands += hire;
    c.gold -= hire * 4;
    notes.push(`${hire} hands signed on`);
  }
  const fiddler = c.upgrades.includes('fiddler') ? 12 : 4;
  for (const o of c.crew.officers) {
    o.morale = Math.min(100, o.morale + fiddler);
    if (o.wound > 0) o.wound = Math.max(0, o.wound - (c.upgrades.includes('chest') ? 2 : 1));
  }
  return notes.length ? `In port: ${notes.join(' · ')}` : 'In port: all hands fit';
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  game.time += dt;
  ctx.setTransform(canvas.width / STAGE_W, 0, 0, canvas.height / STAGE_H, 0, 0);
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);
  if (game.scene === 'title') titleScene(dt);
  else if (game.scene === 'chart') chartScene();
  else if (game.scene === 'port') portScene();
  else if (game.scene === 'voyage') voyageScene(dt);
  else if (game.scene === 'results') resultsScene();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Read-only view for automated play-tests and screenshots: the game is driven by keys and clicks alone.
window.__lanternwake = {
  get scene() {
    return game.scene;
  },
  get state() {
    const v = game.voyage;
    if (!v) return null;
    const p = v.player;
    const t = v.target;
    return {
      time: v.time, outcome: v.outcome, hull: p.hull / p.maxHull, crew: p.crew, sail: p.sail, speed: p.speed, heading: p.heading,
      wind: v.wind.from, banners: v.banners.map((b) => b.text), boarding: !!v.boarding, balls: v.balls.length,
      lastHits: v.lastBroadside?.hits ?? 0, sinceFire: v.lastBroadside ? v.time - v.lastBroadside.t : 99, deckView: !!v.deckView,
      reload: { ...p.reload },
      target: t ? { name: t.name, dist: dist(p.x, p.z, t.x, t.z), state: t.state, struck: t.struck, captured: t.captured, sunk: t.sunk, hull: t.hull / t.maxHull, portArc: inArc(p, 'port', t), starboardArc: inArc(p, 'starboard', t), odds: Math.max(hitChance(p, 'port', t, v), hitChance(p, 'starboard', t, v)) } : null,
    };
  },
  get campaign() {
    const c = game.campaign;
    return c && { gold: c.gold, done: Object.keys(c.done), upgrades: [...c.upgrades], voyages: c.records.voyages, selected: game.ui.selected };
  },
};
