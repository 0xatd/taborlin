import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Soshi',
  description: 'How Taborlin plans, reviews, and measures social posts with Soshi.',
  alternates: { canonical: '/soshi' },
  openGraph: { title: 'Soshi — Taborlin', url: '/soshi', images: ['/product-screenshots/soshi.png'] },
};

export default function SoshiPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 pb-16">
      <nav className="flex h-16 items-center justify-between border-b border-white/10 text-sm">
        <Link href="/" className="font-semibold">
          Taborlin
        </Link>
        <Link href="/#work" className="text-zinc-400 hover:text-white">
          ← All products
        </Link>
      </nav>
      <section className="grid gap-8 py-14 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:py-20">
        <div>
          <p className="mb-4 text-sm font-medium text-sky-300">Internal tool</p>
          <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">Soshi</h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-zinc-300">
            We use Soshi to turn product updates into social posts. It keeps drafts, approvals, and the
            publishing calendar in one workspace.
          </p>
          <p className="mt-5 text-sm text-zinc-400">Access is limited to the Taborlin team.</p>
        </div>
        <Image
          src="/product-screenshots/soshi.png"
          alt="Soshi social publishing workspace"
          width={1440}
          height={900}
          priority
          className="rounded-xl border border-white/10"
        />
      </section>
      <section aria-label="Workflow" className="grid gap-8 border-t border-white/10 pt-9 sm:grid-cols-3">
        {[
          ['Plan', 'Collect ideas from work in progress and choose which ones fit each audience.'],
          ['Review', 'Draft a post, review the wording, and approve it before it goes out.'],
          ['Measure', 'Compare how posts perform and use the results to plan the next round.'],
        ].map(([title, detail]) => (
          <div key={title}>
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">{detail}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
