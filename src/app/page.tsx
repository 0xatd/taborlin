import Image from 'next/image';
import Link from 'next/link';
import LogoStrip from './LogoStrip';
import { shelfBooks } from './bookshelf/series';
import ProjectGallery from './ProjectGallery';
import WindMode from './WindMode';

const specialties = [
  {
    title: 'Software products',
    description: 'Web applications and developer tools, including the infrastructure, billing, and APIs behind them.',
  },
  {
    title: 'Applied AI',
    description: 'AI agents that gather information, evaluate results, and take action through connected APIs.',
  },
  {
    title: 'Geospatial systems',
    description: 'Data pipelines and interactive maps that show how conditions change across locations and over time.',
  },
];

const work = [
  {
    title: 'CheapTokens',
    label: 'Discounted AI inference credits for developers',
    url: 'https://cheaptokens.ai',
    action: 'Open product',
    status: 'Live product',
    metric: 'Payments and API access',
    image: '/product-screenshots/cheaptokens.png',
    imageAlt: 'CheapTokens homepage showing discounted Venice API credit pricing',
    description:
      'Developers buy Venice credits and get an API key at checkout. CheapTokens tracks usage against a prepaid balance.',
  },
  {
    title: 'Weather Map Demo',
    label: 'Forecasts and alerts for places you follow',
    url: 'https://accuweather.taborlin.co',
    action: 'Open demo',
    status: 'Live demo',
    metric: 'AccuWeather forecasts, imagery, and official alerts',
    image: '/product-screenshots/pacific-northwest.webp',
    imageAlt: 'Taborlin’s map showing AccuWeather satellite imagery and weather alerts over the Pacific Northwest',
    description:
      'This independent map combines live weather imagery, forecasts, and public infrastructure data. Select a location to see which alerts apply.',
  },
  {
    title: 'Sunset Projects',
    label: 'Apps, maps, video, and Linux',
    url: 'https://github.com/0xatd/0xatd/blob/main/projects/sunset-projects.md',
    action: 'Read project stories',
    status: 'Archive',
    metric: 'Project gallery',
    gallery: true as const,
    description:
      'Open a project screenshot or watch the 15-second weather forecast for Athens.',
  },
];

const capabilities = [
  {
    title: 'Enterprise sales & partnerships',
    description:
      'Structure commercial agreements, develop partner channels, and navigate enterprise procurement.',
  },
  {
    title: 'Go-to-market strategy',
    description:
      'Identify target customers, set pricing, and choose how to distribute a new product.',
  },
  {
    title: 'Product strategy',
    description:
      'Decide which customer problems to solve, test prototypes, and set priorities for the product roadmap.',
  },
  {
    title: 'Software architecture',
    description:
      'Design the services, APIs, and data pipelines behind a product and take them into production.',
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
            Product engineering.{' '}
            <span>Commercial strategy.</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg text-[#b9c1ce] max-w-2xl leading-relaxed">
            I build software for clients and run my own products through Taborlin. I also advise teams on pricing, partnerships, and enterprise sales.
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

function Specialties() {
  return (
    <section className="pb-20 sm:pb-24">
      <div className="max-w-5xl mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 border border-[#1f1f28] rounded-lg p-5 sm:p-6 bg-[#0a0a10]">
          {specialties.map((specialty, i) => (
            <div
              key={specialty.title}
              className={`min-w-0 text-left ${i < specialties.length - 1 ? 'md:border-r md:border-[#1f1f28] md:pr-5' : ''}`}
            >
              <h2 className="text-xl lg:text-2xl font-semibold text-[#fafafa]">{specialty.title}</h2>
              <p className="text-sm text-[#b0b4c0] mt-2 leading-relaxed break-words">{specialty.description}</p>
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
            Explore live software, try a demo, or look through earlier projects.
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
                  {item.gallery ? <ProjectGallery /> : (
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
                        preload={index === 0}
                        sizes="(min-width: 1024px) 540px, 100vw"
                        className="product-shot object-cover transition duration-500 group-hover:scale-[1.02]"
                      />
                    </a>
                  )}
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
        <Link href="/bookshelf" prefetch={false} className="shelf-feature">
          <span className="shelf-feature-copy">
            <span className="shelf-feature-kicker">Off the clock</span>
            <span className="shelf-feature-title">My bookshelf</span>
            <span className="shelf-feature-action">
              Browse {shelfBooks.length} books <span aria-hidden="true">→</span>
            </span>
          </span>
          <Image src="/bookshelf/top-shelf.webp" alt="" unoptimized width={1380} height={684} />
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
        <Specialties />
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
