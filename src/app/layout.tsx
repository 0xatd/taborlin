import type { Metadata } from 'next';
import 'mapbox-gl/dist/mapbox-gl.css';
import './globals.css';

const title = 'Taborlin | Independent software studio';
const description =
  'Taborlin builds custom websites and web apps for clients and runs its own products. Explore AI agents, APIs, and live maps.';

export const metadata: Metadata = {
  metadataBase: new URL('https://taborlin.co'),
  title: { default: title, template: '%s — Taborlin' },
  description,
  openGraph: { title, description, url: 'https://taborlin.co', siteName: 'Taborlin', type: 'website' },
  twitter: { card: 'summary_large_image', title, description },
  alternates: { canonical: 'https://taborlin.co' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'Taborlin',
              url: 'https://taborlin.co',
              description,
              sameAs: ['https://github.com/0xatd'],
            }),
          }}
        />
        {children}
      </body>
    </html>
  );
}
