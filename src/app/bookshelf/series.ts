import type { Book } from './library';

type Selection = {
  book: Book;
  series?: string;
  volumes?: string[];
  reminders?: string[];
  // Open Library cover IDs or ISBNs for volumes after the first.
  jackets?: (number | string)[];
  guide?: string;
  description?: string;
  aliases?: string;
  display?: number;
};

// A reading guide can include more volumes than the display.
const selections: Selection[] = [
  {
    book: {
      title: 'Tarzan of the Apes',
      author: 'Edgar Rice Burroughs',
      isbn: '9780345319777',
      cover: 6608849,
      work: 'OL1418251W',
    },
    series: 'Tarzan',
    display: 10,
    reminders: [
      'An orphan raised by apes discovers his parents’ cabin and teaches himself to read.',
      'Tarzan befriends the Waziri and discovers the forgotten city of Opar.',
      'A kidnapping sends Tarzan across the jungle with a panther and a band of apes.',
      'Jack Clayton follows the great ape Akut into the world his father once knew.',
      'A return to Opar for gold turns dangerous when an earthquake strikes.',
      'Twelve stories of Tarzan’s youth, from his first love to his experiments with practical jokes.',
      'War reaches East Africa, sending Tarzan on a hunt across enemy lines.',
      'Tarzan follows a trail into Pal-ul-don, a hidden land where dinosaurs still roam.',
      'Tarzan raises Jad-bal-ja, an orphaned lion cub, while an impostor plots to raid Opar.',
      'A plane crash brings Tarzan into the miniature world of the warring Minunians.',
    ],
    jackets: [
      14424658, 2421421, 9243231, 8235276, 14424589, 2404593, 875818, 8519294, 10290114, 15074955, 13614816,
      8341280, 284443, 11830825, 6457163, 6920176, 8084433, 13751051, 6615321, 13697915, 14424621, 6457159,
      10290130,
    ],
    guide: 'https://www.edgarriceburroughs.com/erbucanon/',
    volumes: [
      'Tarzan of the Apes',
      'The Return of Tarzan',
      'The Beasts of Tarzan',
      'The Son of Tarzan',
      'Tarzan and the Jewels of Opar',
      'Jungle Tales of Tarzan',
      'Tarzan the Untamed',
      'Tarzan the Terrible',
      'Tarzan and the Golden Lion',
      'Tarzan and the Ant Men',
      'Tarzan, Lord of the Jungle',
      'Tarzan and the Lost Empire',
      'Tarzan at the Earth’s Core',
      'Tarzan the Invincible',
      'Tarzan Triumphant',
      'Tarzan and the City of Gold',
      'Tarzan and the Lion Man',
      'Tarzan and the Leopard Men',
      'Tarzan’s Quest',
      'Tarzan and the Forbidden City',
      'Tarzan the Magnificent',
      'Tarzan and the Foreign Legion',
      'Tarzan and the Madman',
      'Tarzan and the Castaways',
    ],
  },
  {
    book: {
      title: 'Harry Potter and the Sorcerer’s Stone',
      author: 'J. K. Rowling',
      isbn: '9780439708180',
      work: 'OL82563W',
    },
    series: 'Harry Potter',
    aliases: 'Hogwarts Wizarding World Philosopher’s Stone',
    reminders: [
      'A letter, a train from Platform Nine and Three-Quarters and Harry’s first year at Hogwarts.',
      'A warning from a house-elf precedes a string of mysterious attacks at Hogwarts.',
      'An escaped prisoner and the Dementors guarding the school bring Harry closer to his parents’ past.',
      'The Triwizard Tournament brings two visiting schools and an unexpected fourth champion.',
      'Harry and his friends form a secret defense class under the nose of Dolores Umbridge.',
      'A secondhand potions book and a series of memories reveal secrets about two very different wizards.',
      'Harry, Ron and Hermione leave the safety of Hogwarts to hunt for Horcruxes.',
    ],
    jackets: [
      '9780439064873',
      '9780439136365',
      '9780439139601',
      '9780439358071',
      '9780439785969',
      '9780545010221',
    ],
    guide: 'https://kids.scholastic.com/kid/books/harry-potter/',
    volumes: [
      'Sorcerer’s Stone',
      'Chamber of Secrets',
      'Prisoner of Azkaban',
      'Goblet of Fire',
      'Order of the Phoenix',
      'Half-Blood Prince',
      'Deathly Hallows',
    ].map((name) => 'Harry Potter and the ' + name),
  },
  {
    book: {
      title: 'A Game of Thrones',
      author: 'George R. R. Martin',
      year: 1996,
      cover: 9269962,
      work: 'OL257943W',
    },
    series: 'A Song of Ice and Fire',
    aliases: 'Westeros Game of Thrones ASOIAF',
    reminders: [
      'Ned Stark rides south to serve his old friend while something stirs beyond the Wall.',
      'Rival kings divide the realm, and Tyrion prepares King’s Landing for an attack by sea.',
      'Shifting loyalties, wedding plans and a wildling army change the stakes on both sides of the Wall.',
      'The war’s aftermath through the eyes of those left holding the realm together.',
      'Jon, Tyrion and Daenerys face the costs of power in a story that overlaps the previous volume.',
    ],
    jackets: [8231751, 15124196, 6501256, 11298743],
    guide: 'https://www.penguinrandomhouse.com/series/SOO/a-song-of-ice-and-fire/',
    volumes: [
      'A Game of Thrones',
      'A Clash of Kings',
      'A Storm of Swords',
      'A Feast for Crows',
      'A Dance with Dragons',
    ],
  },
  {
    series: 'Ender Quartet',
    display: 1,
    aliases: 'Battle School',
    jackets: [9315123, 10564838, 9315107],
    reminders: ['At Battle School, a boy learns to see a zero-gravity battlefield from a different angle.'],
    volumes: ['Ender’s Game', 'Speaker for the Dead', 'Xenocide', 'Children of the Mind'],
    book: {
      title: 'Ender’s Game',
      author: 'Orson Scott Card',
      year: 1985,
      cover: 12996033,
      work: 'OL49488W',
    },
  },
  {
    series: 'Dune',
    display: 1,
    aliases: 'Arrakis',
    jackets: [15209755, 6976407, 6711531, 284530, 284478],
    reminders: [
      'House Atreides takes control of Arrakis, a desert planet where water is precious and spice makes interstellar travel possible.',
    ],
    guide: 'https://www.penguinrandomhouse.com/series/AU8/dune/',
    volumes: [
      'Dune',
      'Dune Messiah',
      'Children of Dune',
      'God Emperor of Dune',
      'Heretics of Dune',
      'Chapterhouse: Dune',
    ],
    book: { title: 'Dune', author: 'Frank Herbert', year: 1965, cover: 15110282, work: 'OL893414W' },
  },
  {
    book: {
      work: 'OL27482W',
      cover: 14627509,
      year: 1937,
      title: 'The Hobbit',
      author: 'J.R.R. Tolkien',
      blurb:
        'A wizard and thirteen dwarves turn up at Bilbo Baggins’ front door. By the next morning, the reluctant burglar is on his way to the Lonely Mountain.',
    },
    aliases: 'Middle-earth Tolkien Bilbo Shire',
  },
  {
    book: {
      work: 'OL17553509W',
      cover: 15126136,
      title: 'A Knight of the Seven Kingdoms',
      author: 'George R. R. Martin',
      blurb:
        'A hedge knight and a young squire take to the road in Westeros nearly a century before A Game of Thrones.',
    },
    aliases: 'Westeros Dunk and Egg Duncan and Egg Hedge Knight Sworn Sword Mystery Knight',
  },
  {
    book: {
      title: 'The Count of Monte Cristo',
      author: 'Alexandre Dumas',
      isbn: '9780140449266',
      cover: 14564134,
      work: 'OL36287W',
      blurb:
        'Edmond Dantès is about to marry Mercédès when a betrayal lands him in the Château d’If. A fellow prisoner gives him an education and the secret of a remarkable fortune.',
    },
    aliases: 'Edmond Dantès',
  },
  {
    book: {
      title: 'King Arthur and His Knights of the Round Table',
      author: 'Roger Lancelyn Green',
      isbn: '9780141321011',
      cover: 2324913,
      work: 'OL3461893W',
      blurb:
        'From the sword in the stone to the last battle, Arthur’s knights ride out from Camelot to test their courage, their loyalties and the promises they made at the Round Table.',
    },
    aliases: 'Arthurian legends Camelot',
  },
  {
    book: {
      title: 'Mythology: Timeless Tales of Gods and Heroes',
      author: 'Edith Hamilton',
      isbn: '9780316438520',
      cover: 10105616,
      work: 'OL20806530W',
      blurb:
        'The Olympians, the labors of Hercules, the Trojan War and the long journey home. Hamilton gathers Greek myths alongside stories from Rome and the Norse tradition.',
    },
    aliases: 'Greek mythology Greek myths Olympus',
  },
  {
    book: { title: 'Red Rising', author: 'Pierce Brown', cover: 8407136 },
    series: 'Red Rising',
    aliases: 'Darrow Mars',
    description:
      'On Mars, the people who mine beneath the surface are told they’re making the planet habitable. Darrow discovers who lives above them.',
    volumes: ['Red Rising', 'Golden Son', 'Morning Star', 'Iron Gold', 'Dark Age', 'Light Bringer'],
    jackets: [8454351, 8566174, 14511722, 0, 15157697],
  },
  {
    book: {
      title: 'The Name of the Wind',
      author: 'Patrick Rothfuss',
      work: 'OL8479867W',
      cover: 14850766,
    },
    series: 'The Kingkiller Chronicle',
    aliases: 'Temerant Kvothe Taborlin',
    description:
      'A traveling chronicler finds a quiet innkeeper who knows the truth about the legendary Kvothe.',
    volumes: [
      'The Name of the Wind',
      'The Wise Man’s Fear',
      'The Slow Regard of Silent Things',
      'The Narrow Road Between Desires',
    ],
    jackets: [15130127, 8542103, 15247743],
    reminders: [
      'At the Waystone Inn, Kote begins telling the story of how he became Kvothe. The studio takes its name from Taborlin the Great, the legendary wizard in Kvothe’s stories.',
      'On the second day of his story, Kvothe leaves the University to seek a patron far from home.',
      'A companion novella following Auri through a week in the Underthing.',
      'A companion novella following Bast as he trades favors in the village of Newarre.',
    ],
  },
  {
    book: { title: 'The Eye of the World', author: 'Robert Jordan', cover: 15087256, work: 'OL7924103W' },
    series: 'The Wheel of Time',
    aliases: 'Two Rivers Rand WoT',
    description:
      'A stranger arrives in the Two Rivers just before a spring festival. Soon five villagers are on a journey that will bring them face to face with the past.',
    volumes: [
      'The Eye of the World',
      'The Great Hunt',
      'The Dragon Reborn',
      'The Shadow Rising',
      'The Fires of Heaven',
      'Lord of Chaos',
      'A Crown of Swords',
      'The Path of Daggers',
      'Winter’s Heart',
      'Crossroads of Twilight',
      'Knife of Dreams',
      'The Gathering Storm',
      'Towers of Midnight',
      'A Memory of Light',
    ],
    jackets: [
      603289, 603239, 603240, 603821, 603241, 14597377, 603820, 604301, 604208, 604346,
      15240017, 15240595, 14658327,
    ],
  },
  {
    book: { title: 'Dungeon Crawler Carl', author: 'Matt Dinniman', cover: 15143022 },
    series: 'Dungeon Crawler Carl',
    aliases: 'DCC Donut',
    description:
      'Carl steps outside in his boxers to retrieve a cat. The world ends, and the two of them enter a dungeon broadcast across the galaxy.',
    volumes: [
      'Dungeon Crawler Carl',
      'Carl’s Doomsday Scenario',
      'The Dungeon Anarchist’s Cookbook',
      'The Gate of the Feral Gods',
      'The Butcher’s Masquerade',
      'The Eye of the Bedlam Bride',
      'This Inevitable Ruin',
      'A Parade of Horribles',
    ],
    jackets: [15258909, 15277856, 15258911, 15258912, 15258913, 15142977, 15176333],
  },
  {
    book: { title: 'The Blade Itself', author: 'Joe Abercrombie', cover: 14543422 },
    series: 'The First Law',
    aliases: 'Logen Ninefingers Glokta',
    display: 3,
    description:
      'A northern warrior, an inquisitor and a vain young swordsman get caught in a struggle for power in the Union.',
    volumes: [
      'The Blade Itself',
      'Before They Are Hanged',
      'Last Argument of Kings',
      'Best Served Cold',
      'The Heroes',
      'Red Country',
      'Sharp Ends',
      'A Little Hatred',
      'The Trouble with Peace',
      'The Wisdom of Crowds',
    ],
    jackets: [14595640, 6901175, 14543410, 14543400, 14595641, 14543433, 14543428, 14543432, 14543429],
  },
  {
    book: { title: 'Blood Song', author: 'Anthony Ryan', cover: 10562946 },
    series: 'Raven’s Shadow',
    aliases: 'Vaelin Al Sorna',
    description:
      'Vaelin is ten when his father leaves him at the gates of the Sixth Order. Inside, he finds brothers and begins to hear a song that warns him of danger.',
    volumes: ['Blood Song', 'Tower Lord', 'Queen of Fire'],
    jackets: [8954285, 8908672],
  },
  {
    book: {
      title: 'The Fellowship of the Ring',
      author: 'J.R.R. Tolkien',
      year: 1954,
      cover: 14627060,
      work: 'OL27513W',
    },
    series: 'The Lord of the Rings',
    aliases: 'Middle-earth Tolkien Frodo LOTR',
    description:
      'Frodo Baggins leaves the Shire with the One Ring, and the Fellowship sets out from Rivendell.',
    volumes: ['The Fellowship of the Ring', 'The Two Towers', 'The Return of the King'],
    jackets: [14627564, 14627062],
    reminders: [
      'Frodo leaves the Shire with the One Ring, and the Fellowship is formed at Rivendell.',
      'The Fellowship is scattered. Frodo and Sam continue toward Mordor while the others ride to Rohan.',
      'Gondor is besieged, and the last journey of the Ring reaches Mount Doom.',
    ],
  },
  {
    book: {
      title: 'The Great Gatsby',
      author: 'F. Scott Fitzgerald',
      year: 1925,
      cover: 13028546,
      work: 'OL468431W',
      blurb:
        'Nick Carraway rents a house next to Jay Gatsby and watches a summer of parties, old money, and a love that will not stay in the past.',
    },
    aliases: 'West Egg Fitzgerald',
  },
  {
    book: {
      title: 'Space Wolf',
      author: 'William King',
      year: 1999,
      cover: 894528,
      work: 'OL2876174W',
    },
    series: 'Space Wolf',
    aliases: 'Warhammer 40k Ragnar Fenris',
    description:
      'Ragnar of the Thunderfist tribe is chosen on Fenris to join the Space Wolves.',
    volumes: ['Space Wolf', 'Ragnar’s Claw', 'Grey Hunter', 'Wolfblade'],
    jackets: [476044, 477114, 894527],
    reminders: [
      'A young Fenrisian warrior is chosen to face the trials of the Space Wolves and become a Blood Claw.',
      'Ragnar’s pack leaves Fenris on a mission to recover a relic of the Chapter.',
      'As a Grey Hunter, Ragnar is drawn into a battle tied to the Chapter’s oldest enemies.',
      'Ragnar is sent to Terra to serve as a Wolfblade, bodyguard to a Navigator house.',
    ],
  },
  {
    book: {
      title: 'Grey Knights',
      author: 'Ben Counter',
      year: 2004,
      cover: 894562,
      work: 'OL8454540W',
    },
    series: 'Grey Knights',
    aliases: 'Warhammer 40k Alaric',
    description: 'Justicar Alaric and his Grey Knights squad are sent after a trail that leads into Chaos.',
    volumes: ['Grey Knights', 'Dark Adeptus', 'Hammer of Daemons'],
    jackets: [894681, 2029144],
    reminders: [
      'Justicar Alaric leads a Grey Knights squad into an investigation that turns toward Chaos.',
      'The Grey Knights reach a forge world that has been cut off from the Imperium and changed.',
      'Alaric is taken to a daemon world and has to fight his way through its arenas.',
    ],
  },
];

export const groups = selections.map((selection) => {
  const { book, series, volumes, reminders, jackets, display, aliases, description, guide } = selection;
  const ordered: Book[] = volumes?.map((title, i) => {
    const image = jackets?.[i - 1];
    const author =
      series === 'The Wheel of Time' && i >= 11 ? 'Robert Jordan and Brandon Sanderson' : book.author;
    return {
      ...(i === 0 ? book : {}),
      title,
      author,
      series,
      position: i + 1,
      blurb: reminders?.[i],
      ...(typeof image === 'string' ? { isbn: image } : image ? { cover: image } : {}),
    };
  }) || [book];
  return {
    name: series || book.title,
    aliases,
    guide,
    ordered,
    description,
    books: ordered.slice(0, display),
  };
});

export const allBooks = groups.flatMap((g) => g.ordered);
export function groupFor(book: Book) {
  return groups.find((g) => g.ordered.includes(book))!;
}
