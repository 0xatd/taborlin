'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function AnnexLockButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function lock() {
    setPending(true);
    await fetch('/api/blueprint/lock', { method: 'POST' });
    setPending(false);
    router.refresh();
  }

  return (
    <button type="button" className="bp-annex-lock" onClick={lock} disabled={pending}>
      Lock
    </button>
  );
}
