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
  const frame = page.getByRole('link', { name: 'Open the map gallery' });
  assert.equal(await frame.getAttribute('href'), '/maps');
  await frame.scrollIntoViewIfNeeded();
  await frame.click();
  await page.waitForURL(base + '/maps');
  await page.getByRole('heading', { name: 'Maps' }).waitFor();
});

test('the gallery switches between the wind map and the grid sandbox', async (t) => {
  const page = await visit(t, '/maps');
  await page.getByRole('tab', { name: 'Wind' }).waitFor();
  assert.equal(await page.locator('iframe[title="Wind map"]').getAttribute('src'), '/?wind=map');
  await page.getByRole('tab', { name: 'Sandbox' }).click();
  await page.waitForURL(/\/maps\?view=degree/);
  await page.locator('.sandbox-map canvas').waitFor();
  await page.locator('.sandbox-flow').waitFor();
  await page.locator('.sandbox-marker.city').first().waitFor();
  await page.getByRole('button', { name: 'Load' }).waitFor();
  await page.getByRole('button', { name: 'Utilities' }).waitFor();
  await page.getByRole('button', { name: 'Transmission' }).waitFor();
  await page.getByRole('button', { name: 'Natural Gas' }).waitFor();
  await page.getByRole('button', { name: 'Renewables' }).waitFor();
  await page.getByRole('button', { name: 'Prices' }).waitFor();
  await page.getByRole('button', { name: 'Weather' }).waitFor();
  await page.getByRole('button', { name: 'Play' }).waitFor();
  await page.getByRole('button', { name: 'Live / Normal' }).waitFor();
  await page.getByRole('button', { name: 'Northeast Cold Snap' }).waitFor();
  await page.getByRole('button', { name: 'Texas Heat Dome' }).waitFor();
  await page.getByRole('button', { name: /Chicago O'Hare/ }).click();
  await page.getByRole('heading', { name: 'Chicago' }).waitFor();
  await page.getByRole('button', { name: /New York LaGuardia/ }).click();
  await page.getByRole('heading', { name: 'New York' }).waitFor();
  assert.match(await page.locator('.sandbox-card').innerText(), /Illustrative reference, not a live CME quote/);
  await page.getByRole('button', { name: '7d' }).click();
  assert.match(await page.locator('.sandbox-card').innerText(), /7-day forecast/);
  await page.getByRole('button', { name: 'Northeast Cold Snap' }).click();
  await page.locator('.sandbox-scrub input').fill('48');
  assert.match(await page.locator('.sandbox-scrub').innerText(), /\+48h/);
  await page.getByRole('button', { name: 'Henry Hub price' }).click();
  await page.getByRole('heading', { name: 'Henry Hub' }).waitFor();
});
