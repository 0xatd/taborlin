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
The wind icon toggles the background separately from the Wind map button.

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

The homepage footer links to the read-only shelf at `/bookshelf`. Each volume
has a shareable fragment such as `/bookshelf#the-hobbit`. Edit the public
selections and reading guides in `src/app/bookshelf/series.ts`. Use `display`
to show just the first few books from a longer guide. The arrangements live
in `shelves.ts` and `Bookcase.tsx`. Keep personal exports and notes outside
this repository. The only browser setting saved here is the neon preference.

Run both browser suites against the built site on port 3187 with
`CHROME_PATH=/usr/bin/chromium node --test tests/*.mjs`. The bookshelf tests
block external images to exercise the illustrated fallback covers.
