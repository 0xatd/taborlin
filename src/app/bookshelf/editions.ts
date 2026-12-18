import type { Book } from './library';

export const houses = ['Gryffindor', 'Slytherin', 'Ravenclaw', 'Hufflepuff'] as const;
const potter = [
  'philosophers-stone',
  'chamber-of-secrets',
  'prisoner-of-azkaban',
  'goblet-of-fire',
  'order-of-the-phoenix',
  'half-blood-prince',
  'deathly-hallows',
];

// Display the front panel of the publisher's angled product photography.
export function houseCover(position: number, house: string) {
  const format = position % 2 === 0 ? 'hardback' : 'paperback';
  return (
    'https://media.harrypotterfanzone.com/' +
    potter[position - 1] +
    '-house-edition-' +
    house.toLowerCase() +
    '-' +
    format +
    '.jpg'
  );
}

const thrones = [
  'https://georgerrmartin.com/notablog/wp-content/uploads/2024/07/agameofthrones_2024_tr_repackage-678x1024.jpg',
  'https://georgerrmartin.com/notablog/wp-content/uploads/2024/07/aclashofkings_2024_tr_repackage-678x1024.jpg',
  'https://georgerrmartin.com/notablog/wp-content/uploads/2024/07/astormofswords_2024_tr_repackage-678x1024.jpg',
  'https://georgerrmartin.com/notablog/wp-content/uploads/2024/07/afeastforcrows_2024_tr_repackage-678x1024.jpg',
  'https://georgerrmartin.com/notablog/wp-content/uploads/2024/07/adancewithdragons_2024_tr_repackage-678x1024.jpg',
];
const rising = [
  'https://cdn11.bigcommerce.com/s-65f8qukrjx/products/5810/images/6839/red_rising_by_pierce_brown__09041.1687451097.386.513.jpg?c=1',
  'https://cdn11.bigcommerce.com/s-65f8qukrjx/products/5807/images/16918/Brown_Golden_Son_cover__59821.1687451105.386.513.jpg?c=1',
  'https://cdn11.bigcommerce.com/s-65f8qukrjx/products/5809/images/16920/Brown_Morning_Star_cover__81377.1687451107.386.513.jpg?c=1',
  'https://cdn11.bigcommerce.com/s-65f8qukrjx/products/5808/images/16919/Brown_Iron_Gold_cover__39908.1687451106.386.513.jpg?c=1',
  'https://cdn11.bigcommerce.com/s-65f8qukrjx/products/5806/images/16917/Brown_Dark_Age_cover__01418.1687451104.386.513.jpg?c=1',
  'https://cdn11.bigcommerce.com/s-65f8qukrjx/products/7850/images/19039/Light_Bringer_by_Pierce_Brown__89136.1741109779.386.513.jpg?c=1',
];

export function edition(book: Book) {
  const index = (book.position || 0) - 1;
  if (index < 0) return;
  if (book.series === 'Harry Potter' && potter[index]) {
    const house = houses[index % houses.length];
    return {
      url: houseCover(index + 1, house),
      house,
      name: house + ' · Hogwarts House Editions',
      source: 'https://www.harrypotterfanzone.com/house-editions/',
    };
  }
  if (book.series === 'A Song of Ice and Fire' && thrones[index]) {
    return {
      url: thrones[index],
      name: 'Bantam · 2024 illustrated jackets',
      source:
        'https://georgerrmartin.com/notablog/2024/07/10/a-bold-new-look-for-the-a-song-of-ice-and-fire-boxed-set/',
    };
  }
  if (book.series === 'Red Rising' && rising[index]) {
    const pages = ['red-rising', 'golden-son', 'morning-star', 'iron-gold', 'dark-age', 'brown-lb'];
    return {
      url: rising[index],
      name: 'Subterranean Press · Limited edition',
      source: 'https://subterraneanpress.com/' + pages[index] + '/',
    };
  }
}

// Open Library cover IDs.
const illustrated: Record<string, number> = {
  OL82563W: 15160586, // Sorcerer's Stone
  OL257943W: 15128814, // A Game of Thrones
  OL893414W: 15286125, // Dune
  OL1418251W: 14400072, // Tarzan of the Apes
  OL8479867W: 6698942, // The Name of the Wind
};

export function illustratedCover(book: Book) {
  return book.work ? illustrated[book.work] : undefined;
}

// Rows of the shared illustration sheet, left to right.
const landscapes = [
  'Harry Potter',
  'Red Rising',
  'A Song of Ice and Fire',
  'The Wheel of Time',
  'Dune',
  'Tarzan',
  'Dungeon Crawler Carl',
  'The Kingkiller Chronicle',
  'The Gentleman Bastard Sequence',
];
export function landscapeIndex(series?: string) {
  return landscapes.indexOf(series || '');
}
export function landscapePosition(index: number) {
  return (index % 3) * 50 + '% ' + Math.floor(index / 3) * 50 + '%';
}
