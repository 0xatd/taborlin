// Run after `npm run build` and `npm run start -- --port 3187`.
// BASE_URL may point to a preview; CHROME_PATH selects a local Chromium binary.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
});
const base = process.env.BASE_URL || 'http://localhost:3187';
const fixture = (hour) => {
  const body = Buffer.alloc(1440 * 721 * 2, Buffer.from([156 + hour, 128]));
  return {
    body,
    contentType: 'application/octet-stream',
    headers: {
      'X-Wind-Valid': new Date(Date.UTC(2026, 11, 17, 12 + hour)).toISOString(),
      'X-Wind-Run': '2026-12-17T06:00:00Z',
    },
  };
};
try {
  await test('wind continuity and interaction regressions', async (t) => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let fail = false;
    let requests = 0;
    await page.route('**/api/wind/field*', (route) => {
      requests++;
      const hour = Number(new URL(route.request().url()).searchParams.get('hour'));
      return route.fulfill(fail ? { status: 503, body: 'Unavailable' } : fixture(hour));
    });
    // Real Mapbox camera, deterministic tile-free style, no provider credentials.
    await page.route('**/api/mapbox-token', (route) =>
      route.fulfill({ json: { token: 'pk.test', styleUrl: `${base}/test-map-style` } }),
    );
    await page.route('**/test-map-style', (route) =>
      route.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#07101a' } }],
        },
      }),
    );
    await page.addInitScript(() => {
      window.windProbe = { sizes: 0, reprojections: 0, lightning: 0 };
      const width = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
      Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
        ...width,
        set(value) {
          if (this.classList.contains('absolute')) window.windProbe.sizes++;
          width.set.call(this, value);
        },
      });
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (...args) {
        if (this.canvas.classList.contains('absolute')) window.windProbe.reprojections++;
        return draw.apply(this, args);
      };
      const stroke = CanvasRenderingContext2D.prototype.stroke;
      CanvasRenderingContext2D.prototype.stroke = function (...args) {
        if (this.shadowBlur === 9) window.windProbe.lightning++;
        return stroke.apply(this, args);
      };
    });
    await page.goto(`${base}/?wind=1`);
    await page.waitForFunction(() => document.querySelector('.wind-mapbox')?.dataset.center);
    await page.waitForTimeout(2300);
    const camera = () => page.locator('.wind-mapbox').evaluate((e) => e.dataset.center);
    await t.test('panning reprojects trails without another network request', async () => {
      const initial = await camera();
      const before = await page.evaluate(() => ({ ...window.windProbe }));
      const oldRequests = requests;
      await page.keyboard.down('Control');
      await page.mouse.move(600, 400);
      await page.mouse.down();
      await page.mouse.move(800, 480, { steps: 12 });
      await page.mouse.up();
      await page.keyboard.up('Control');
      assert.notEqual(await camera(), initial);
      await page.waitForTimeout(2300);
      assert.equal(requests, oldRequests, 'global wind field covers every viewport');
      const after = await page.evaluate(() => ({ ...window.windProbe }));
      assert.ok(after.reprojections > before.reprojections, 'trail bitmap must follow the map');
      assert.equal(after.sizes, before.sizes, 'data update must not clear/reset the canvas');
    });
    await t.test('resizing preserves the camera', async () => {
      const before = await camera();
      await page.setViewportSize({ width: 1000, height: 650 });
      await page.waitForTimeout(150);
      assert.equal(await camera(), before);
    });
    await t.test('two-finger double taps accept staggered finger release', async () => {
      await page.evaluate(() => {
        const target = document.querySelector('main');
        const tap = () => {
          const a = new Touch({ identifier: 1, target, clientX: 650, clientY: 350 });
          const b = new Touch({ identifier: 2, target, clientX: 700, clientY: 350 });
          const emit = (type, touches, changedTouches) =>
            target.dispatchEvent(
              new TouchEvent(type, { bubbles: true, cancelable: true, touches, changedTouches }),
            );
          emit('touchstart', [a], [a]);
          emit('touchstart', [a, b], [b]);
          emit('touchend', [b], [a]);
          emit('touchend', [], [b]);
        };
        // First double-tap makes a hurricane; second makes observable lightning.
        tap();
        tap();
        tap();
        tap();
      });
      await page.waitForFunction(() => window.windProbe.lightning > 0, null, { timeout: 3000 });
    });
    await t.test('fullscreen gets native drag, zoom, forecast, units and retry controls', async () => {
      await page.goto(`${base}/?wind=map`);
      await page.locator('.wind-reading').waitFor();
      const center = await camera();
      const count = requests;
      await page.mouse.move(240, 300);
      await page.mouse.down();
      await page.mouse.move(440, 320, { steps: 8 });
      await page.mouse.up();
      await page.waitForFunction(
        (initial) => document.querySelector('.wind-mapbox').dataset.center !== initial,
        center,
      );
      const zoom = await page.locator('.wind-mapbox').getAttribute('data-zoom');
      await page.mouse.wheel(0, -240);
      await page.waitForFunction(
        (value) => document.querySelector('.wind-mapbox').dataset.zoom !== value,
        zoom,
      );
      assert.equal(requests, count);
      await page.getByLabel('Wind speed unit').selectOption('kt');
      assert.match(await page.locator('.wind-reading').innerText(), /kt/);
      const current = await page.locator('.wind-reading strong').innerText();
      const before = await page.evaluate(() => window.windProbe.sizes);
      await page.getByRole('button', { name: '+6h', exact: true }).click();
      await page.waitForFunction(
        (old) => document.querySelector('.wind-reading strong').innerText !== old,
        current,
      );
      assert.equal(
        await page.evaluate(() => window.windProbe.sizes),
        before,
        'data update must not reset the canvas',
      );
      await page.getByRole('button', { name: 'Pause animation' }).click();
      await page.getByRole('button', { name: 'Animate wind' }).click();
      fail = true;
      await page.getByRole('button', { name: '+9h', exact: true }).click();
      await page.getByText(/Update failed/).waitFor({ timeout: 5000 });
      assert.match(await page.locator('.wind-valid').innerText(), /18:00/);
      fail = false;
      await page.getByRole('button', { name: 'Retry' }).click();
      await page.getByText(/21:00/).waitFor({ timeout: 5000 });
      await page.keyboard.press('Escape');
      await page.locator('[role=dialog]').waitFor({ state: 'detached', timeout: 5000 });
    });
    await t.test('page remains scrollable and the effect can be disabled', async () => {
      await page.mouse.move(700, 300);
      await page.mouse.wheel(0, 450);
      await page.waitForFunction(() => scrollY > 0, null, { timeout: 3000 });
      await page.locator('.theme-cycle').click();
      assert.equal(await page.locator('.theme-cycle').getAttribute('data-mode'), 'dark');
      assert.equal(await page.locator('.wind-mapbox').count(), 0);
      assert.deepEqual(errors, []);
    });
    await page.close();
  });

  async function mockMap(page) {
    await page.route('**/api/wind/field*', (route) => {
      const hour = Number(new URL(route.request().url()).searchParams.get('hour'));
      return route.fulfill(fixture(hour));
    });
    await page.route('**/api/mapbox-token', (route) =>
      route.fulfill({ json: { token: 'pk.test', styleUrl: `${base}/test-map-style` } }),
    );
    await page.route('**/test-map-style', (route) =>
      route.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#07101a' } }],
        },
      }),
    );
  }

  await test('ambient wind starts on, stays scrollable, and remembers the theme', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await mockMap(page);
    await page.goto(`${base}/`);
    const cycle = page.locator('.theme-cycle');
    await cycle.waitFor();
    assert.equal(await cycle.getAttribute('data-mode'), 'wind');
    assert.match(await cycle.getAttribute('aria-label'), /Wind mode\. Switch to Dark/);
    assert.equal(await page.getByRole('link', { name: 'Map Gallery' }).getAttribute('href'), '/maps');
    assert.equal(await page.getByRole('link', { name: 'Site Blueprint' }).getAttribute('href'), '/blueprint');
    assert.equal(await page.locator('[role=dialog]').count(), 0);
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 600);
    await page.waitForFunction(() => scrollY > 0);
    await cycle.click();
    assert.equal(await cycle.getAttribute('data-mode'), 'dark');
    assert.match(await cycle.getAttribute('aria-label'), /Dark mode\. Switch to Light/);
    assert.equal(await page.evaluate(() => localStorage.getItem('taborlin-theme')), 'dark');
    await page.locator('.wind-mapbox').waitFor({ state: 'detached' });
    await page.reload();
    await page.locator('.theme-cycle[data-mode="dark"]').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    assert.equal(await page.locator('.wind-view').count(), 0);
    await page.locator('.theme-cycle').click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    assert.equal(await page.locator('.theme-cycle').getAttribute('data-mode'), 'light');
    assert.equal(await page.evaluate(() => localStorage.getItem('taborlin-theme')), 'light');
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
    await page.locator('.theme-cycle').click();
    assert.equal(await page.locator('.theme-cycle').getAttribute('data-mode'), 'wind');
    assert.equal(await page.evaluate(() => localStorage.getItem('taborlin-theme')), 'wind');
    await page.locator('.wind-mapbox').waitFor();
    assert.equal(await page.locator('[role=dialog]').count(), 0);
    const halves = await page
      .locator('.marquee-track > div')
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().width));
    assert.equal(halves.length, 2);
    assert.ok(Math.abs(halves[0] - halves[1]) < 1, 'logo loop halves must match');
    await page.close();
  });

  await test('an old auto-saved off value no longer keeps the ambient wind off', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await mockMap(page);
    await page.addInitScript(() => localStorage.setItem('taborlin-wind-mode', 'false'));
    await page.goto(`${base}/`);
    const cycle = page.locator('.theme-cycle');
    await cycle.waitFor();
    assert.equal(await cycle.getAttribute('data-mode'), 'wind');
    await page.locator('.wind-mapbox').waitFor();
    await cycle.click();
    assert.equal(await page.evaluate(() => localStorage.getItem('taborlin-theme')), 'dark');
    await page.reload();
    await page.locator('.theme-cycle[data-mode="dark"]').waitFor();
    assert.equal(await page.locator('.wind-view').count(), 0);
    await page.close();
  });

  await test('reduced motion still defaults to wind and can switch to dark', async () => {
    const page = await browser.newPage({
      viewport: { width: 1100, height: 700 },
      reducedMotion: 'reduce',
    });
    await mockMap(page);
    await page.goto(`${base}/`);
    const cycle = page.locator('.theme-cycle');
    await cycle.waitFor();
    assert.equal(await cycle.getAttribute('data-mode'), 'wind');
    await page.locator('.wind-mapbox').waitFor();
    await cycle.click();
    await page.locator('.wind-view').waitFor({ state: 'detached' });
    await page.evaluate(() => localStorage.setItem('taborlin-theme', 'wind'));
    await page.reload();
    await page.locator('.theme-cycle[data-mode="wind"]').waitFor();
    assert.equal(await page.locator('.theme-cycle').getAttribute('data-mode'), 'wind');
    await page.close();
  });

  await test('wind explorer respects Back and direct links without overriding the background', async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
    page.setDefaultTimeout(8000);
    await mockMap(page);
    await page.goto(base + '/?wind=0#work');
    await page.locator('.wind-view').waitFor({ state: 'detached' });
    await page.goto(base + '/?wind=map');
    await page.locator('.wind-reading').waitFor();
    assert.equal(new URL(page.url()).search, '?wind=map');
    await page.goBack();
    await page.locator('.wind-view').waitFor({ state: 'detached' });
    assert.equal(page.url(), base + '/?wind=0#work');
    await page.goForward();
    await page.getByRole('dialog', { name: 'Wind map' }).waitFor();
    await page.getByRole('button', { name: 'Close wind map' }).click();
    await page.locator('[role=dialog]').waitFor({ state: 'detached' });
    await page.evaluate(() => localStorage.setItem('taborlin-theme', 'dark'));
    await page.goto(base + '/?wind=map');
    await page.locator('.wind-reading').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.wind-view').waitFor({ state: 'detached' });
    assert.equal(page.url(), base + '/');
    await page.close();
  });

  await test('homepage copy and wind controls fit on narrow phones', async () => {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.goto(base + '/');
    assert.doesNotMatch(await page.locator('main').innerText(), /\bwe\b/i);
    await page.evaluate(() => document.fonts.ready);
    const hero = page.locator('.site-hero');
    assert.match(await hero.innerText(), /Product engineering/);
    assert.match(await hero.innerText(), /Commercial strategy/);
    assert.doesNotMatch(await hero.innerText(), /CheapTokens/);
    for (const width of [320, 360, 390, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 780 });
      const fits = await page.evaluate(() => {
        const nav = document.querySelector('.site-nav');
        const controls = document.querySelector('.wind-actions').getBoundingClientRect();
        const heading = document.querySelector('h1');
        const lineHeight = parseFloat(getComputedStyle(heading).lineHeight);
        return heading.clientHeight <= 2 * lineHeight + 1 && heading.scrollWidth <= heading.clientWidth &&
          nav.scrollWidth <= nav.clientWidth && controls.right <= innerWidth &&
          controls.bottom < document.querySelector('h1').getBoundingClientRect().top;
      });
      assert.ok(fits, 'header at ' + width);
    }
    await page.close();
  });
} finally {
  await browser.close();
}

