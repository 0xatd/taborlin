'use client';

import { useState } from 'react';

type Company = {
  /** Display name. Used as alt text and the tooltip / text fallback. */
  name: string;
  /**
   * Optional self-hosted logo path under /public. When provided, the
   * image is rendered with the shared .logo-item treatment and the
   * text fallback only kicks in if the request fails. When omitted,
   * the company renders as a styled text wordmark.
   *
   * Why self-hosted: external CDNs (Brandfetch, Clearbit) now require
   * client IDs or return HTML error pages on rate limit, which renders
   * as broken images on the homepage. Local SVGs/PNGs are free and
   * deterministic.
   */
  logo?: string;
  /** Short text shown when the logo fails or is intentionally absent. */
  fallback?: string;
  /** Optional text shown beside a mark when the icon alone is too ambiguous. */
  wordmark?: string;
  /** Extra classes on the logo image, after `.logo-item`. */
  itemClassName?: string;
  /**
   * Tailwind classes layered on top of .logo-text for the text fallback
   * (used for brand-specific type treatments).
   */
  textClassName?: string;
};

/**
 * Commercial experience, in visual order. Logos live in public/logos/.
 * The .logo-item CSS in globals.css re-colors any source to the same
 * muted off-white, so source color does not matter when the background
 * is transparent. Esri is slightly taller so the horizontal lockup
 * matches the cap height of the other marks.
 */
const companies: Company[] = [
  { name: 'Esri', logo: '/logos/esri.svg', itemClassName: 'logo-item-esri' },
  { name: 'AccuWeather', logo: '/logos/accuweather.svg', itemClassName: 'logo-item-accuweather' },
  { name: 'DTN', logo: '/logos/dtn.svg' },
  { name: 'WeatherXM', logo: '/logos/weatherxm.png' },
  { name: 'Spireon', logo: '/logos/spireon.png' },
  { name: 'Enterprise Holdings', logo: '/logos/enterprise.svg' },
  { name: 'XYO Network', logo: '/logos/xyo.svg' },
];

function LogoItem({ company }: { company: Company }) {
  const [failed, setFailed] = useState(false);

  // Wrap every entry in a tooltip container so hover shows the company
  // name via a fast CSS-driven tooltip (browser-native `title` has a
  // ~500-1000ms delay and cannot be retimed).
  const tooltip = (inner: React.ReactNode) => (
    <span
      className="logo-tooltip shrink-0"
      data-tooltip={company.name}
      aria-label={company.name}
    >
      {inner}
    </span>
  );

  if (!company.logo || failed) {
    return tooltip(
      <span className={`logo-text select-none ${company.textClassName ?? ''}`}>
        {company.fallback ?? company.name}
      </span>,
    );
  }

  return tooltip(
    <span className="inline-flex items-center justify-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={company.logo}
        alt={company.name}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={['logo-item', company.wordmark && 'logo-item-with-wordmark', company.itemClassName]
          .filter(Boolean)
          .join(' ')}
      />
      {company.wordmark ? (
        <span className={`logo-text select-none ${company.textClassName ?? ''}`}>
          {company.wordmark}
        </span>
      ) : null}
    </span>,
  );
}

export default function LogoStrip() {
  return (
    <section className="pb-20 sm:pb-24">
      <div className="max-w-4xl mx-auto px-6 mb-8 text-center">
        <p className="text-xs text-[#c3c9d5] uppercase tracking-widest">
          Commercial experience across
        </p>
      </div>
      {/*
        The mask uses overflow-x:hidden (via .marquee-mask) rather than
        overflow:hidden on all axes, so vertical tooltips above the
        strip are not clipped. The horizontal mask gradient still
        fades the marquee into the page edges.

        Each copy is its own row with an end gap equal to the item gap,
        so translating the track by exactly half its width lands on the
        same seam and the logo loop does not jump.
      */}
      <div className="marquee-mask">
        <div className="marquee-track flex w-max">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className="flex items-center gap-12 sm:gap-16 pr-12 sm:pr-16"
              aria-hidden={copy === 1 ? true : undefined}
            >
              {companies.map((co) => (
                <LogoItem key={`${co.name}-${copy}`} company={co} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
