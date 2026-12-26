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
    let cyan = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (b > 48 && b > r * 1.35 && b >= g && g > r) cyan += 1;
    }
    return cyan > 80;
  });
  const stats = await canvas.evaluate((node) => {
    const rain = /** @type {HTMLCanvasElement} */ (node);
    const ctx = rain.getContext('2d');
    if (!ctx) return { cyan: 0, pale: 0, samples: 0 };
    const { data } = ctx.getImageData(0, 0, rain.width, rain.height);
    let cyan = 0;
    let pale = 0;
    let samples = 0;
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      samples += 1;
      if (b > 48 && b > r * 1.35 && b >= g && g > r) cyan += 1;
      if (b > 170 && r > 140 && g > 140) pale += 1;
    }
    return { cyan, pale, samples };
  });
  assert.ok(stats.cyan > 80, `expected visible ice-cyan rain, got ${stats.cyan} cyan samples`);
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
  await page.locator('.energy-canvas canvas').waitFor();
  await page.locator('.energy-flow').waitFor();
  await page.locator('.energy-header').waitFor();
  await page.locator('.energy-stats').getByText(/\d+\.\d+ GW/).waitFor();
  await page.locator('.energy-stats').getByText(/wholesale/).waitFor();
  await page.locator('.energy-stats').getByText(/retail/).waitFor();
  await page.locator('.energy-stamp').waitFor();
  assert.match(await page.locator('.energy-stamp').innerText(), /Live/);
  await page.locator('.energy-mix').waitFor();
  await page.locator('.energy-label').filter({ hasText: 'NWPP' }).waitFor();
  const layout = await page.evaluate(() => {
    const header = document.querySelector('.energy-header')?.getBoundingClientRect();
    const layers = document.querySelector('.energy-layers')?.getBoundingClientRect();
    const nwpp = [...document.querySelectorAll('.energy-label')].find((node) => node.textContent?.includes('NWPP'))?.getBoundingClientRect();
    return {
      headerTop: header?.top ?? -1,
      headerHeight: header?.height ?? 999,
      layersBottom: layers ? innerHeight - layers.bottom : -1,
      nwppTop: nwpp?.top ?? -1,
    };
  });
  assert.ok(layout.headerTop <= 1, `header should pin to the top, got ${layout.headerTop}`);
  assert.ok(layout.headerHeight <= 56, `header should stay compact, got ${layout.headerHeight}`);
  assert.ok(layout.layersBottom >= 0 && layout.layersBottom <= 24, `layers should sit at the bottom, got ${layout.layersBottom}`);
  assert.ok(layout.nwppTop > layout.headerHeight, `NWPP should sit below the header, got ${layout.nwppTop}`);
  await page.locator('.energy-badge').waitFor();
  assert.match(await page.locator('.energy-badge').innerText(), /Live EIA|Live ISO|Baseline Snapshot/);
  await page.getByRole('button', { name: 'Control Areas', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Retail Territories', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Grid Lines', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Grid Lines', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Flow Arcs', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Price Heat', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Major Plants', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Gas Pipelines', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Gas Pipelines', exact: true }).getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Weather Alerts', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Outages', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Outages', exact: true }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Flow Arcs', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Price Heat', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('tab', { name: 'Live' }).waitFor();
  await page.getByRole('tab', { name: 'Historical' }).waitFor();
  await page.getByRole('tab', { name: 'Simulation' }).waitFor();
  await page.getByText('Market scoreboard').waitFor();
  await page.getByText('CAISO', { exact: true }).first().waitFor();
  await page.locator('.energy-scoreboard').waitFor();
  assert.match(await page.locator('.energy-scoreboard').innerText(), /GW/);
  assert.match(await page.locator('.energy-scoreboard').innerText(), /\/hr/);
  assert.match(await page.locator('.energy-scoreboard').innerText(), /[+-]\d/);
  await page.getByRole('button', { name: 'Wholesale', exact: true }).click();
  await page.getByRole('button', { name: 'Retail', exact: true }).click();
  await page.getByRole('button', { name: 'Markup', exact: true }).click();
  await page.getByRole('button', { name: 'Voltage', exact: true }).click();
  await page.getByRole('button', { name: 'Gas Pipelines', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Gas Pipelines', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Share', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Weather / Temp', exact: true }).click();
  await page.locator('.energy-temp').first().waitFor();
  await page.getByRole('tab', { name: 'Historical' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await page.getByRole('button', { name: 'Heat dome', exact: true }).waitFor();
  await page.locator('.energy-sim input').nth(1).fill('140');
  await page.locator('.energy-sim input').nth(2).fill('140');
  await page.waitForFunction(() => document.querySelector('.energy-map')?.getAttribute('data-excess') === 'true');
  const isoNe = await page.locator('.energy-label').filter({ hasText: 'ISO-NE' }).innerText();
  assert.match(isoNe, /\$\d+/);
  assert.doesNotMatch(isoNe, /\$-/);
  await page.getByRole('tab', { name: 'Live' }).click();
  await page.locator('.energy-label').filter({ hasText: 'ERCOT' }).click({ force: true });
  await page.locator('.energy-drawer').waitFor();
  assert.match(await page.locator('.energy-drawer').innerText(), /ERCOT/);
  assert.match(await page.locator('.energy-drawer').innerText(), /MW/);
  assert.match(await page.locator('.energy-drawer').innerText(), /Surplus|Deficit/);
  assert.match(await page.locator('.energy-drawer').innerText(), /Headroom|Tight|Balanced/);
  assert.match(await page.locator('.energy-drawer').innerText(), /HDD/);
  assert.match(await page.locator('.energy-drawer').innerText(), /Min \$/);
  assert.match(await page.locator('.energy-drawer').innerText(), /Peak \$/);
  await page.getByRole('button', { name: 'Close inspector' }).click();
  await page.getByLabel('Zip or city search').fill('94103');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await page.locator('.energy-search span').waitFor();
  await page.locator('.energy-bill').waitFor();
  assert.match(await page.locator('.energy-bill').innerText(), /¢/);
  assert.match(page.url(), /[?&]lat=/);
  assert.match(page.url(), /[?&]color=/);
  await page.getByRole('button', { name: 'Weather Alerts', exact: true }).click({ force: true });
  assert.equal(await page.getByRole('button', { name: 'Weather Alerts', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('link', { name: '← /maps' }).click();
  await page.waitForURL(base + '/maps');
});

test('utility weather risk brief opens for pge', async (t) => {
  const page = await visit(t, '/maps/us-grid/pge');
  await page.locator('.brief-shell').waitFor();
  await page.getByRole('link', { name: '← /maps/us-grid' }).waitFor();
  await page.getByLabel('Utility search').waitFor();
  await page.getByRole('button', { name: 'Share', exact: true }).waitFor();
  await page.locator('.brief-id h1').waitFor();
  await page.waitForFunction(() => {
    const title = document.querySelector('.brief-id h1')?.textContent ?? '';
    return /pacific gas/i.test(title);
  });
  assert.match(await page.locator('.brief-badge').innerText(), /IOU/);
  await page.locator('.brief-map-canvas canvas').waitFor();
  const legend = page.locator('.brief-legend');
  await legend.waitFor();
  assert.match(await legend.innerText(), /GRID/i);
  assert.match(await legend.innerText(), /Territory/);
  assert.match(await legend.innerText(), /230 kV\+ backbone/);
  assert.match(await legend.innerText(), /69–161 kV feeders/);
  assert.match(await legend.innerText(), /NWS alerts/);
  assert.match(await legend.innerText(), /PLANTS/i);
  assert.match(await legend.innerText(), /Nuclear/);
  assert.match(await legend.innerText(), /Gas/);
  assert.match(await legend.innerText(), /Hydro/);
  assert.match(await legend.innerText(), /Wind/);
  assert.match(await legend.innerText(), /Solar/);
  assert.match(await legend.innerText(), /Coal/);
  assert.match(await legend.innerText(), /Other/);
  assert.equal(await legend.locator('.brief-fuel-dots').evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length), 2);
  const overlay = await page.evaluate(() => {
    const map = document.querySelector('.brief-map')?.getBoundingClientRect();
    const legendBox = document.querySelector('.brief-legend')?.getBoundingClientRect();
    const attrib = document.querySelector('.maplibregl-ctrl-attrib, .mapboxgl-ctrl-attrib')?.getBoundingClientRect();
    return {
      legendTop: legendBox && map ? legendBox.top - map.top : -1,
      legendLeft: legendBox && map ? legendBox.left - map.left : -1,
      overlapsAttrib: Boolean(
        legendBox &&
          attrib &&
          legendBox.left < attrib.right &&
          legendBox.right > attrib.left &&
          legendBox.top < attrib.bottom &&
          legendBox.bottom > attrib.top,
      ),
    };
  });
  assert.ok(overlay.legendTop >= 0 && overlay.legendTop <= 16, `legend should sit in the map corner, got top ${overlay.legendTop}`);
  assert.ok(overlay.legendLeft >= 0 && overlay.legendLeft <= 16, `legend should sit in the map corner, got left ${overlay.legendLeft}`);
  assert.equal(overlay.overlapsAttrib, false);
  await page.getByText('Past weather impact').waitFor();
  await page.getByText('Weather risk').waitFor();
  await page.locator('.brief-bar').filter({ hasText: 'Fire' }).waitFor();
  assert.equal(await page.locator('.brief-bar').count(), 9);
  await page.locator('.brief-bar').filter({ hasText: 'Tornado' }).waitFor();
  await page.locator('.brief-bar').filter({ hasText: 'Lightning' }).waitFor();
  await page.locator('.brief-bar').filter({ hasText: 'Cold' }).waitFor();
  await page.locator('.brief-bar').filter({ hasText: 'Flood' }).waitFor();
  const stackLink = page.getByRole('link', { name: /AccuWeather stack/i });
  await stackLink.waitFor();
  assert.equal(await stackLink.getAttribute('href'), '/maps/us-grid/pge/business-case');
  await page.getByText('24/7 Meteorologist Access').waitFor();
  await page.getByText('24/7 Met', { exact: true }).waitFor();
  const fire = Number(await page.locator('.brief-bar').filter({ hasText: 'Fire' }).locator('em').innerText());
  const hurricane = Number(await page.locator('.brief-bar').filter({ hasText: 'Hurricane' }).locator('em').innerText());
  assert.ok(fire >= 70, `PG&E fire risk should spike, got ${fire}`);
  assert.ok(hurricane <= 25, `PG&E hurricane risk should stay low, got ${hurricane}`);
});

async function openBusinessCase(t, path) {
  const page = await visit(t, path);
  await page.locator('.case-shell').waitFor();
  await page.locator('.case-id h1').waitFor();
  await page.waitForFunction(() => {
    const title = document.querySelector('.case-id h1')?.textContent ?? '';
    return title.length > 1 && title !== '…';
  });
  await page.getByText('Exposure summary').waitFor();
  await page.getByText('Storm timeline').waitFor();
  await page.getByText('Product business case').waitFor();
  return page;
}

test('utility business case is a structured template for pge', async (t) => {
  const page = await openBusinessCase(t, '/maps/us-grid/pge/business-case');
  await page.getByRole('link', { name: '← /maps/us-grid/pge' }).waitFor();
  await page.waitForFunction(() => /pacific gas/i.test(document.querySelector('.case-id h1')?.textContent ?? ''));
  assert.match(await page.locator('.case-badge').innerText(), /IOU/);
  assert.match(await page.locator('.case-label').innerText(), /business case/i);
  assert.equal(await page.locator('.case-card').count(), 5);
  await page.getByRole('switch', { name: '24/7 Meteorologist Access' }).waitFor();
  await page.getByRole('switch', { name: 'Real-Time Lightning Alerting & Crew Safety' }).waitFor();
  await page.getByRole('switch', { name: 'Weather API & GIS Layers' }).waitFor();
  await page.getByRole('switch', { name: 'SkyGuard Site-Specific Warnings' }).waitFor();
  await page.getByRole('switch', { name: 'Energy & Load Forecast Data' }).waitFor();
  assert.equal(await page.locator('.brief-map-canvas').count(), 0);
  assert.match(await page.locator('.case-metrics').innerText(), /8 \/ 8/);
  assert.match(await page.locator('.case-metrics').innerText(), /3 \/ 3/);
  await page.locator('.case-hero-track').waitFor();
  await page.locator('.case-hero-legend').getByText('Protected', { exact: true }).waitFor();
  await page.locator('.case-hero-legend').getByText('Exposed', { exact: true }).waitFor();
  await page.getByText(/payback/).waitFor();
  const baseline = await page.locator('.case-metrics b').first().innerText();
  assert.match(baseline, /^\$/);
  await page.getByText('Exposure breakdown').waitFor();
  await page.getByText('Baseline residual weather risk').waitFor();
  await page.getByText('All 5 mitigations active').waitFor();
  assert.equal(await page.locator('.case-ledger-total em').innerText(), baseline);
  await page.locator('.case-track').getByText(/PSPS \/ Wildfire/).waitFor();
  await page.locator('.case-track').getByText('Day 5–7', { exact: true }).waitFor();
  await page.getByText('Buyer', { exact: true }).waitFor();
  await page.getByText('Trigger perils').waitFor();
  await page.getByText('Operational lever').waitFor();
  await page.getByText('What breaks if dropped').waitFor();
  assert.doesNotMatch(await page.locator('.case-ledger').innerText(), /% of \$/);

  const metSwitch = page.getByRole('switch', { name: '24/7 Meteorologist Access' });
  await metSwitch.focus();
  await page.keyboard.press('Enter');
  assert.equal(await metSwitch.getAttribute('aria-checked'), 'false');
  await metSwitch.click();
  assert.equal(await metSwitch.getAttribute('aria-checked'), 'true');

  await page.getByRole('switch', { name: '24/7 Meteorologist Access' }).click();
  await page.getByRole('switch', { name: 'Real-Time Lightning Alerting & Crew Safety' }).click();
  await page.waitForFunction(() => (document.querySelector('.case-metrics')?.textContent ?? '').includes('4 / 8'));
  const jumped = await page.locator('.case-metrics b').first().innerText();
  assert.notEqual(jumped, baseline);
  await page.getByText(/24\/7 Meteorologist Access dropped/).waitFor();
  await page.getByText(/Real-Time Lightning Alerting & Crew Safety dropped/).waitFor();
  await page.locator('.case-ledger').getByText(/patrol hours saved/).waitFor();
  assert.doesNotMatch(await page.locator('.case-ledger').innerText(), /avoided incidents|fires per year/i);
  assert.equal(await page.locator('.case-ledger li').filter({ hasText: 'dropped' }).count(), 2);
  assert.equal(await page.locator('.case-ledger-total em').innerText(), jumped);
  assert.equal(await page.getByText('All 5 mitigations active').count(), 0);
  assert.doesNotMatch(await page.locator('.case-ledger').innerText(), /% of \$/);
  await page.locator('.case-stage.is-blind').first().waitFor();
  assert.ok((await page.locator('.case-stage.is-blind').count()) >= 2);
  await page.getByText('Blind spot').first().waitFor();
  assert.equal(await page.locator('.case-stage').filter({ hasText: /Blind spot · \$/ }).count(), 0);
  await page.locator('.case-card').filter({ hasText: 'Real-Time Lightning Alerting & Crew Safety' }).click();
  await page.getByText(/strike-to-feeder attribution/).waitFor();
  await page.locator('.case-card').filter({ hasText: 'SkyGuard Site-Specific Warnings' }).click();
  await page.getByText('Storm Room & Emergency Management').waitFor();
});

test('utility business case scales to evergy and keeps the alias redirect', async (t) => {
  const page = await openBusinessCase(t, '/maps/us-grid/evergy/business-case');
  await page.getByRole('link', { name: '← /maps/us-grid/evergy' }).waitFor();
  await page.waitForFunction(() => /kansas city power/i.test(document.querySelector('.case-id h1')?.textContent ?? ''));
  assert.equal(await page.locator('.case-card').count(), 5);
  const evergyRisk = await page.locator('.case-metrics b').first().innerText();
  assert.match(evergyRisk, /^\$/);
  await page.getByText('Exposure breakdown').waitFor();
  assert.equal(await page.locator('.case-ledger-total em').innerText(), evergyRisk);
  const timeline = await page.locator('.case-track').innerText();
  assert.doesNotMatch(timeline, /PSPS \/ Wildfire/);
  await page.locator('.case-track').getByText(/Ice \/ Tornado|Tornado|Ice \/ Cold/).waitFor();
  await page.getByText('Trigger perils').waitFor();

  const alias = await visit(t, '/usgrid/pge/business-case');
  await alias.waitForURL(base + '/maps/us-grid/pge/business-case');
  await alias.locator('.case-shell').waitFor();
});
