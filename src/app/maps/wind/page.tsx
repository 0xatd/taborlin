import type { Metadata } from 'next';
import Link from 'next/link';
import '../maps.css';

export const metadata: Metadata = {
  title: { absolute: 'Wind | Taborlin' },
  description: 'Live global wind streamlines.',
  alternates: { canonical: '/maps/wind' },
};

export default function WindMapPage() {
  return (
    <div className="map-shell">
      <Link href="/maps" className="map-shell-back">
        ← /maps
      </Link>
      <iframe title="Wind map" src="/?wind=map" className="wind-embed" />
    </div>
  );
}
