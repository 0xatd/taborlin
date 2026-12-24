import type { Metadata } from 'next';
import Link from 'next/link';
import { EnergyFlowMap } from '../EnergyFlowMap';
import '../maps.css';

export const metadata: Metadata = {
  title: { absolute: 'US Energy Flow & Dollar Value | Taborlin' },
  description: 'US Energy Flow and Dollar Value Map: inter-region MW flows, wholesale prices, and live grid economics.',
  alternates: { canonical: '/maps/us-grid' },
};

export default function UsGridPage() {
  return (
    <div className="map-shell">
      <Link href="/maps" className="map-shell-back">
        ← /maps
      </Link>
      <EnergyFlowMap />
    </div>
  );
}