await test('wind API bounds, fresh-cache expiry, and provider recovery', async () => {
  const { readFileSync } = await import('node:fs');
  const { default: ts } = await import('typescript');
  const { default: vm } = await import('node:vm');
  const source = readFileSync(new URL('../src/app/api/wind/route.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let now = Date.now();
  let calls = 0;
  let fail = false;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    URL,
    AbortSignal,
    setTimeout,
    Date: class extends Date {
      static now() {
        return now;
      }
    },
    console: { error() {} },
    require: () => ({ NextResponse: { json: (body, options) => ({ body, headers: options.headers }) } }),
    fetch: async (url) => {
      calls++;
      if (fail) return { ok: false, status: 429 };
      // Exercise a realistic request-size limit even when the provider is mocked.
      if (url.href.length > 8192) return { ok: false, status: 414 };
      return {
        ok: true,
        json: async () =>
          url.searchParams
            .get('latitude')
            .split(',')
            .map(() => ({
              current: { time: '2026-09-11T17:30', wind_speed_10m: 12, wind_direction_10m: 270 },
            })),
      };
    },
  });
  const get = (path) => exports.GET({ url: `http://localhost${path}` });
  const initial = await get('/api/wind');
  assert.equal(initial.body.source, 'Open-Meteo');
  assert.equal(initial.body.points.length, 220);
  await get('/api/wind?west=-206&south=-7.5&east=-41&north=69');
  assert.equal(calls, 1, 'equivalent broad bounds share one fresh provider result');
  now += 6 * 60 * 1000;
  await get('/api/wind');
  assert.equal(calls, 2, 'expired values are not served as fresh');
  const zoomed = await get('/api/wind?west=-100&south=37.5&east=-72&north=50');
  assert.equal(zoomed.body.source, 'Open-Meteo', 'zoom must not silently switch to simulated wind');
  assert.equal(zoomed.body.points.length, 589);
  assert.ok(zoomed.body.points.every((point) => point.speedMph === 12 && point.directionDegrees === 270));
  const region = await get('/api/wind?west=-126&south=30&east=-115&north=43');
  assert.ok(region.body.points.length > 220 && region.body.points.length <= 600);
  now += 6 * 60 * 1000;
  fail = true;
  assert.equal((await get('/api/wind')).body.source, 'unavailable');
  fail = false;
  assert.equal(
    (await get('/api/wind')).body.source,
    'Open-Meteo',
    'failed fetch is evicted so recovery can retry',
  );
});

