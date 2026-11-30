// Screenshot script: plays the campaign with ordinary keys from the title screen and photographs
// four moments: a broadside at dusk (cover), the squall, a voyage's results, and the campaign chart.
// It reads window.__lanternwake only to time the shutter; every action is a key press.
import { writeFileSync, mkdirSync } from 'node:fs';
import { startServer, openGame, sleep, state } from './browser.mjs';

const out = process.argv[2] ?? 'screenshots-raw';
mkdirSync(out, { recursive: true });
const port = 8182;
const server = await startServer(port);
const { browser, page, problems } = await openGame(port);
const shoot = async (name, quality = 90) => {
  const buf = await page.screenshot({ type: 'jpeg', quality });
  writeFileSync(`${out}/${name}.jpg`, buf);
  console.log('shot', name, buf.length);
};
const press = (k) => page.keyboard.press(k);

async function waitScene(scene, ms = 240000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await state(page)).scene === scene) return true;
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${scene}`);
}

async function choose(contractId) {
  for (let i = 0; i < 16; i++) {
    if ((await state(page)).c.selected === contractId) return;
    await press('ArrowRight');
    await sleep(120);
  }
  throw new Error(`could not select ${contractId}`);
}

/** Chase, fire when the guns bear, board when alongside: the plain plan of a captain after a prize. */
async function fightForPrize({ coverShots = 0, limit = 200000 } = {}) {
  const t0 = Date.now();
  let taken = 0;
  let lastFire = 0;
  while (Date.now() - t0 < limit) {
    const { scene, s } = await state(page);
    if (scene !== 'voyage' || !s) return;
    if (s.outcome) {
      await sleep(300);
      continue;
    }
    const t = s.target;
    // the shutter waits for the moment the balls strike home, not the moment they leave the guns
    if (coverShots > taken && t && t.dist > 60 && t.dist < 200 && s.sinceFire < 1.2 && s.lastHits > 0 && Date.now() - lastFire < 2500) {
      await sleep(taken % 2 ? 120 : 40);
      await shoot(`cover-${taken}`);
      taken++;
      lastFire = 0;
      continue;
    }
    if (t && !t.struck && !t.captured && t.dist < (coverShots ? 140 : 175) && (t.portArc || t.starboardArc) && (s.reload.port <= 0 || s.reload.starboard <= 0)) {
      await press('Digit1');
      lastFire = Date.now();
    } else if (t && (t.struck || t.state === 'FLEE' || t.dist > 175)) {
      await press('Digit3');
    } else if (t) {
      // reloading under her guns: work up to windward; otherwise swing a loaded battery to bear
      await press((s.reload.port > 0 && s.reload.starboard > 0) || s.exposed ? 'Digit2' : 'Digit1');
    }
    await sleep(120);
  }
}

try {
  await sleep(1500);
  await press('Enter');
  await waitScene('chart');
  await sleep(400);
  // Contract 1: take the salt cutter.
  await choose('first-light');
  await press('Enter');
  await waitScene('voyage');
  await fightForPrize();
  await waitScene('results');
  await sleep(1200);
  await shoot('results-first-light');
  await press('Digit1');
  await sleep(300);
  await press('Enter');
  await waitScene('chart');
  // Contract 4: the squall. Reef to battle sail and ride it out.
  await choose('squall-teeth');
  await press('Enter');
  await waitScene('voyage');
  await sleep(2500);
  await press('KeyS');
  for (let i = 0; i < 6; i++) {
    await sleep(1400);
    await shoot(`storm-${i}`);
  }
  await fightForPrize({ limit: 120000 });
  await waitScene('results');
  await sleep(1000);
  await shoot('results-squall');
  await press('Digit1');
  await sleep(300);
  await press('Enter');
  await waitScene('chart');
  // Contract 3: the Tithe Collector at dusk, the cover broadside.
  await choose('tithe-collector');
  await press('Enter');
  await waitScene('voyage');
  await press('KeyH');
  await fightForPrize({ coverShots: 6 });
  await waitScene('results');
  await sleep(1500);
  await shoot('results-tithe');
  await press('Digit1');
  await sleep(300);
  await press('Enter');
  await waitScene('chart');
  await sleep(300);
  await choose('lantern-oil').catch(() => {});
  await sleep(600);
  await shoot('chart');
} finally {
  console.log('final', JSON.stringify(await state(page)).slice(0, 400));
  console.log('problems', JSON.stringify(problems));
  await browser.close();
  server.kill();
}
