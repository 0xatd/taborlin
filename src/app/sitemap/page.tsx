import type { Metadata } from 'next';
import Link from 'next/link';
import { rooms, type Room } from './rooms';
import './blueprint.css';

const title = 'Site map';
const description = 'An architectural directory of the public pages on taborlin.co.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/sitemap' },
  openGraph: { title: 'Site map | Taborlin', description, url: '/sitemap', type: 'website' },
};

function Module({ room, wide }: { room: Room; wide?: boolean }) {
  return (
    <Link href={room.href} className={wide ? 'bp-module bp-module-wide' : 'bp-module'}>
      <span className="bp-module-name">{room.name}</span>
      <span className="bp-module-route">{room.route}</span>
      <span className="bp-module-caption">{room.caption}</span>
    </Link>
  );
}

export default function SitemapPage() {
  return (
    <div className="bp">
      <div className="bp-sheet">
        <span className="bp-crop bp-crop-tl" aria-hidden="true" />
        <span className="bp-crop bp-crop-tr" aria-hidden="true" />
        <span className="bp-crop bp-crop-bl" aria-hidden="true" />
        <span className="bp-crop bp-crop-br" aria-hidden="true" />
        <header className="bp-margin">
          <Link href="/bookshelf" className="bp-back">
            ← /bookshelf
          </Link>
          <p className="bp-sheet-id">A-01</p>
        </header>
        <main className="bp-plan" aria-label="Site map directory">
          <section className="bp-entry">
            <Module room={rooms.home} wide />
            <span className="bp-drop" aria-hidden="true" />
          </section>
          <div className="bp-corridor" aria-hidden="true" />
          <div className="bp-wings">
            <section className="bp-wing">
              <span className="bp-stem" aria-hidden="true" />
              <div className="bp-suite">
                <p className="bp-suite-label">Wing A</p>
                <Module room={rooms.bookshelf} />
              </div>
            </section>
            <section className="bp-wing">
              <span className="bp-stem" aria-hidden="true" />
              <div className="bp-suite">
                <p className="bp-suite-label">Wing B</p>
                <Module room={rooms.maps} />
                <span className="bp-drop" aria-hidden="true" />
                <div className="bp-split">
                  <Module room={rooms.wind} />
                  <Module room={rooms.grid} />
                </div>
              </div>
            </section>
            <section className="bp-wing">
              <span className="bp-stem" aria-hidden="true" />
              <div className="bp-suite">
                <p className="bp-suite-label">Wing C</p>
                <Module room={rooms.soshi} />
                <Module room={rooms.orpg} />
                <Module room={rooms.micromarkets} />
              </div>
            </section>
            <section className="bp-wing">
              <span className="bp-stem" aria-hidden="true" />
              <div className="bp-suite">
                <p className="bp-suite-label">Wing D</p>
                <Module room={rooms.updates} />
                <span className="bp-drop" aria-hidden="true" />
                <div className="bp-stack">
                  <Module room={rooms.atlas} />
                  <Module room={rooms.tokens} />
                  <Module room={rooms.taborlin} />
                  <Module room={rooms.spatix} />
                </div>
              </div>
            </section>
          </div>
        </main>
        <aside className="bp-titleblock" aria-label="Drawing title block">
          <p className="bp-titleblock-firm">TABORLIN.CO</p>
          <p className="bp-titleblock-name">SITE MAP & DIRECTORY</p>
          <dl>
            <div>
              <dt>SHEET</dt>
              <dd>A-01</dd>
            </div>
            <div>
              <dt>SCALE</dt>
              <dd>NTS</dd>
            </div>
            <div>
              <dt>REV</dt>
              <dd>0</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
