import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://localhost:3187';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
after(() => browser.close());

async function visit(t, path = '/bookshelf') {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  // All titles and navigation should work even if a cover provider is down.
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === new URL(base).origin) return route.continue();
    return route.abort();
  });
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  return page;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const titles = (selector) => selector.evaluateAll((books) => books.map((book) => book.title));

test('the homepage links to the public shelf and individual books can be shared', async (t) => {
  const page = await visit(t, '/');
  const link = page.locator('footer').getByRole('link', { name: /My bookshelf/ });
  assert.equal(await link.getAttribute('href'), '/bookshelf');
  await link.click();
  await page.locator('.cabinet').waitFor();
  assert.deepEqual(await titles(page.locator('.legends button')), [
    'The Name of the Wind',
    'The Wise Man’s Fear',
    'The Slow Regard of Silent Things',
    'The Narrow Road Between Desires',
  ]);
  assert.deepEqual(await titles(page.locator('.row-3 button')), [
    'The Hobbit',
    'The Fellowship of the Ring',
    'The Two Towers',
    'The Return of the King',
  ]);
  assert.deepEqual(await titles(page.locator('.journeys button')), ['Dune', 'Ender’s Game']);
  assert.deepEqual(await titles(page.locator('.classic-set button')), [
    'The Count of Monte Cristo',
    'King Arthur and His Knights of the Round Table',
    'Mythology: Timeless Tales of Gods and Heroes',
    'The Great Gatsby',
  ]);
  await button(page, 'Open The Hobbit').click();
  await page.getByRole('dialog', { name: 'The Hobbit' }).waitFor();
  assert.equal(new URL(page.url()).hash, '#the-hobbit');
  await page.reload();
  await page.getByRole('dialog', { name: 'The Hobbit' }).waitFor();
  assert.match(await page.locator('dialog').innerText(), /Bilbo Baggins/);
  assert.equal(await page.locator('dialog textarea, input[type=file], [contenteditable]').count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).hash, '');
  await page.getByRole('link', { name: 'Back to Taborlin' }).click();
  await page.waitForURL(base + '/');
});

test('the guide distinguishes displayed volumes from their sequels and links to Dunk and Egg', async (t) => {
  const page = await visit(t);
  await page.locator('.cabinet').waitFor();
  assert.equal(await button(page, 'Open Dune Messiah').count(), 0);
  await button(page, 'Open Dune').click();
  const row = page.locator('.face-out-row');
  await row.waitFor();
  assert.equal(await row.locator('button').count(), 6);
  await button(page, '2. Dune Messiah').click();
  await page.getByRole('dialog', { name: 'Dune Messiah' }).waitFor();
  assert.equal(await row.locator('[aria-current]').getAttribute('title'), 'Dune Messiah');
  await page.locator('.bs-neighbors button').first().click();
  await page.getByRole('dialog', { name: 'Dune', exact: true }).waitFor();
  await button(page, 'Close').click();
  await button(page, 'Open A Game of Thrones').click();
  await page.locator('.related-title').click();
  await page.getByRole('dialog', { name: 'A Knight of the Seven Kingdoms' }).waitFor();
  assert.deepEqual(await page.locator('.dunk-order li').allTextContents(), [
    'The Hedge Knight',
    'The Sworn Sword',
    'The Mystery Knight',
  ]);
  await button(page, 'Close').click();
  await button(page, 'Find a book').click();
  const search = page.getByRole('searchbox');
  await search.fill('Dunk');
  assert.equal(await page.locator('.index-rows strong').innerText(), 'A Knight of the Seven Kingdoms');
  await search.fill('Dune Messiah');
  await search.press('Enter');
  await page.getByRole('dialog', { name: 'Dune Messiah' }).waitFor();
});

