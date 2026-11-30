// Random-input soak: mashes the game's keys and clicks around the stage for a while, from a fixed seed,
// and fails if the page throws, logs an error, or the frame loop stops advancing.
import { startServer, openGame, sleep, state } from './browser.mjs';

const seconds = Number(process.argv[2] ?? 90);
let seed = Number(process.argv[3] ?? 12345) >>> 0;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'Space', 'Tab', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyB', 'KeyC', 'KeyR', 'Enter', 'Escape', 'KeyX', 'KeyY', 'KeyM', 'KeyN', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const port = 8184;
const server = await startServer(port);
const { browser, page, problems } = await openGame(port);
const scenes = {};
let stalls = 0;
try {
  const t0 = Date.now();
  let lastTime = -1;
  while (Date.now() - t0 < seconds * 1000) {
    const r = rand();
    if (r < 0.75) {
      const k = keys[Math.floor(rand() * keys.length)];
      if (rand() < 0.3) {
        await page.keyboard.down(k);
        await sleep(100 + rand() * 600);
        await page.keyboard.up(k);
      } else await page.keyboard.press(k);
    } else await page.mouse.click(rand() * 1024, rand() * 640);
    await sleep(40 + rand() * 120);
    const st = await state(page);
    scenes[st.scene] = (scenes[st.scene] ?? 0) + 1;
    const now = await page.evaluate(() => performance.now());
    if (now === lastTime) stalls++;
    lastTime = now;
  }
  const alive = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => res(true))));
  if (!alive) throw new Error('frame loop stopped');
} finally {
  const bad = problems.console.length || problems.external.length || problems.failed.length || stalls > 3;
  console.log('scenes visited', JSON.stringify(scenes));
  console.log('problems', JSON.stringify(problems));
  console.log(bad ? 'FUZZ: FAILED' : 'FUZZ: PASSED');
  if (bad) process.exitCode = 1;
  await browser.close();
  server.kill();
}
