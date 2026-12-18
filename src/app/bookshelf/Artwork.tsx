const paths = {
  find: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15.3 15.3 21 21',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M6 18 18 6M6 6h12v12',
  back: 'm10 5-7 7 7 7M3 12h18',
  next: 'm14 5 7 7-7 7M21 12H3',
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.75"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

// The folded arms show through the glass. The highlights follow the light from the left.
export function Spectacles() {
  return (
    <svg viewBox="0 0 190 67" className="spectacles" aria-hidden="true" fill="none" strokeLinecap="round">
      <defs>
        <linearGradient id="brass" x2="0" y2="1">
          <stop stopColor="#513017" />
          <stop offset=".08" stopColor="#ecb976" />
          <stop offset=".24" stopColor="#613810" />
          <stop offset=".5" stopColor="#28160d" />
          <stop offset=".91" stopColor="#aa743a" />
          <stop offset="1" stopColor="#331c0d" />
        </linearGradient>
        <linearGradient id="glass" x2=".8" y2="1">
          <stop stopColor="#f6c995" stopOpacity=".65" />
          <stop offset=".32" stopColor="#fdf8d7" stopOpacity=".17" />
          <stop offset=".5" stopColor="#4d3631" stopOpacity=".28" />
          <stop offset="1" stopColor="#38271d" stopOpacity=".55" />
        </linearGradient>
      </defs>
      <ellipse cx="97" cy="62" rx="76" ry="4" fill="#2a1a1066" style={{ filter: 'blur(1.5px)' }} />
      <path d="M16 24 142 49Q151 50 157 43 M174 23 48 48Q40 49 34 42" stroke="#44281a" strokeWidth="4" />
      <path d="M16 23 142 48 M174 22 48 47" stroke="#bf864a" strokeWidth="1" />
      <path d="M84 28Q95 18 106 28M8 21H17M173 21H182" stroke="#352212" strokeWidth="5" />
      <path d="M84 26Q95 16 106 26M9 19H19M171 19H181" stroke="#d5a560" strokeWidth="1.6" />
      {[50, 140].map((x) => (
        <g key={x} transform={'translate(' + x + ' 34)'}>
          <ellipse rx="34" ry="29" fill="url(#glass)" stroke="#25160c" strokeWidth="4" />
          <ellipse rx="34" ry="29" stroke="url(#brass)" strokeWidth="2" />
          <path d="M-30 -4Q-27 -19 -10 -23L-19 -6Z" fill="#ffe0a8" opacity=".24" />
          <path
            d="M-26 -12Q-22 -20 -13 -22 M-16 20Q-12 23 -8 23"
            stroke="#ffefc7"
            opacity=".7"
            strokeWidth="1.3"
          />
        </g>
      ))}
    </svg>
  );
}
