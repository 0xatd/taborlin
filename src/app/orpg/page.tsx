import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'ORPG',
  robots: { index: false },
  description: 'Explore Lowwater on this device or sign in to its shared world.',
  alternates: { canonical: 'https://taborlin.co/orpg' },
  openGraph: {
    title: 'ORPG — Lowwater',
    description: 'Explore an original dark-fantasy world in the making.',
    url: 'https://taborlin.co/orpg',
    images: ['/orpg/greyhaven-harbor.png'],
  },
};

export default function OrpgPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 pb-16">
      <nav
        className="flex h-16 items-center justify-between border-b border-white/10 text-sm"
        aria-label="Project navigation"
      >
        <Link href="/" className="font-semibold tracking-wide">
          Taborlin
        </Link>
        <Link href="/#work" className="text-zinc-400 hover:text-white">
          All projects ↗
        </Link>
      </nav>
      <section className="grid gap-8 py-10 md:grid-cols-[1fr_1.2fr] md:items-center md:py-14">
        <div>
          <p className="mb-4 text-xs uppercase tracking-[0.25em] text-amber-300/80">ORPG · In development</p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight md:text-5xl">
            The riverlands
            <br />
            of Lowwater.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-zinc-400">
            Begin in Greyhaven, a harbor town in Reedmere. Follow the river trade, visit the market, or take
            the road out of town.
          </p>
          <a
            href="https://orpg.taborlin.co"
            className="mt-7 inline-flex rounded-md bg-amber-200 px-6 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-100"
          >
            Open ORPG ↗
          </a>
          <p className="mt-3 text-xs text-zinc-500">Choose Play now to explore without an account.</p>
        </div>
        <figure>
          <Image
            src="/orpg/greyhaven-harbor.png"
            alt="Greyhaven harbor-town prototype, with districts, streets, warehouses, a keep and waterfront."
            width={1440}
            height={900}
            priority
            className="h-auto w-full rounded-lg border border-white/10"
          />
          <figcaption className="mt-3 text-xs text-zinc-500">Greyhaven · Harbor prototype</figcaption>
        </figure>
      </section>
      <section className="grid gap-8 border-t border-white/10 pt-8 md:grid-cols-2">
        <div>
          <h2 className="text-lg font-medium">On this device</h2>
          <p className="mt-3 max-w-lg leading-relaxed text-zinc-400">
            Choose Play now for a local visit. Your progress stays in this browser.
          </p>
        </div>
        <div>
          <h2 className="text-lg font-medium">Shared world</h2>
          <p className="mt-3 max-w-lg leading-relaxed text-zinc-400">
            Sign in from the game menu to join the shared version of Lowwater. The world continues while
            you’re away.
          </p>
        </div>
      </section>
    </main>
  );
}
