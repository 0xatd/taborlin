import Image from 'next/image';
import Link from 'next/link';
import LogoStrip from './LogoStrip';
import WindMode from './WindMode';

const stats = [
  {
    value: 'Websites & Apps',
    label: 'Launch a website, sell a product online, or give your team a dashboard for daily operations.',
  },
  {
    value: 'AI Agents & APIs',
    label: 'Research sales prospects and draft follow-ups using data from the tools your team already uses.',
  },
  {
    value: 'Maps & Data',
    label: 'Track an approaching storm and see which power lines lie in its path.',
  },
];

const work = [
  {
    title: 'CheapTokens',
    label: 'Discounted AI inference credits for developers',
    url: 'https://cheaptokens.ai',
    action: 'Open product',
    status: 'Live product',
    metric: 'Checkout and API keys',
    image: '/product-screenshots/cheaptokens.png',
    imageAlt: 'CheapTokens homepage showing discounted Venice API credit pricing',
    description:
      'Buy Venice API credits at a discount and get an API key at checkout. No subscription required.',
  },
  {
    title: 'Weather Map Demo',
    label: 'Forecasts and alerts for places you follow',
    url: 'https://accuweather.taborlin.co',
    action: 'Open demo',
    status: 'Live demo',
    metric: 'AccuWeather forecasts, imagery, and official alerts',
    image: '/product-screenshots/weather-map.png',
    imageAlt: 'Taborlin weather map with an interactive forecast canvas',
    description:
      'Explore live weather, follow storm alerts, and check conditions near public assets on an independent map built with AccuWeather data.',
  },
  {
    title: 'Sunset Projects',
    label: 'Notes from past projects',
    url: 'https://github.com/0xatd/0xatd/blob/main/projects/sunset-projects.md',
    action: 'Read project stories',
    status: 'Archive',
    metric: 'Champion, Soshi, and earlier experiments',
    image: '/product-screenshots/sunset-projects.png',
    imageAlt: 'Sunset Projects archive of past Taborlin builds',
    description:
      'Alex shares what prompted each project, how it worked, and what happened after launch.',
  },
];

const capabilities = [
  {
    title: 'Revenue & Partnerships',
    description:
      'Deal structuring and procurement support for partnerships in energy, technology, and infrastructure.',
  },
  {
    title: 'Go-to-Market Strategy',
    description:
      'Pricing, positioning, and distribution plans for software products, from direct sales to partner channels.',
  },
  {
    title: 'Product & Execution',
    description:
      'Test a working prototype with customers before deciding which features to build.',
  },
  {
    title: 'Software, Data & AI',
    description:
      'Design and development for websites, web apps, APIs, and the data pipelines behind them.',
  },
];

function Navbar() {
  return (
    <nav className="site-nav" aria-label="Main">
      <Link href="/" className="site-brand">Taborlin</Link>
      <a href="#work">Products</a>
      <a href="#capabilities" className="hidden sm:block">Capabilities</a>
      <a href="mailto:hello@taborlin.co" className="site-contact">Contact</a>
    </nav>
  );
}

