import Link from 'next/link';

export function FramedMap() {
  return (
    <Link href="/maps" className="framed-map" aria-label="Open the map gallery" title="Maps">
      <span className="framed-map-print" aria-hidden="true">
        <svg viewBox="0 0 92 112">
          <defs>
            <linearGradient id="frame-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6a4a2c" />
              <stop offset="0.45" stopColor="#3d2918" />
              <stop offset="1" stopColor="#24170f" />
            </linearGradient>
            <linearGradient id="frame-brass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#c4a46a" />
              <stop offset="1" stopColor="#7d6236" />
            </linearGradient>
            <filter id="paper-grain">
              <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" />
              <feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.28  0 0 0 0.18 0" />
            </filter>
          </defs>
          <rect x="1.5" y="1.5" width="89" height="109" rx="2.2" fill="url(#frame-wood)" />
          <rect x="3.4" y="3.4" width="85.2" height="105.2" rx="1.4" fill="none" stroke="url(#frame-brass)" strokeWidth="1.3" />
          <rect x="8.2" y="8.2" width="75.6" height="95.6" fill="#f3e6c8" />
          <rect x="8.2" y="8.2" width="75.6" height="95.6" filter="url(#paper-grain)" />
          <rect x="11.4" y="11.4" width="69.2" height="89.2" fill="#efe0be" stroke="#d7c39a" strokeWidth="0.6" />
          <g fill="none" stroke="#6d7d72" strokeWidth="0.55" opacity="0.9">
            <path d="M18 78c8-3 11-11 19-12 7-1 10 5 17 4 8-1 11-8 19-8 6 0 10 3 14 2" />
            <path d="M17 70c9-2 12-9 20-10 8-1 11 6 18 5 8-1 12-8 20-7 6 1 9 4 13 3" />
            <path d="M18 62c8-4 13-8 20-8 8 0 11 6 18 5 8-1 11-7 19-7 6 0 10 3 13 2" />
            <path d="M19 54c7-5 13-7 20-6 7 1 10 6 17 5 8-1 12-6 19-5 5 1 9 3 12 2" />
            <path d="M21 46c6-6 12-8 19-6 6 1 9 5 16 4 7-1 11-5 18-4 5 1 8 3 11 2" />
            <path d="M24 38c5-6 11-8 17-6 6 2 8 5 14 4 7-1 10-5 16-4 4 1 7 2 10 2" />
            <path d="M28 31c4-5 9-6 14-4 5 1 7 4 12 3 6-1 8-4 13-3 3 0 6 1 8 1" />
          </g>
          <g fill="none" stroke="#8a6a3d" strokeWidth="0.45" opacity="0.85">
            <path d="M20 84c10 2 16-2 24-1 9 1 14 5 22 3 7-1 12-4 18-3" />
            <path d="M22 50c6 8 5 16 1 24" />
            <path d="M58 28c-2 10 2 18 8 24" />
            <path d="M36 24c8 2 14 1 20-2" />
          </g>
          <g fill="none" stroke="#5d6f78" strokeWidth="0.5">
            <path d="M30 66c4 1 7-1 10 0" />
            <path d="M48 58c5 1 8-2 12-1" />
            <path d="M40 42c4 0 7-2 11-1" />
          </g>
          <circle cx="62" cy="34" r="6.2" fill="none" stroke="#6b5330" strokeWidth="0.7" />
          <path d="M62 28.4v11.2M56.4 34h11.2" stroke="#6b5330" strokeWidth="0.6" />
          <path d="M62 29.2l1.1 3.4 3.5.2-2.7 2.2.9 3.4-2.8-1.9-2.8 1.9.9-3.4-2.7-2.2 3.5-.2z" fill="#8b3a28" opacity="0.85" />
        </svg>
      </span>
    </Link>
  );
}
