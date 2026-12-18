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
  journeys: [group('Dune')[0], group('Ender Quartet')[0], group('The Hobbit')[0]],
  rising: group('Red Rising'),
  winds: group('The Kingkiller Chronicle'),
  wheel: group('The Wheel of Time'),
  harry: group('Harry Potter'),
  classics: groups.flatMap((g) => g.books).filter((b) => panels.includes(b.work || '')),
  carl: group('Dungeon Crawler Carl'),
  jungle: group('Tarzan'),
  law: group('The First Law'),
  raven: group('Raven’s Shadow'),
};
