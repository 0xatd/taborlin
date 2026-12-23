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

test('rolled blueprints on the classics shelf open the architectural blueprint', async (t) => {
  const page = await visit(t, '/bookshelf');
  await page.locator('.cabinet').waitFor();
  const canister = page.getByRole('link', { name: 'Open the blueprint' });
  assert.equal(await canister.getAttribute('href'), '/blueprint');
  await canister.scrollIntoViewIfNeeded();
  await canister.click();
  await page.waitForURL(base + '/blueprint');
  await page.getByRole('link', { name: '← /bookshelf' }).waitFor();
  assert.equal(await page.locator('.bp-titleblock-firm').innerText(), 'TABORLIN.CO');
  assert.match(await page.locator('.bp-titleblock-name').innerText(), /BLUEPRINT & DIRECTORY/);
  assert.equal(await page.locator('.bp-titleblock dd').first().innerText(), 'A-01');
});

test('the blueprint directory lists discovered public pages', async (t) => {
  const page = await visit(t, '/blueprint');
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
  ];
  for (const [name, href] of expected) {
    const link = page.locator('.bp-module', { hasText: name }).first();
    assert.equal(await link.getAttribute('href'), href, name);
  }
  assert.equal(await page.locator('.bp-module[href="/updates/building-atlas"]').count(), 0);
  assert.match(await page.locator('.bp-suite-label').nth(0).innerText(), /core pages/i);
  assert.match(await page.locator('.bp-suite-label').nth(1).innerText(), /maps & sub-maps/i);
  assert.match(await page.locator('.bp-suite-label').nth(2).innerText(), /prototypes/i);
  await page.getByRole('link', { name: 'Home' }).click();
  await page.waitForURL(base + '/');
});

test('the locked annex hides private hosts until the access code is accepted', async (t) => {
  const page = await visit(t, '/blueprint');
  const html = await page.content();
  assert.doesNotMatch(html, /akash/i);
  await page.getByRole('button', { name: /classified wing/i }).click();
  await page.locator('#bp-annex-password').fill('network');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('link', { name: /Akash/ }).waitFor();
  assert.equal(await page.getByRole('link', { name: /Akash/ }).getAttribute('href'), 'https://akash.taborlin.co');
  await page.getByRole('button', { name: 'Lock' }).click();
  await page.getByText('ANNEX // REDACTED').waitFor();
  assert.doesNotMatch(await page.content(), /akash/i);
});
