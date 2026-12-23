import Link from 'next/link';

export function RolledBlueprints() {
  return (
    <Link href="/blueprint" className="rolled-blueprints" aria-label="Open the blueprint" title="Blueprint">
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
