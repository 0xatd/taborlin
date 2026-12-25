import { redirect } from 'next/navigation';

export default async function UsGridBusinessCaseAliasPage({ params }: { params: Promise<{ utility: string }> }) {
  const { utility } = await params;
  redirect('/maps/us-grid/' + utility + '/business-case');
}
