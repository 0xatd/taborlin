import Link from 'next/link';

export function RolledBlueprints() {
  return (
    <Link href="/sitemap" className="rolled-blueprints" aria-label="Open the site map" title="Site map">
      {/* The shelf needs the transparent PNG at its native aspect, with no Next image crop. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/rolled-blueprints.png"
        alt=""
        width={297}
        height={600}
        className="rolled-blueprints-object"
      />
    </Link>
  );
}
