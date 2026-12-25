import type { Metadata } from 'next';
import { BusinessCase } from './BusinessCase';
import '../../../maps.css';
import '../../business-case.css';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ utility: string }>;
}): Promise<Metadata> {
  const { utility } = await params;
  const label = decodeURIComponent(utility).replace(/-/g, ' ');
  return {
    title: { absolute: label + ' business case | Taborlin' },
    description: 'Utility weather-operations business case driven by customer count, SAIDI, FEMA declarations, and FEMA NRI perils.',
    alternates: { canonical: '/maps/us-grid/' + utility + '/business-case' },
  };
}

export default async function UtilityBusinessCasePage({ params }: { params: Promise<{ utility: string }> }) {
  const { utility } = await params;
  return (
    <div className="map-shell">
      <BusinessCase key={utility} slug={utility} />
    </div>
  );
}
