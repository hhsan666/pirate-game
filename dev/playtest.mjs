// Offline play-through: load the game, cut the network, then play from the title to a voyage's results
// and back to the chart with ordinary keys. Fails on any console error, failed request or outside request.
import { startServer, openGame, sleep, state } from './browser.mjs';

const port = 8183;
const server = await startServer(port);
const { browser, page, problems } = await openGame(port);
const fail = (why) => {
  console.error('PLAYTEST FAIL:', why);
  process.exitCode = 1;
};
try {
  await page.context().setOffline(true);
  await sleep(800);
  await page.keyboard.press('Enter');
  await sleep(500);
  if ((await state(page)).scene !== 'chart') fail('title did not open the chart');
  await page.keyboard.press('KeyY');
  await sleep(300);
  if ((await state(page)).scene !== 'port') fail('Y did not open the shipyard');
  await page.keyboard.press('KeyM');
  await sleep(300);
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.keyboard.press('Enter');
  await sleep(500);
  if ((await state(page)).scene !== 'voyage') fail('Enter did not set sail');
  const t0 = Date.now();
  let fired = false;
  while (Date.now() - t0 < 180000) {
    const { scene, s } = await state(page);
    if (scene !== 'voyage') break;
    const t = s?.target;
    if (t && !t.struck && t.dist < 170 && (t.portArc || t.starboardArc)) {
      await page.keyboard.press('Digit1');
      fired = true;
    } else await page.keyboard.press('Digit3');
    await sleep(150);
  }
  const after = await state(page);
  if (after.scene !== 'results') fail(`voyage did not end in results (scene ${after.scene})`);
  if (!fired) console.log('note: the prize was boarded without a broadside');
  await sleep(800);
  await page.keyboard.press('Enter');
  await sleep(500);
  const back = await state(page);
  if (back.scene !== 'chart') fail('results did not return to the chart');
  if (!back.c.done.includes('first-light')) fail('first contract not recorded as done');
  console.log('playtest: title → chart → shipyard → market → voyage → results → chart; done:', back.c.done.join(','), 'gold', back.c.gold);
} finally {
  if (problems.console.length) fail(`console: ${problems.console.join(' | ')}`);
  if (problems.external.length) fail(`outside requests: ${problems.external.join(' ')}`);
  if (problems.failed.length) fail(`failed requests: ${problems.failed.join(' ')}`);
  console.log(process.exitCode ? 'PLAYTEST: FAILED' : 'PLAYTEST: PASSED');
  await browser.close();
  server.kill();
}
