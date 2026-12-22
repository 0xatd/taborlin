'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { GridSandbox } from './GridSandbox';

const views = [
  { id: 'wind', label: 'Wind' },
  { id: 'degree', label: 'Sandbox' },
] as const;

type ViewId = (typeof views)[number]['id'];

function currentView(value: string | null): ViewId {
  return value === 'degree' ? 'degree' : 'wind';
}

export function MapsGallery() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const view = currentView(params.get('view'));

  function select(next: ViewId) {
    const query = new URLSearchParams(params.toString());
    if (next === 'wind') query.delete('view');
    else query.set('view', next);
    const suffix = query.toString();
    router.replace(suffix ? pathname + '?' + suffix : pathname, { scroll: false });
  }

  return (
    <div className="maps-page">
      <header className="maps-header">
        <Link href="/" className="maps-brand">
          Taborlin
        </Link>
        <h1>Maps</h1>
        <div className="maps-tabs" role="tablist" aria-label="Map gallery">
          {views.map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={view === item.id}
              className={view === item.id ? 'is-active' : undefined}
              onClick={() => select(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>
      <main className="maps-main">
        {view === 'wind' ? (
          <section className="maps-pane" aria-label="Wind map">
            <iframe title="Wind map" src="/?wind=map" className="wind-embed" />
            <p className="maps-caption">
              Same surface wind explorer as the homepage.{' '}
              <Link href="/?wind=map">Open it full page</Link>
            </p>
          </section>
        ) : (
          <section className="maps-pane" aria-label="Grid load forecast sandbox">
            <GridSandbox />
          </section>
        )}
      </main>
    </div>
  );
}
