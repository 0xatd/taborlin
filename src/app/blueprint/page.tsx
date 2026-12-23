import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { AnnexGate } from './AnnexGate';
import { AnnexLockButton } from './AnnexLockButton';
import { ANNEX_COOKIE, isAnnexCookieValid, loadAnnexRooms } from './annex.server';
import { discoverPublicRoutes } from './discover';
import { nestRooms, resolveRoom, wings, type Room } from './meta';
import './blueprint.css';

const title = 'Blueprint';
const description = 'An architectural directory of the public pages on taborlin.co.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/blueprint' },
  openGraph: { title: 'Blueprint | Taborlin', description, url: '/blueprint', type: 'website' },
};

function Module({ room, wide }: { room: Room; wide?: boolean }) {
  return (
    <Link href={room.href} className={wide ? 'bp-module bp-module-wide' : 'bp-module'}>
      <span className="bp-module-name">{room.name}</span>
      <span className="bp-module-route">{room.route === '/' ? 'taborlin.co' : room.route}</span>
      <span className="bp-module-caption">{room.caption}</span>
    </Link>
  );
}

function RoomTree({
  room,
  childrenByParent,
}: {
  room: Room;
  childrenByParent: Map<string, Room[]>;
}) {
  const children = childrenByParent.get(room.href) || [];
  return (
    <div className="bp-branch">
      <Module room={room} />
      {children.length > 0 && (
        <>
          <span className="bp-drop" aria-hidden="true" />
          <div className={children.length > 1 ? 'bp-split' : 'bp-stack'}>
            {children.map((child) => (
              <RoomTree key={child.href} room={child} childrenByParent={childrenByParent} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default async function BlueprintPage() {
  const unlocked = isAnnexCookieValid((await cookies()).get(ANNEX_COOKIE)?.value);
  const annexRooms = unlocked ? await loadAnnexRooms() : [];
  const rooms = discoverPublicRoutes().map(resolveRoom);
  const home =
    rooms.find((room) => room.href === '/') ||
    resolveRoom('/');
  const grouped = wings.map((wing) => ({
    ...wing,
    ...nestRooms(rooms.filter((room) => room.wing === wing.id && room.href !== '/')),
  }));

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
        <main className="bp-plan" aria-label="Blueprint directory">
          <section className="bp-entry">
            <Module room={home} wide />
            <span className="bp-drop" aria-hidden="true" />
          </section>
          <div className="bp-corridor" aria-hidden="true" />
          <div className="bp-wings">
            {grouped.map((wing) => (
              <section className="bp-wing" key={wing.id}>
                <span className="bp-stem" aria-hidden="true" />
                <div className="bp-suite">
                  <p className="bp-suite-label">{wing.label}</p>
                  {wing.roots.map((room) => (
                    <RoomTree key={room.href} room={room} childrenByParent={wing.children} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="bp-annex-row">
            <span className="bp-drop" aria-hidden="true" />
            {unlocked ? (
              <section className="bp-wing bp-annex">
                <span className="bp-stem" aria-hidden="true" />
                <div className="bp-suite">
                  <div className="bp-annex-head">
                    <p className="bp-suite-label">Annex</p>
                    <AnnexLockButton />
                  </div>
                  {annexRooms.map((room) => (
                    <a key={room.href} href={room.href} className="bp-module" rel="noreferrer">
                      <span className="bp-module-name">{room.name}</span>
                      <span className="bp-module-route">{room.route}</span>
                    </a>
                  ))}
                </div>
              </section>
            ) : (
              <AnnexGate />
            )}
          </div>
        </main>
        <aside className="bp-titleblock" aria-label="Drawing title block">
          <p className="bp-titleblock-firm">TABORLIN.CO</p>
          <p className="bp-titleblock-name">BLUEPRINT & DIRECTORY</p>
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
              <dd>1</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
