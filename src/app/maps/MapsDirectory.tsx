'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { MatrixRain } from './MatrixRain';

const folders = [
  {
    href: '/maps/wind',
    name: 'wind/',
    detail: 'Live global wind streamlines',
  },
  {
    href: '/maps/us-grid',
    name: 'us-grid/',
    detail: 'US Electric Grid: utility demand, plant dispatch, and 230kV+ transmission flow',
  },
] as const;

export function MapsDirectory() {
  const params = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const view = params.get('view');
    if (view === 'degree') router.replace('/maps/us-grid');
    if (view === 'wind') router.replace('/maps/wind');
  }, [params, router]);

  return (
    <div className="maps-directory">
      <MatrixRain />
      <main className="maps-directory-panel">
        <Link href="/bookshelf" className="maps-back">
          ← /bookshelf
        </Link>
        <h1>Maps</h1>
        <p className="maps-directory-path">/maps</p>
        <ul>
          {folders.map((folder) => (
            <li key={folder.href}>
              <Link href={folder.href}>
                <span className="maps-folder">{folder.name}</span>
                <span className="maps-folder-detail">{folder.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
