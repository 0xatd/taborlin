export type Room = {
  href: string;
  name: string;
  route: string;
  caption: string;
};

export const rooms = {
  home: { href: '/', name: 'Home', route: '/', caption: 'Studio homepage' },
  bookshelf: { href: '/bookshelf', name: 'Bookshelf', route: '/bookshelf', caption: 'Personal library' },
  maps: { href: '/maps', name: 'Maps', route: '/maps', caption: 'Map directory' },
  wind: { href: '/maps/wind', name: 'Wind', route: '/maps/wind', caption: 'Live streamlines' },
  grid: { href: '/maps/us-grid', name: 'US Grid', route: '/maps/us-grid', caption: 'Electric grid map' },
  soshi: { href: '/soshi', name: 'Soshi', route: '/soshi', caption: 'Social publishing' },
  orpg: { href: '/orpg', name: 'ORPG', route: '/orpg', caption: 'Lowwater prototype' },
  micromarkets: {
    href: '/micromarkets',
    name: 'Micromarkets',
    route: '/micromarkets',
    caption: 'Property program',
  },
  updates: { href: '/updates', name: 'Updates', route: '/updates', caption: 'Studio notes' },
  atlas: {
    href: '/updates/building-atlas',
    name: 'Building Atlas',
    route: '/updates/building-atlas',
    caption: 'Internal dashboard',
  },
  tokens: {
    href: '/updates/cheaptokens-launch',
    name: 'CheapTokens',
    route: '/updates/cheaptokens-launch',
    caption: 'Credit marketplace',
  },
  taborlin: {
    href: '/updates/why-taborlin',
    name: 'Why Taborlin',
    route: '/updates/why-taborlin',
    caption: 'Studio name story',
  },
  spatix: {
    href: '/updates/spatix-launch',
    name: 'Spatix',
    route: '/updates/spatix-launch',
    caption: 'Map creation tool',
  },
} as const satisfies Record<string, Room>;
