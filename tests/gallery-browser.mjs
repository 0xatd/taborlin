import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://localhost:3187';
test('the project collage opens real media, supports keyboard navigation and stops playback on close', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/chromium' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  const grid = page.getByRole('group', { name: 'Sunset project gallery' });
  const gallery = page.getByRole('dialog', { name: 'Project gallery' });
  const thumbs = grid.locator('button');
  assert.equal(await thumbs.count(), 8);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await grid.scrollIntoViewIfNeeded();
    await grid.locator('img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    assert.ok(await grid.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await thumbs.first().click();
    await gallery.waitFor();
    assert.equal(await gallery.locator('h3').innerText(), 'Spatix');
    await page.keyboard.press('ArrowRight');
    await gallery.getByRole('heading', { name: 'Omarchy Desktop & Linux Server' }).waitFor();
    assert.equal(await gallery.locator('figcaption').count(), 0);
    assert.ok(await gallery.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await gallery.locator('img').evaluate((el) => el.decode());
    assert.equal(await gallery.locator('img').evaluate((el) => el.naturalWidth), 1500);
    await page.keyboard.press('ArrowLeft');
    await gallery.getByRole('button', { name: 'Previous project' }).click();
    await gallery.getByRole('heading', { name: 'Sharp' }).waitFor();
    await gallery.getByRole('button', { name: 'Close gallery' }).click();
    await gallery.waitFor({ state: 'hidden' });
    assert.ok(await thumbs.first().evaluate((el) => document.activeElement === el));
  }
  await grid.getByRole('button', { name: 'View Athens forecast video' }).click();
  await page.waitForFunction(() => {
    const video = document.querySelector('dialog video');
    return video?.duration === 15 && video.textTracks[0]?.cues?.length === 8;
  });
  await page.keyboard.press('Escape');
  await page.locator('dialog video').waitFor({ state: 'detached' });
});