await test('GFS sampling wraps longitudes and converts northward winds to screen coordinates', async () => {
  const { readFileSync } = await import('node:fs');
  const { default: ts } = await import('typescript');
  const { default: vm } = await import('node:vm');
  const source = readFileSync(new URL('../src/app/wind-field.ts', import.meta.url), 'utf8');
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports },
  );
  const data = new Uint8Array(1440 * 721 * 2).fill(128);
  data[2 * (360 * 1440)] = 140;
  data[2 * (360 * 1440) + 1] = 140;
  const origin = exports.windAt(data, 0, 0);
  assert.ok(origin.x > 1 && origin.y === -origin.x);
  assert.equal(exports.windAt(data, -0.125, 0).x, origin.x / 2);
  assert.equal(exports.windAt(data, 359.875, 0).x, origin.x / 2);
  assert.equal(exports.windAt(data, -720, 0).x, origin.x);
  assert.equal(exports.windAt(data, 360, -90).x, 0);
  const invalid = await fetch(base + '/api/wind/field?hour=1');
  assert.equal(invalid.status, 400);
});

await test('homepage keeps projects reachable and ORPG unlisted', async () => {
  const homepage = await (await fetch(base)).text();
  assert.ok(homepage.includes('https://cheaptokens.ai'));
  assert.ok(homepage.includes('https://accuweather.taborlin.co'));
  assert.ok(homepage.includes('https://github.com/0xatd/0xatd/blob/main/projects/sunset-projects.md'));
  assert.ok(homepage.includes('Weather Map Demo'));
  assert.ok(homepage.includes('Sunset Projects'));
  assert.doesNotMatch(homepage, /projects\/champion\.md|href="\/soshi"/);
  assert.match(homepage, /Commercial experience across/);
  assert.ok(homepage.includes('/logos/accuweather.svg'));
  assert.ok(homepage.includes('href="/blueprint"'));
  assert.match(homepage, />Site Blueprint</);
  assert.doesNotMatch(homepage, /Commercial background across/);
  for (const name of ['Esri', 'DTN', 'WeatherXM', 'Spireon', 'Enterprise Holdings', 'XYO Network']) {
    assert.ok(homepage.includes(name), name);
  }
  assert.ok(homepage.includes('/logos/enterprise.svg'));
  assert.ok(homepage.includes('/logos/spireon.png'));
  assert.doesNotMatch(homepage, /logo-item-with-wordmark|\/logos\/spireon\.svg|\/logos\/enterpriseholdings\.svg/);
  assert.doesNotMatch(
    homepage,
    /Orpheus AI|Enline Energy|Milsoft|Grubhub|Everbridge|American International Group|Trueo|Motic/,
  );
  assert.doesNotMatch(homepage, /(?:soshi|champion)\.taborlin\.co|href="\/orpg"/);
  assert.equal((await fetch(base + '/soshi')).status, 200);
  const game = await (await fetch(base + '/orpg')).text();
  assert.match(game, /noindex/);
  assert.match(game, /href="https:\/\/orpg\.taborlin\.co/);
  assert.doesNotMatch(await (await fetch(base + '/sitemap.xml')).text(), /\/orpg/);
});
