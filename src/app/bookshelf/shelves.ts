import { groups } from './series';
import { panels } from './classics';

function group(name: string) {
  const match = groups.find((g) => g.name === name);
  if (!match) throw new Error('Missing bookshelf selection ' + name);
  return match.books;
}

export const shelf = {
  westeros: group('A Song of Ice and Fire'),
  knight: group('A Knight of the Seven Kingdoms')[0],
  winds: group('The Kingkiller Chronicle'),
  hobbit: group('The Hobbit')[0],
  rings: group('The Lord of the Rings'),
  rising: group('Red Rising'),
  wheel: group('The Wheel of Time'),
  harry: group('Harry Potter'),
  journeys: [group('Dune')[0], group('Ender Quartet')[0]],
  classics: groups.flatMap((g) => g.books).filter((b) => panels.includes(b.work || '')),
  gatsby: group('The Great Gatsby')[0],
  carl: group('Dungeon Crawler Carl'),
  jungle: group('Tarzan'),
  law: group('The First Law'),
  raven: group('Raven’s Shadow'),
  wolves: group('Space Wolf'),
  knights: group('Grey Knights'),
};
