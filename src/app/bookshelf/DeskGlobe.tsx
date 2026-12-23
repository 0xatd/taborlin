import Link from 'next/link';

export function DeskGlobe() {
  return (
    <Link href="/maps" className="desk-globe" aria-label="Open the maps directory" title="Maps">
      {/* The shelf needs the transparent PNG at its native aspect, with no Next image crop. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/antique-globe.png"
        alt=""
        width={390}
        height={600}
        className="desk-globe-object"
      />
    </Link>
  );
}
