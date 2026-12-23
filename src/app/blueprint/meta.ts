export type WingId = 'core' | 'maps' | 'other';

export type Room = {
  href: string;
  route: string;
  name: string;
  caption: string;
  wing: WingId;
};

type RouteMeta = {
  name?: string;
  caption?: string;
  wing?: WingId;
};

export const wings: { id: WingId; label: string }[] = [
  { id: 'core', label: 'Core pages' },
  { id: 'maps', label: 'Maps & sub-maps' },
  { id: 'other', label: 'Prototypes' },
];

const routeMeta: Record<string, RouteMeta> = {
  '/': { name: 'Home', caption: 'Studio homepage', wing: 'core' },
  '/bookshelf': { name: 'Bookshelf', caption: 'Personal library', wing: 'core' },
  '/updates': { name: 'Updates', caption: 'Studio notes', wing: 'core' },
  '/maps': { name: 'Maps', caption: 'Map directory', wing: 'maps' },
  '/maps/wind': { name: 'Wind', caption: 'Live streamlines', wing: 'maps' },
  '/maps/us-grid': { name: 'US Grid', caption: 'Electric grid map', wing: 'maps' },
  '/soshi': { name: 'Soshi', caption: 'Social publishing', wing: 'other' },
  '/orpg': { name: 'ORPG', caption: 'Lowwater prototype', wing: 'other' },
  '/micromarkets': { name: 'Micromarkets', caption: 'Property program', wing: 'other' },
};

export function formatRouteName(route: string) {
  if (route === '/') return 'Home';
  const segment = route.split('/').filter(Boolean).at(-1) || 'Home';
  return segment
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function inferWing(route: string): WingId {
  if (route === '/' || route === '/bookshelf' || route === '/updates' || route.startsWith('/updates/')) {
    return 'core';
  }
  if (route === '/maps' || route.startsWith('/maps/')) return 'maps';
  return 'other';
}

export function resolveRoom(route: string): Room {
  const meta = routeMeta[route];
  const name = meta?.name || formatRouteName(route);
  return {
    href: route,
    route,
    name,
    caption: meta?.caption || name,
    wing: meta?.wing || inferWing(route),
  };
}

const preferredOrder = Object.keys(routeMeta);

function byPreferredOrder(a: Room, b: Room) {
  const ai = preferredOrder.indexOf(a.href);
  const bi = preferredOrder.indexOf(b.href);
  if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  return a.name.localeCompare(b.name);
}

export function nestRooms(rooms: Room[]) {
  const known = new Set(rooms.map((room) => room.href));
  const children = new Map<string, Room[]>();
  const roots: Room[] = [];

  for (const room of rooms) {
    const parent = room.href.split('/').slice(0, -1).join('/') || '/';
    if (parent !== '/' && known.has(parent)) {
      children.set(parent, [...(children.get(parent) || []), room]);
    } else {
      roots.push(room);
    }
  }

  roots.sort(byPreferredOrder);
  for (const [parent, nested] of children) {
    children.set(parent, nested.sort(byPreferredOrder));
  }

  return { roots, children };
}
