import { redirect } from 'next/navigation';

export default async function UsGridAliasPage({ params }: { params: Promise<{ utility: string }> }) {
  const { utility } = await params;
  redirect('/maps/us-grid/' + utility);
}