test('every visible volume stays reachable across desktop and phone layouts', async (t) => {
  const page = await visit(t);
  await page.locator('.cabinet').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const volumes = await titles(page.locator('[data-volume]'));
  assert.equal(new Set(volumes).size, volumes.length);
  for (const width of [320, 390, 768, 895, 900, 1320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('.phone-wizard').waitFor({ state: width < 897 ? 'attached' : 'detached' });
    const { blocked, seen, overflow } = await page.evaluate(() => {
      const blocked = [],
        seen = [];
      for (const el of document.querySelectorAll('[data-volume]')) {
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const { x, y, width, height } = el.getBoundingClientRect();
        const shelf = el.closest('section').getBoundingClientRect();
        if (x < shelf.left - 1 || x + width > shelf.right + 1) blocked.push(el.title + ' overhangs shelf');
        if (!el.contains(document.elementFromPoint(x + width / 2, y + height / 2))) blocked.push(el.title);
        seen.push(el.title);
      }
      return { blocked, seen, overflow: document.body.scrollWidth > innerWidth };
    });
    assert.deepEqual(blocked, [], 'unreachable books at ' + width);
    assert.deepEqual(seen.sort(), volumes.slice().sort());
    assert.equal(overflow, false);
  }
});

test('the neon picker can pin a design with reduced motion enabled', async (t) => {
  const page = await visit(t);
  await button(page, 'Browse neon signs').click();
  const play = await page.locator('.light-options button').innerText();
  assert.ok(Number(play.replace(/\D/g, '')) >= 1000);
  await page.getByRole('combobox').selectOption({ label: 'The Hobbit' });
  const sign = page.locator('.light-grid button').first();
  const title = await sign.getAttribute('title');
  await sign.click();
  assert.ok((await page.locator('.switch-sign').getAttribute('title')).startsWith(title));
  await page.reload();
  await page.waitForFunction(
    (name) => document.querySelector('.switch-sign')?.title.startsWith(name),
    title,
  );
});

test('cached jackets are shown even when they arrive before the page hydrates', async (t) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  t.after(() => page.close());
  page.setDefaultTimeout(6500);
  let resume;
  const scripts = new Promise((resolve) => {
    resume = resolve;
  });
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (req.resourceType() === 'script') await scripts;
    if (new URL(req.url()).origin === new URL(base).origin) return route.continue();
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="260"><rect width="180" height="260" fill="orange"/></svg>',
    });
  });
  await page.goto(base + '/bookshelf', { waitUntil: 'commit' });
  const jacket = '.red-rising img';
  try {
    await page.waitForFunction((s) => document.querySelector(s)?.naturalWidth === 180, jacket);
  } finally {
    resume();
  }
  await page.waitForFunction((s) => document.querySelector(s)?.style.opacity === '1', jacket);
  assert.equal(await page.locator('.red-rising .backup-art').count(), 0);
});

test('search matches titles, punctuation, aliases and coauthors and survives browsing', async (t) => {
  const page = await visit(t);
  await button(page, 'Find a book').click();
  const search = page.getByRole('searchbox');
  for (const [term, title] of [
    ['the name of the wind', 'The Name of the Wind'],
    ['middle earth', 'The Hobbit'],
    ['Dantes', 'The Count of Monte Cristo'],
    ['half blood prince', 'Harry Potter and the Half-Blood Prince'],
    ['Taborlin', 'The Name of the Wind'],
    ['Sanderson', 'The Gathering Storm'],
  ]) {
    await search.fill(term);
    assert.equal(await page.locator('.index-rows strong').first().innerText(), title);
  }
  await search.press('Enter');
  await page.getByRole('dialog', { name: 'The Gathering Storm' }).waitFor();
  await button(page, '14. A Memory of Light').click();
  await page.getByRole('dialog', { name: 'A Memory of Light' }).waitFor();
  await page.goBack();
  await search.waitFor();
  assert.equal(await search.inputValue(), 'Sanderson');
  // Chromium consumes the first Escape to clear a nonempty search input.
  await page.keyboard.press('Escape');
  assert.equal(await search.inputValue(), '');
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).hash, '');
});

test('long guides keep the selected volume in view and controls reachable on phones', async (t) => {
  const page = await visit(t, '/bookshelf#a-memory-of-light');
  await page.getByRole('dialog', { name: 'A Memory of Light' }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => {
    const row = document.querySelector('.face-out-row');
    const active = row.querySelector('[aria-current]').getBoundingClientRect();
    const box = row.getBoundingClientRect();
    return active.right <= box.right + 1 && active.left >= box.left - 1 && active.bottom <= box.bottom + 1;
  });
  assert.equal(await page.locator('.face-out-row button').count(), 14);
  assert.equal(await page.locator('.bs-panel').evaluate((el) => el.clientHeight >= el.scrollHeight), true);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.locator('.bs-panel').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  assert.ok(await button(page, 'Close').evaluate((el) => el.getBoundingClientRect().top >= 0));
  await button(page, 'Close').click();
  await page.locator('dialog').waitFor({ state: 'detached' });
});
