import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://localhost:3187';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
after(() => browser.close());

async function visit(t, path) {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 860 } });
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  return page;
}

test('rolled blueprints on the classics shelf open the architectural site map', async (t) => {
  const page = await visit(t, '/bookshelf');
  await page.locator('.cabinet').waitFor();
  const canister = page.getByRole('link', { name: 'Open the site map' });
  assert.equal(await canister.getAttribute('href'), '/sitemap');
  await canister.scrollIntoViewIfNeeded();
  await canister.click();
  await page.waitForURL(base + '/sitemap');
  await page.getByRole('link', { name: '← /bookshelf' }).waitFor();
  assert.equal(await page.locator('.bp-titleblock-firm').innerText(), 'TABORLIN.CO');
  assert.match(await page.locator('.bp-titleblock-name').innerText(), /SITE MAP & DIRECTORY/);
  assert.equal(await page.locator('.bp-titleblock dd').first().innerText(), 'A-01');
});

test('the blueprint directory links every public page', async (t) => {
  const page = await visit(t, '/sitemap');
  const expected = [
    ['Home', '/'],
    ['Bookshelf', '/bookshelf'],
    ['Maps', '/maps'],
    ['Wind', '/maps/wind'],
    ['US Grid', '/maps/us-grid'],
    ['Soshi', '/soshi'],
    ['ORPG', '/orpg'],
    ['Micromarkets', '/micromarkets'],
    ['Updates', '/updates'],
    ['Building Atlas', '/updates/building-atlas'],
    ['CheapTokens', '/updates/cheaptokens-launch'],
    ['Why Taborlin', '/updates/why-taborlin'],
    ['Spatix', '/updates/spatix-launch'],
  ];
  for (const [name, href] of expected) {
    const link = page.locator('.bp-module', { hasText: name }).first();
    assert.equal(await link.getAttribute('href'), href, name);
  }
  await page.getByRole('link', { name: 'Home' }).click();
  await page.waitForURL(base + '/');
});
