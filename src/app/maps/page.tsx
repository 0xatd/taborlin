import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MapsGallery } from './MapsGallery';
import './maps.css';

const description = 'A small gallery of the wind map and U.S. heating and cooling degree day cities.';

export const metadata: Metadata = {
  title: { absolute: 'Maps | Taborlin' },
  description,
  alternates: { canonical: '/maps' },
  openGraph: { title: 'Maps | Taborlin', description, url: '/maps', type: 'website' },
};

export default function MapsPage() {
  return (
    <Suspense fallback={<div className="maps-page" />}>
      <MapsGallery />
    </Suspense>
  );
}
