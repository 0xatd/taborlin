import type { Metadata } from 'next';
import { UtilityBrief } from './UtilityBrief';
import '../../maps.css';
import '../utility-brief.css';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ utility: string }>;
}): Promise<Metadata> {
  const { utility } = await params;
  const label = decodeURIComponent(utility).replace(/-/g, ' ');
  return {
    title: { absolute: label + ' weather risk | Taborlin' },
    description: 'Utility weather risk brief with territory map, reliability, and AccuWeather stack.',
    alternates: { canonical: '/maps/us-grid/' + utility },
  };
}

export default async function UtilityBriefPage({ params }: { params: Promise<{ utility: string }> }) {
  const { utility } = await params;
  return (
    <div className="map-shell">
      <UtilityBrief key={utility} slug={utility} />
    </div>
  );
}
