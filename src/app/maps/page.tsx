import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MapsGallery } from './MapsGallery';
import './maps.css';

const description = 'A gallery of the wind map and a U.S. electric grid sandbox from generation to local utilities.';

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
