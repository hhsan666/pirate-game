// Quick look: title, chart and the first seconds of a voyage, with any console error printed.
import { startServer, openGame, sleep, state } from './browser.mjs';

const port = 8181;
const out = process.argv[2] ?? '/tmp';
const server = await startServer(port);
const { browser, page, problems } = await openGame(port);
try {
  await sleep(1200);
  await page.screenshot({ path: `${out}/smoke-title.png` });
  await page.keyboard.press('Enter');
  await sleep(600);
  await page.screenshot({ path: `${out}/smoke-chart.png` });
  await page.keyboard.press('Enter');
  await sleep(3000);
  await page.screenshot({ path: `${out}/smoke-voyage.png` });
  console.log(JSON.stringify(await state(page)).slice(0, 600));
} finally {
  console.log('problems', JSON.stringify(problems));
  await browser.close();
  server.kill();
}
