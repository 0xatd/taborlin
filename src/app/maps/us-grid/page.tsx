import type { Metadata } from 'next';
import Link from 'next/link';
import { GridSandbox } from '../GridSandbox';
import '../maps.css';

export const metadata: Metadata = {
  title: { absolute: 'US Electric Grid | Taborlin' },
  description: 'US Electric Grid: 52 plants, 230kV+ transmission, and live wholesale flow.',
  alternates: { canonical: '/maps/us-grid' },
};

export default function UsGridPage() {
  return (
    <div className="map-shell">
      <Link href="/maps" className="map-shell-back">
        ← /maps
      </Link>
      <GridSandbox />
    </div>
  );
}
