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
