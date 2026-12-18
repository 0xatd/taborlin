import type { Metadata } from 'next';
import Bookshelf from './Bookshelf';
import './shelf.css';

const title = 'My bookshelf';
const description =
  'A few favorite worlds, from the Shire to Arrakis. Open a book to explore its series and reading order.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/bookshelf' },
  openGraph: { title, description, url: '/bookshelf', type: 'website', images: ['/bookshelf/hobbit.webp'] },
  twitter: { card: 'summary', title, description, images: ['/bookshelf/hobbit.webp'] },
};
export default function BookshelfPage() {
  return <Bookshelf />;
}
