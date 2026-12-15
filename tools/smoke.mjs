// Checks the deployed site for broken pages, console errors, horizontal
// overflow on mobile and a working theme toggle.
//
// Requires Playwright:  npm i playwright && npx playwright install chromium
//
// Usage: node tools/smoke.mjs [baseUrl]
import { chromium } from 'playwright';

const BASE = process.argv[2] || 'https://earth-eta-six.vercel.app';

const PAGES = [
  '/', '/geography.html', '/geography-world-atlas.html', '/geography-articles.html',
  '/history.html', '/history-world-wars.html', '/politics.html', '/politics-world-politics-map.html',
  '/culture.html', '/culture-festival-calendar.html', '/sea.html', '/sea-ocean-atlas.html',
  '/land.html', '/land-rock-explorer.html', '/mysteries.html', '/mysteries-articles.html',
  '/globe.html', '/city.html', '/admin',
];

const browser = await chromium.launch();
let failures = 0;

for (const path of PAGES) {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', error => errors.push(String(error)));

    await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForTimeout(800);

    const info = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      chips: document.querySelectorAll('#section-nav a').length,
      heading: document.querySelector('main h1')?.textContent?.trim() ?? '',
    }));

    const problems = [];
    if (info.overflow > 2) problems.push('h-overflow ' + info.overflow + 'px');
    if (errors.length) problems.push('console: ' + errors.slice(0, 2).join(' | '));

    const toggle = page.locator('[data-theme-toggle]');
    if (await toggle.count()) {
      const before = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
      await toggle.first().click();
      await page.waitForTimeout(250);
      const after = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
      if (before === after) problems.push('theme toggle did not switch');
      await toggle.first().click();
    }

    if (problems.length) failures++;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${viewport.width}px ${path.padEnd(34)} chips=${info.chips} ${problems.join(' ; ')}`);
    await context.close();
  }
}

await browser.close();
console.log(failures ? `\n${failures} problems` : '\nall clean');
