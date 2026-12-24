import type { Metadata } from 'next';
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
      <EnergyFlowMap />
    </div>
  );
}
