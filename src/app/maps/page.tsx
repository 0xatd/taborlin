import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MapsDirectory } from './MapsDirectory';
import './maps.css';

const description = 'A directory of the wind map and the U.S. energy flow and dollar value map.';

export const metadata: Metadata = {
  title: { absolute: 'Maps | Taborlin' },
  description,
  alternates: { canonical: '/maps' },
  openGraph: { title: 'Maps | Taborlin', description, url: '/maps', type: 'website' },
};

export default function MapsPage() {
  return (
    <Suspense fallback={<div className="maps-directory" />}>
      <MapsDirectory />
    </Suspense>
  );
}
