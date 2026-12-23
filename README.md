# Taborlin

The website for Taborlin, a consulting business and home for independent software projects across AI, developer tools, maps, games, and payments.

**Status: active company website.** Project code lives in separate repositories. For current work and retired-project case studies, see the [project portfolio](https://github.com/0xatd).

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy

Push to main to deploy to Vercel at [taborlin.co](https://taborlin.co).

## Wind map

Set `MAPBOX_PUBLIC_TOKEN` in `.env.local` to a browser-safe Mapbox token.
Open `/?wind=map` for the full explorer or `/?wind=1` for the homepage background.
The homepage background defaults to the live wind map. The Wind / Dark / Light control
in the top right switches among that canvas, the plain dark background, and a light
paper theme, and remembers the choice. Map Gallery opens `/maps`.

The explorer uses the [NOAA GFS model on AWS](https://registry.opendata.aws/noaa-gfs-bdp-pds/).
`/api/wind/field?hour=0` selects the current UTC hour. Valid offsets are 0 through 24
in three-hour steps. The server reads the indexed 10 m U/V byte range from the
0.25-degree forecast and falls back to the preceding model run for the same valid
time if needed. The response contains 1440 × 721 pairs of bytes from north to south
starting at Greenwich, with timestamps in `X-Wind-Valid` and `X-Wind-Run`.
The legacy `/api/wind` JSON route still supports bounded Open-Meteo queries.
Neither route supplies simulated data when upstream requests fail.

After building and starting the site on port 3187, run the regression suite with
`CHROME_PATH=/usr/bin/chromium node --test tests/wind-browser.mjs`. The map tests
use local fixtures for Mapbox and NOAA. The two API routes require outbound internet
access for live data.

## Bookshelf

A small desk globe on the second shelf opens the directory at `/maps`. From there, `wind/` opens the existing wind explorer and `us-grid/` opens the US Electric Grid map. A canister of rolled blueprints on the classics shelf opens the architectural directory at `/blueprint`. The sheet discovers public `page.tsx` routes at build time and uses a small metadata map for names, wings, and captions. A redacted annex stays locked until `POST /api/blueprint/unlock` accepts `BLUEPRINT_PASSWORD`. After unlock, the annex lists `akash.taborlin.co` and, when `CLOUDFLARE_DNS_READ_TOKEN` is set, other active `taborlin.co` web subdomains from Cloudflare DNS. The grid map tells one story: about 3,000 local utilities pull demand, nearby plants dispatch by merit order, and 230 kV+ HIFLD lines carry that power. Utility MW follows customers, a longitude-shifted diurnal curve shaped by the active date, local heating and cooling from live weather, and the active scenario. Nuclear and hydro hold as baseload, solar follows local daylight and cloud cover, wind follows local wind speed, and gas peakers cover the remaining peaks. Particles run from plants along transmission corridors to the utilities they serve; trail width follows MW, and color follows fuel or corridor congestion. A 72-hour scrubber shows the story date and time: live clock for a normal day, mid-January for a Northeast cold snap, and mid-July for a Texas heat dome, with a day/night terminator synced to that same clock. Live weather comes from `/api/grid/weather`, which tries Open-Meteo, then NWS, then a climatology fallback.

The homepage footer links to the read-only shelf at `/bookshelf`. Each volume
has a shareable fragment such as `/bookshelf#the-hobbit`. Edit the public
selections and full reading guides in `src/app/bookshelf/series.ts`. The
`display` field accepts a count or specific volume numbers. Other series and
individual titles live in `fiction.ts`. The arrangements live
in `shelves.ts` and `Bookcase.tsx`. Keep personal exports and notes outside
this repository. The only browser setting saved here is the neon preference for each light.

Search results link to book details. **Show on shelf** focuses the physical
copy, so it only appears on entries included in the display. A group of
`Volumes` can have its own plaque within a `Bay`. Leave mixed singles unlabelled.

The homepage uses `public/bookshelf/top-shelf.webp` (1380 × 684). The social
preview uses `public/bookshelf/bookshelf-card.jpg` (1200 × 630). Refresh both
from the top two rows with reduced motion enabled when those rows change.

Run the browser suites against the built site on port 3187 with
`CHROME_PATH=/usr/bin/chromium node --test tests/*.mjs`. The bookshelf tests
block external images to exercise the illustrated fallback covers.

## Project gallery

`ProjectGallery.tsx` contains the archive sequence and the eight preview tiles.
The project screenshots and captioned clip live under `public/product-screenshots`.
The gallery draws on the [Sunset Projects archive](https://github.com/0xatd/0xatd/blob/main/projects/sunset-projects.md),
[Spatix](https://github.com/0xatd/spatix), the Studio start screen, a personal Omarchy wallpaper banner
and the [Athens demo](https://github.com/0xatd/weatherxm-venice-forecast-video/tree/main/examples/athens-2026-05-15).
The satellite view is a capture from [the weather demo](https://accuweather.taborlin.co/).
