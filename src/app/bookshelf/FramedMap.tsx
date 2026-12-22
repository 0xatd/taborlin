import Image from 'next/image';
import Link from 'next/link';

export function FramedMap() {
  return (
    <Link href="/maps" className="framed-map" aria-label="Open the map gallery" title="Maps">
      <span className="framed-map-frame">
        <Image src="/maps/us-thumb.svg" alt="" width={84} height={64} unoptimized />
      </span>
    </Link>
  );
}