function Hero() {
  return (
    <section className="site-hero">
      <div className="max-w-5xl mx-auto px-6">
        <div>
          <p className="studio-label">Independent software studio</p>
          <h1>
            AI agents, APIs,{' '}
            <span>and live maps.</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg text-[#b9c1ce] max-w-xl leading-relaxed">
            Taborlin builds custom websites and web&nbsp;apps for clients and runs its own products, including CheapTokens.
          </p>
          <div className="flex flex-wrap items-center gap-4 mt-8">
            <a
              href="#work"
              className="text-sm text-[#06060B] bg-[#fafafa] hover:bg-[#e4e4e7] transition-colors px-5 py-2.5 rounded-md font-medium"
            >
              Explore the work
            </a>
            <a
              href="mailto:hello@taborlin.co"
              className="text-sm text-[#fafafa] border border-[#2a2a35] hover:border-[#3a3a45] transition-colors px-5 py-2.5 rounded-md font-medium"
            >
              Get in touch
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Stats() {
  return (
    <section className="pb-20 sm:pb-24">
      <div className="max-w-5xl mx-auto px-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 border border-[#1f1f28] rounded-lg p-5 sm:p-6 bg-[#0a0a10]">
          {stats.map((stat, i) => (
            <div
              key={stat.label}
              className={`min-w-0 text-left ${i < stats.length - 1 ? 'sm:border-r sm:border-[#1f1f28] sm:pr-5' : ''}`}
            >
              <p className="text-xl sm:text-2xl font-semibold text-[#fafafa]">{stat.value}</p>
              <p className="text-sm text-[#b0b4c0] mt-2 leading-relaxed break-words">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Work() {
  return (
    <section id="work" className="py-20 sm:py-24 border-t border-[#1f1f28]">
      <div className="max-w-5xl mx-auto px-6">
        <div className="mb-12">
          <h2 className="text-2xl font-semibold text-[#fafafa] mb-2">Products & Tools</h2>
          <p className="text-sm text-[#c3c9d5] max-w-2xl">
            Try a live product, explore a demo, or read the stories behind past projects.
          </p>
        </div>
        <div className="space-y-5">
          {work.map((item, index) => {
            const imageOnRight = index % 2 === 1;

            return (
              <article
                key={item.title}
                className="product-card group overflow-hidden bg-[#0a0a10] border border-[#1f1f28] rounded-lg hover:border-[#2a2a35] transition-colors"
              >
                <div className={imageOnRight ? 'grid lg:grid-cols-[0.92fr_1.08fr]' : 'grid lg:grid-cols-[1.08fr_0.92fr]'}>
                  <a
                    href={item.url}
                    target={item.url.startsWith('/') ? undefined : '_blank'}
                    rel="noopener"
                    aria-label={`${item.title} — ${item.action}`}
                    className={`relative block aspect-[16/10] overflow-hidden border-b border-[#1f1f28] bg-[#06060B] lg:border-b-0 ${
                      imageOnRight ? 'lg:order-2 lg:border-l' : 'lg:border-r'
                    }`}
                  >
                    <Image
                      src={item.image}
                      alt={item.imageAlt}
                      fill
                      priority={index === 0}
                      sizes="(min-width: 1024px) 540px, 100vw"
                      className="product-shot object-cover transition duration-500 group-hover:scale-[1.02]"
                    />
                  </a>
                  <div className={`min-w-0 p-6 sm:p-7 flex flex-col justify-between ${imageOnRight ? 'lg:order-1' : ''}`}>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-4">
                        <span className="text-xs text-[#b0b4c0] bg-[#16161e] border border-[#1f1f28] px-2.5 py-1 rounded-md">
                          {item.status}
                        </span>
                        <span className="text-xs text-[#a1a1aa]">{item.metric}</span>
                      </div>
                      <a
                        href={item.url}
                        target={item.url.startsWith('/') ? undefined : '_blank'}
                        rel="noopener"
                        className="text-xl font-semibold text-[#fafafa] hover:text-blue-400 transition-colors"
                      >
                        {item.title}
                        <span className="inline-block ml-1.5 text-[#a1a1aa] text-sm group-hover:text-blue-400 transition-colors">&#8599;</span>
                      </a>
                      <p className="text-sm text-[#fafafa]/70 mt-2">{item.label}</p>
                      <p className="text-sm text-[#a1a1aa] leading-relaxed mt-4">
                        {item.description}
                      </p>
                    </div>
                    <a
                      href={item.url}
                      target={item.url.startsWith('/') ? undefined : '_blank'}
                      rel="noopener"
                      className="mt-6 inline-flex w-fit text-sm text-[#fafafa] border border-[#2a2a35] hover:border-[#3a3a45] transition-colors px-4 py-2 rounded-md font-medium"
                    >
                      {item.action}
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Capabilities() {
  return (
    <section id="capabilities" className="py-20 sm:py-24 border-t border-[#1f1f28]">
      <div className="max-w-5xl mx-auto px-6">
        <div className="mb-12">
          <h2 className="text-2xl font-semibold text-[#fafafa] mb-2">Capabilities</h2>
          <p className="text-sm text-[#c3c9d5]">Software development and commercial strategy</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {capabilities.map((cap) => (
            <div key={cap.title} className="bg-[#0a0a10] border border-[#1f1f28] rounded-lg p-6">
              <h3 className="text-sm font-semibold text-[#fafafa] mb-3">{cap.title}</h3>
              <p className="text-sm text-[#a1a1aa] leading-relaxed">{cap.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Contact() {
  return (
    <section id="contact" className="py-20 sm:py-24 border-t border-[#1f1f28]">
      <div className="max-w-5xl mx-auto px-6 text-center">
        <h2 className="text-2xl font-semibold text-[#fafafa] mb-3">Let&apos;s talk</h2>
        <p className="text-sm text-[#c3c9d5] mb-8 max-w-md mx-auto leading-relaxed">
          Open to consulting projects, partnerships, and roles in product or go-to-market strategy.
        </p>
        <a
          href="mailto:hello@taborlin.co"
          className="inline-block text-sm text-[#06060B] bg-[#fafafa] hover:bg-[#e4e4e7] transition-colors px-6 py-3 rounded-md font-medium"
        >
          hello@taborlin.co
        </a>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="py-8 border-t border-[#1f1f28]">
      <div className="max-w-5xl mx-auto px-6 mb-8">
        <Link
          href="/bookshelf"
          prefetch={false}
          className="group flex flex-col-reverse sm:flex-row items-center justify-between gap-4 rounded-lg border border-[#1f1f28] bg-[#0a0a10] p-3 sm:pl-7 transition-colors hover:border-[#6e5536]"
        >
          <span className="flex w-full sm:w-auto sm:flex-col items-center sm:items-start justify-between gap-1 px-1 sm:px-0">
            <span className="text-xs text-[#a1a1aa]">Off the clock</span>
            <span className="text-base sm:text-xl font-medium text-[#fafafa]">
              My bookshelf <span aria-hidden="true" className="ml-1 inline-block text-[#e4b678] motion-safe:transition-transform group-hover:translate-x-1">→</span>
            </span>
          </span>
          <Image src="/bookshelf/top-shelf.webp" alt="" unoptimized width={1150} height={336}
            className="w-full sm:w-3/5 h-auto rounded" />
        </Link>
      </div>
      <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-xs text-[#c3c9d5]">&copy; 2026 Taborlin</p>
        <div className="flex gap-6 text-xs text-[#c3c9d5]">
          <a href="#work" className="hover:text-[#a1a1aa] transition-colors">Work</a>
          <a href="#capabilities" className="hover:text-[#a1a1aa] transition-colors">Capabilities</a>
          <a href="mailto:hello@taborlin.co" className="hover:text-[#a1a1aa] transition-colors">Email</a>
        </div>
      </div>
    </footer>
  );
}

export default function HomePage() {
  return (
    <div className="site-home relative isolate min-h-screen bg-[#06060B]">
      <a className="site-skip" href="#main">Skip to content</a>
      <WindMode><Navbar /></WindMode>
      <main id="main" className="relative z-10">
        <Hero />
        <Stats />
        <LogoStrip />
        <Work />
        <Capabilities />
        <Contact />
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
