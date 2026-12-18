import { paths } from './paths';
import { stories } from './stories';

export type SignDesign = {
  name: string;
  color: string;
  line: string;
  detail: string;
  world: string;
  scene: string;
};
const colors = [
  '#ffb850',
  '#f98536',
  '#ffc773',
  '#ff6151',
  '#ff9649',
  '#85e8db',
  '#ffbc52',
  '#ff865c',
  '#8bcdfc',
  '#ffc373',
];
const labels: Record<string, string> = {
  mars: 'Mars',
  jupiter: 'Jupiter',
  sickle: 'slingBlade',
  razor: 'razor',
  six: 'Sixth Order',
  letter: 'letter',
  nine: 'missing finger',
  paw: 'paw print',
  yin: 'ancient seal',
  hallows: 'Deathly Hallows',
  dice: 'dice',
  boxers: 'heart boxers',
  copter: 'ornithopter',
  flash: 'flash gun',
  dna: 'DNA',
  pipes: 'talent pipes',
  snitch: 'Golden Snitch',
  egg: 'egg',
  gear: 'cogwheel',
  footprint: 'footprints',
  worm: 'sandworm',
  wolf: 'wolf',
  glasses: 'sunglasses',
  knife: 'knife',
  string: 'broken string',
  tower: 'tower',
  kraken: 'kraken',
  down: 'down arrow',
};
const highlights = new Set(
  'lute snitch hallows dice crown grail sword laurel thumper worm six boxers tower stair anchor wolf wheel stag egg gate arrow feather ring flower key lamp potion moon harp torch owl dragon spear tent wing drum razor comet falcon raven'.split(
    ' ',
  ),
);
const ordered = [
  'A Song of Ice and Fire',
  'Red Rising',
  'Harry Potter',
  'A Song of Ice and Fire',
  'The Kingkiller Chronicle',
  'Dune',
  'A Song of Ice and Fire',
  'The Wheel of Time',
  'The library',
  'Ender’s Game',
  'Dungeon Crawler Carl',
  'King Arthur',
  'The Count of Monte Cristo',
  'Raven’s Shadow',
  'Tarzan',
  'The First Law',
];

export function makeSigns(originals: Omit<SignDesign, 'scene' | 'world'>[]) {
  const originalsWithTitles = originals.map((o, i) => ({
    ...o,
    world: ordered[i],
    scene: o.name.split(' · ').at(-1)!,
  }));
  const byWorld = new Map<string, SignDesign[]>();
  const seen = new Set<string>();
  let world = '';
  for (const row of stories.trim().split('\n')) {
    if (row.startsWith('#')) {
      world = row.slice(1);
      byWorld.set(world, []);
      continue;
    }
    const [scene, terms] = row.split('|');
    const pieces = terms.split(' ');
    const designs = byWorld.get(world)!;
    function add(one: string, two?: string) {
      const key = two ? [one, two].sort().join('|') : one;
      if (seen.has(key)) return;
      seen.add(key);
      const color = colors[(seen.size * 3 + scene.length) % colors.length];
      const picture = paths[one][two ? 1 : 0];
      const end = picture.indexOf('M', 1);
      const line = end === -1 ? picture : picture.slice(0, end);
      const detail = (end === -1 ? '' : picture.slice(end)) + (two ? paths[two][2] : '');
      const objects = (labels[one] || one) + (two ? ' & ' + (labels[two] || two) : '');
      designs.push({ name: world + ' · ' + scene + ' · ' + objects, world, scene, line, detail, color });
    }
    pieces.forEach((id, i) => {
      if (highlights.has(id)) add(id);
      for (let j = i + 1; j < pieces.length; j++) {
        if ((seen.size + i + j) % 2) add(id, pieces[j]);
        else add(pieces[j], id);
      }
    });
  }
  // Reproducible shuffle within each world, then deal one sign from each in turn.
  let seed = 4242;
  for (const list of byWorld.values()) {
    for (let i = list.length - 1; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = seed % (i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  const signs = [
    ...originalsWithTitles.slice(0, 8),
    ...originalsWithTitles.slice(9),
    originalsWithTitles[8],
  ];
  const sets = [...byWorld.values()];
  const longest = Math.max(...sets.map((list) => list.length));
  for (let i = 0; i < longest; i++) for (const set of sets) if (set[i]) signs.push(set[i]);
  return signs;
}
