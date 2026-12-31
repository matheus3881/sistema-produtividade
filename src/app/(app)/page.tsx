import { redirect } from 'next/navigation';
import { getOptionalOwnerState, requireSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppIndexPage() {
  await requireSession();
  const { user, dbConnected } = await getOptionalOwnerState();

  if (dbConnected && !user?.setupCompletedAt) {
    redirect('/setup');
  }

  redirect('/hoje');
}
