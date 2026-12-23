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

test('the maps directory shows full-screen Matrix rain', async (t) => {
  const page = await visit(t, '/maps');
  await page.getByRole('heading', { name: 'Maps' }).waitFor();
  const canvas = page.locator('.maps-rain');
  await canvas.waitFor();
  const box = await canvas.boundingBox();
  assert.ok(box);
  assert.ok(box.width >= 1270);
  assert.ok(box.height >= 850);
  await page.waitForFunction(() => {
    const rain = document.querySelector('.maps-rain');
    if (!(rain instanceof HTMLCanvasElement)) return false;
    const ctx = rain.getContext('2d');
    if (!ctx) return false;
    const { data } = ctx.getImageData(0, 0, rain.width, rain.height);
    let green = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (g > 48 && g > r * 1.35 && g > b * 1.15) green += 1;
    }
    return green > 80;
  });
  const stats = await canvas.evaluate((node) => {
    const rain = /** @type {HTMLCanvasElement} */ (node);
    const ctx = rain.getContext('2d');
    if (!ctx) return { green: 0, pale: 0, samples: 0 };
    const { data } = ctx.getImageData(0, 0, rain.width, rain.height);
    let green = 0;
    let pale = 0;
    let samples = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      samples += 1;
      if (g > 48 && g > r * 1.35 && g > b * 1.15) green += 1;
      if (g > 170 && r > 140 && b > 140) pale += 1;
    }
    return { green, pale, samples };
  });
  assert.ok(stats.green > 80, `expected visible phosphor rain, got ${stats.green} green samples`);
  assert.ok(stats.pale > 8, `expected pale leading glyphs, got ${stats.pale} pale samples`);
  await page.locator('.maps-directory-panel').waitFor();
  await page.getByRole('link', { name: '← /bookshelf' }).waitFor();
  await page.getByRole('link', { name: /wind\// }).waitFor();
  await page.getByRole('link', { name: /us-grid\// }).waitFor();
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
