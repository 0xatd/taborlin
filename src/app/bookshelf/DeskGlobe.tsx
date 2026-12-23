import Link from 'next/link';

export function DeskGlobe() {
  return (
    <Link href="/maps" className="desk-globe" aria-label="Open the maps directory" title="Maps">
      <span className="desk-globe-object" aria-hidden="true">
        <svg viewBox="0 0 120 150">
          <defs>
            <radialGradient id="globe-ocean" cx="34%" cy="28%" r="74%">
              <stop offset="0" stopColor="#e4d3ae" />
              <stop offset="0.38" stopColor="#9aafbc" />
              <stop offset="0.72" stopColor="#567084" />
              <stop offset="1" stopColor="#243542" />
            </radialGradient>
            <radialGradient id="globe-limb" cx="48%" cy="44%" r="56%">
              <stop offset="0.58" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#071018" stopOpacity="0.62" />
            </radialGradient>
            <radialGradient id="globe-shine" cx="32%" cy="26%" r="26%">
              <stop offset="0" stopColor="#fffaf0" stopOpacity="0.78" />
              <stop offset="0.4" stopColor="#f7f1e4" stopOpacity="0.18" />
              <stop offset="1" stopColor="#f7f1e4" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="globe-brass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f0d7a0" />
              <stop offset="0.42" stopColor="#c09652" />
              <stop offset="1" stopColor="#6a4e26" />
            </linearGradient>
            <linearGradient id="globe-wood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6a452c" />
              <stop offset="0.5" stopColor="#3a2416" />
              <stop offset="1" stopColor="#1a100c" />
            </linearGradient>
            <clipPath id="globe-clip">
              <circle cx="60" cy="56" r="41" />
            </clipPath>
          </defs>

          <ellipse cx="61" cy="139" rx="30" ry="5.4" fill="#100b08" opacity="0.42" />

          <path d="M34 122c1.5 9 10 14 26 14s24.5-5 26-14c-7 3.4-16 5-26 5s-19-1.6-26-5z" fill="url(#globe-wood)" />
          <ellipse cx="60" cy="122" rx="26" ry="6.2" fill="#4a2e1c" />
          <ellipse cx="60" cy="120.2" rx="18" ry="3.8" fill="url(#globe-brass)" />
          <rect x="57.6" y="104" width="4.8" height="16.5" rx="1.2" fill="url(#globe-brass)" />

          <path
            d="M22 64c1-30 18-52 38-54 22-2 40 18 42 46"
            fill="none"
            stroke="#5c431f"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M22 64c1-30 18-52 38-54 22-2 40 18 42 46"
            fill="none"
            stroke="url(#globe-brass)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path d="M25 60c3-24 17-43 34-46" fill="none" stroke="#f6e6bc" strokeWidth="0.7" opacity="0.6" />

          <g transform="rotate(-16 60 56)">
            <circle cx="60" cy="56" r="41" fill="url(#globe-ocean)" />
            <g clipPath="url(#globe-clip)">
              <path
                d="M33 34c5-7 12-9 18-6 3 2 4 6 2 9-3 4-9 5-14 3-4-2-7-4-6-6z"
                fill="#7d8a68"
              />
              <path
                d="M40 46c3-2 7-1 9 2 3 4 2 9-1 13-2 3-3 8-2 12 1 4-1 7-4 7-4 0-7-4-7-9 0-6 1-12 2-17 1-4 1-7 3-8z"
                fill="#74845f"
              />
              <path
                d="M52 62c4-1 7 2 7 6 0 5-3 9-7 10-3 1-6-2-6-6 0-5 2-9 6-10z"
                fill="#6d7c59"
              />
              <path
                d="M66 32c8-3 18 0 22 7 2 4 1 8-3 10-5 3-12 2-17-1-4-3-6-8-5-12 1-2 2-3 3-4z"
                fill="#84906c"
              />
              <path
                d="M70 48c6-1 12 2 14 7 2 6-1 12-7 14-5 2-11-1-13-6-2-5 1-12 6-15z"
                fill="#788864"
              />
              <path
                d="M78 66c5 1 8 5 7 9-1 4-5 6-9 5-4-1-6-5-5-8 1-3 4-6 7-6z"
                fill="#6f7e5c"
              />
              <path d="M86 40c4 1 6 4 5 7-1 3-4 4-7 3-3-1-4-4-3-6 1-2 3-4 5-4z" fill="#7b8866" />
              <path d="M48 84c5 1 8 4 7 7-1 3-5 4-8 3-3-1-4-4-3-6 1-2 2-4 4-4z" fill="#73825e" />
            </g>
            <g clipPath="url(#globe-clip)" fill="none" stroke="#f4f7f8" strokeWidth="0.4" opacity="0.42">
              <ellipse cx="60" cy="56" rx="41" ry="13" />
              <ellipse cx="60" cy="56" rx="41" ry="25" />
              <ellipse cx="60" cy="56" rx="41" ry="35" />
              <ellipse cx="60" cy="56" rx="13" ry="41" />
              <ellipse cx="60" cy="56" rx="25" ry="41" />
              <ellipse cx="60" cy="56" rx="35" ry="41" />
              <path d="M19 56h82" />
              <path d="M60 15v82" />
            </g>
            <circle cx="60" cy="56" r="41" fill="url(#globe-limb)" />
            <ellipse cx="46" cy="40" rx="13" ry="9" fill="url(#globe-shine)" />
            <circle cx="60" cy="56" r="41" fill="none" stroke="#17242c" strokeWidth="0.9" opacity="0.4" />
          </g>

          <circle cx="27.2" cy="48.5" r="2.3" fill="url(#globe-brass)" />
          <circle cx="93.2" cy="76.5" r="2.3" fill="url(#globe-brass)" />
        </svg>
      </span>
    </Link>
  );
}
