import type { Metadata } from 'next';
import 'mapbox-gl/dist/mapbox-gl.css';
import { THEME_BOOTSTRAP_SCRIPT } from './theme';
import './globals.css';

const title = 'Taborlin | Product engineering and commercial strategy';
const description =
  'Taborlin builds and runs software products across AI, payments, and mapping. The studio advises teams on pricing, partnerships, and enterprise sales.';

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
    <html lang="en" className="dark" data-theme="wind" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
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
