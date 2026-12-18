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
const wheel = [
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_392581.png.df9412716c3b25cee211b53b925e6f77.png',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_38070.png.c5d30fc67e8489a0d69503be5372ccca.png',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_187206.jpg.f082fa15e944b5ba152a06e23ff5533b.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_58319.jpg.9fbf09907bee76e79d3583b55887691b.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_186991.jpg.7e0e4e8c2545c3ba41118dd78c6a8cad.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_51064.jpg.c5044108fbf9432f72efd03d82ad776d.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_89404.jpeg.c30955e3ef03b24f647ec842b45a6db7.jpeg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_389374.jpg.49fd9642eaa19cd5843e4a34f0a8b17c.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_120906.jpg.a7f9c5177cab4e1819c410e1207739bf.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_150663.jpg.db5d01428b3e279183ff194f6e553e95.jpg',
  'https://dragonmount.com/uploads/1282861877/large.gallery_2_2_520437.jpg.73ae3264ca9367e8220d2639dcacca6f.jpg',
  'https://dragonmount.com/uploads/1290330182/large.gallery_2_2_575910.jpg.b076c0da2d692181c17d72be69b72bcc.jpg',
  'https://dragonmount.com/uploads/1290330182/large.gallery_2_2_452189.png.d9000e80a956e4b40e996c1a71026268.png',
  'https://dragonmount.com/uploads/gallery/category_2/large.gallery_2_2_2486039.jpg.be7ad30abd338750e0fc6bb72b593074.jpg',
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
  if (book.series === 'The Wheel of Time' && wheel[index]) {
    return {
      url: wheel[index],
      name: 'Tor · Illustrated editions',
      source: 'https://dragonmount.com/gallery/category/2-us-ebook-covers-original/',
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
