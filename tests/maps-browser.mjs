import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://localhost:3187';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
after(() => browser.close());

async function visit(t, path) {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 860 } });
  t.after(() => page.close());
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  return page;
}

test('the second shelf framed map opens the gallery', async (t) => {
  const page = await visit(t, '/bookshelf');
  await page.locator('.cabinet').waitFor();
  const frame = page.getByRole('link', { name: 'Open the maps directory' });
  assert.equal(await frame.getAttribute('href'), '/maps');
  await frame.scrollIntoViewIfNeeded();
  await frame.click();
  await page.waitForURL(base + '/maps');
  await page.getByRole('heading', { name: 'Maps' }).waitFor();
  await page.getByRole('link', { name: '← /bookshelf' }).waitFor();
  assert.equal(await page.getByRole('link', { name: /wind\// }).getAttribute('href'), '/maps/wind');
  assert.equal(await page.getByRole('link', { name: /us-grid\// }).getAttribute('href'), '/maps/us-grid');
});

test('the directory opens the wind map and the grid map', async (t) => {
  const page = await visit(t, '/maps');
  await page.getByRole('heading', { name: 'Maps' }).waitFor();
  await page.locator('.maps-rain').waitFor();
  await page.getByRole('link', { name: /wind\// }).click();
  await page.waitForURL(base + '/maps/wind');
  assert.equal(await page.locator('iframe[title="Wind map"]').getAttribute('src'), '/?wind=map');
  await page.getByRole('link', { name: '← /maps' }).click();
  await page.waitForURL(base + '/maps');

  await page.getByRole('link', { name: /us-grid\// }).click();
  await page.waitForURL(base + '/maps/us-grid');
  await page.locator('.sandbox-map canvas').waitFor();
  await page.locator('.sandbox-flow').waitFor();
  await page.locator('.sandbox-marker.plant').first().waitFor();
  await page.getByRole('button', { name: 'Generation', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Local Utilities', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Local Utilities', exact: true }).getAttribute('aria-pressed'), 'false');
  assert.equal(await page.getByRole('button', { name: 'Weather', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Natural Gas', exact: true }).count(), 0);
  await page.getByText('Wholesale Power Flow ($/sec)').waitFor();
  await page.getByText('Node size = MW').waitFor();
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await page.getByRole('button', { name: 'Normal Day' }).waitFor();
  await page.getByRole('button', { name: 'Northeast Cold Snap' }).waitFor();
  await page.getByRole('button', { name: 'Texas Heat Dome' }).waitFor();
  await page.getByRole('button', { name: /Grand Coulee Hydro/ }).click({ force: true });
  await page.getByRole('heading', { name: 'Grand Coulee' }).waitFor();
  assert.match(await page.locator('.sandbox-card').innerText(), /MW/);
  await page.getByRole('button', { name: 'Northeast Cold Snap' }).click();
  await page.locator('.sandbox-scrub input').fill('48');
  assert.match(await page.locator('.sandbox-scrub').innerText(), /\+48h/);
  await page.locator('.sandbox-flow-panel').getByRole('button', { name: /PJM/ }).click();
  await page.getByRole('heading', { name: 'PJM' }).waitFor();
  assert.match(await page.locator('.sandbox-card').innerText(), /\/sec/);
  await page.getByRole('link', { name: '← /maps' }).click();
  await page.waitForURL(base + '/maps');
});
