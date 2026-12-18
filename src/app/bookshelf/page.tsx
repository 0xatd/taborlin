import type { Metadata } from 'next';
import Bookshelf from './Bookshelf';
import './shelf.css';

const title = 'My bookshelf';
const description =
  'A few favorite worlds, from the Shire to Arrakis. Open a book to explore its series and reading order.';

const card = {
  url: '/bookshelf/bookshelf-card.jpg',
  width: 1200,
  height: 630,
  alt: 'Two shelves of fantasy and science fiction books lit by a neon wolf against a map.',
};

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/bookshelf' },
  openGraph: { title, description, url: '/bookshelf', type: 'website', images: [card] },
  twitter: { card: 'summary_large_image', title, description, images: [card] },
};
export default function BookshelfPage() {
  return <Bookshelf />;
}
