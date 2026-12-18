import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Spectacles } from './Artwork';
import { Cover } from './Book';
import { bookKey, type Book } from './library';
import { edition, landscapePosition } from './editions';
import { shelf } from './shelves';
import { Sign } from './Sign';

type PickBook = (book: Book) => void;
type Style = CSSProperties & Record<'--cloth' | '--foil' | '--height' | '--width', string>;

const palette = ['#15504d', '#e5bc81', '#20395b', '#9d2f19', '#d3962e', '#194053', '#711b37', '#efe0bf'];
type Print = { panel: number; part: number; total: number };
function Painting({ print, flat }: { print: Print; flat?: boolean }) {
  const { panel, part, total } = print;
  // Every physical spine is a window into a single panel of the 3 by 3 painting.
  const style: CSSProperties = {
    backgroundPosition: landscapePosition(panel),
    ...(flat
      ? { height: total * 100 + '%', top: -part * 100 + '%' }
      : { width: total * 100 + '%', left: -part * 100 + '%' }),
  };
  return (
    <div className="paint-window" aria-hidden="true">
      <div className="landscape" style={style} />
    </div>
  );
}
function Plate({ children }: { children: string }) {
  return (
    <div className="plate" aria-hidden="true">
      {children}
    </div>
  );
}
const crests = {
  Gryffindor: 'M5 11L6 5L11 2L17 4L17 8L21 10L19 13L15 12L16 15L11 21L11 16L6 18L8 12L4 14Z M13 7H15',
  Ravenclaw: 'M10 10L4 4L1 5L5 12L10 14L8 20L12 18L16 20L14 14L19 12L23 5L20 4L14 10L14 6H12L11 9Z',
  Hufflepuff:
    'M3 14Q2 6 10 6L16 8L18 7L19 10L23 14L20 16L17 14L15 19H12L13 15H8L7 19H4L5 15Z M13 8L20 14M8 7L5 12',
  Slytherin:
    'M16 7C21 0 5 2 6 8C7 13 19 10 18 17C17 22 7 22 5 17C12 21 17 16 11 15C-3 12 4 -2 18 3L20 7L18 9Z M19 9L21 11',
};

const sets: Record<string, { colors: string[]; stamp: string }> = {
  'Harry Potter': {
    colors: ['#89281e', '#105341', '#173966', '#b57518'],
    stamp: 'M3 3Q8 4 12 1Q16 4 21 3V11Q21 17 12 22Q3 17 3 11Z M13 5L8 12H12L11 17L16 9H12Z',
  },
  'A Song of Ice and Fire': {
    colors: ['#452c23', '#6f231f', '#254655', '#906025', '#263c31'],
    stamp: 'M5 18L2 6L8 11L12 3L16 11L22 6L19 18Z M6 21H18 M12 12V15',
  },
  'Red Rising': {
    colors: ['#8c221b', '#ad7528', '#35495f', '#933d1e', '#242129', '#c68e4e'],
    stamp: 'M4 20L9 14C6 4 16 1 22 6C14 4 11 10 12 14L15 16L13 18L10 16L6 22Z',
  },
  'The Wheel of Time': {
    colors: ['#395862', '#2f564b', '#814322', '#753329', '#564326', '#374567', '#365959'],
    stamp: 'M12 2A10 10 0 1 1 11.9 2 M12 2V12L20 6 M22 14L12 12L16 21 M8 21L12 12L2 14 M12 12L4 6',
  },
  Tarzan: {
    colors: ['#324938', '#81512b', '#204034', '#633722'],
    stamp: 'M12 21C1 11 9 6 21 3C19 12 22 19 12 21ZM4 23L17 8M11 16L17 14M13 12L14 8',
  },
  'The Kingkiller Chronicle': {
    colors: ['#3f502a', '#824321', '#214350', '#67402c'],
    stamp: 'M4 3H20V12H16V15H12V18H8V21H4ZM8 3V18M12 3V15M16 3V12M2 7H22',
  },
  'Dungeon Crawler Carl': {
    colors: ['#1b1921', '#211920', '#111e21'],
    stamp: 'M3 7L12 2L21 7V17L12 22L3 17Z M3 7L12 12L21 7 M12 12V22 M7 12V14M17 14V16',
  },
};
const star = 'M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9Z M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4';

function label(book: Book) {
  return 'Open ' + book.title;
}

function Spine({ book, open, flat, print }: { book: Book; open: PickBook; flat?: boolean; print?: Print }) {
  const set = book.series && Object.hasOwn(sets, book.series) ? sets[book.series] : undefined;
  const index = (book.position || 1) - 1;
  const house = edition(book)?.house;
  const short = book.title.replace(/^Harry Potter and the |^Tarzan and the | Audio Collection$/, '');
  const wrap = short.length > (flat && print ? 15 : flat ? 23 : 21);
  const size = wrap
    ? Math.min(1.08, 42 / short.length)
    : Math.min(flat ? 1.2 : 1.38, (flat ? 21 : set ? 20 : 18.65) / short.length);
  const author = book.author.split(/,| & /)[0].trim().split(' ').pop();
  const authorScale = Math.min(1, (house ? 5.8 : set === sets.Tarzan ? 6 : 7.2) / (author?.length || 1));
  const seed = (book.title.length * 7 + book.author.length + index) % 19;
  const light = !set && [1, 4, 7].includes(seed % palette.length);
  const cloth = set ? set.colors[index % set.colors.length] : palette[seed % palette.length];
  const foil = light
    ? '#191f26'
    : book.series === 'Dungeon Crawler Carl'
      ? ['#ff8354', '#8ae7dd', '#ffca65', '#f7aaa2'][index % 4]
      : '#ffe2a2';
  const style: Style = {
    '--cloth': cloth,
    '--foil': foil,
    '--height': (set ? 16.8 + (seed % 4) * 0.18 : 14.6 + (seed % 7) * 0.49) + 'em',
    '--width': 3.35 + (seed % 4) * 0.27 + 'em',
  };
  return (
    <button
      className={[
        'binding',
        house,
        flat && 'flat',
        light && 'ivory',
        print && 'painted panel-' + print.panel,
        !print && 'cloth-' + (seed % 3),
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      data-volume={bookKey(book)}
      onClick={() => open(book)}
      aria-label={label(book)}
      title={book.title}
    >
      {print ? (
        <Painting print={print} flat={flat} />
      ) : (
        <div className="spine-print">
          <Cover book={book} small />
        </div>
      )}
      <b style={{ scale: authorScale + ' 1' }}>{author}</b>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        stroke="currentColor"
        fill="none"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={house ? crests[house] : set?.stamp || star} />
      </svg>
      <span className={wrap ? 'long-title' : ''} style={{ fontSize: Math.max(0.84, size) + 'em' }}>
        {short}
      </span>
      {print && !flat && <em aria-hidden="true">{book.title}</em>}
      <i>{book.position || '✦'}</i>
    </button>
  );
}

export function Bookcase({ open }: { open: PickBook }) {
  const {
    westeros,
    knight,
    journeys,
    harry,
    rising,
    winds,
    hobbit,
    rings,
    wheel,
    classics,
    gatsby,
    jungle,
    carl,
    law,
    raven,
    wolves,
    knights,
  } = shelf;
  const cabinet = useRef<HTMLElement>(null);
  const [compactShelf, setCompactShelf] = useState(false);
  useEffect(() => {
    if (!cabinet.current) return;
    // Keep Hogwarts on the fourth plank in both the single and double column layouts.
    const observer = new ResizeObserver(([entry]) => setCompactShelf(entry.contentRect.width < 825));
    observer.observe(cabinet.current);
    return () => observer.disconnect();
  }, []);

  function face(book: Book) {
    return (
      <button
        className="jacket"
        data-volume={bookKey(book)}
        key={bookKey(book)}
        onClick={() => open(book)}
        aria-label={label(book)}
        title={book.title}
      >
        <Cover book={book} small />
      </button>
    );
  }
  function spine(book: Book) {
    return <Spine key={bookKey(book)} book={book} open={open} />;
  }
  function art(group: Book[], panel: number, flat = false) {
    return group.map((book, part) => (
      <Spine
        key={bookKey(book)}
        book={book}
        open={open}
        flat={flat}
        print={{ panel, part, total: group.length }}
      />
    ));
  }
  function pile(group: Book[], panel?: number, glasses = false) {
    if (!group.length) return null;
    return (
      <div className="flat-pile">
        {glasses && <Spectacles />}
        {panel !== undefined
          ? art(group, panel, true)
          : group.map((book) => <Spine key={bookKey(book)} book={book} open={open} flat />)}
      </div>
    );
  }
  const wizardShelf = (
    <div className="ledge wizard potter" role="group" aria-label="Harry Potter">
      {harry.slice(0, 1).map(face)}
      {art(harry.slice(1), 0)}
      <Plate>Harry Potter · Hogwarts</Plate>
    </div>
  );
  return (
    <>
      <section ref={cabinet} className="cabinet showcase" aria-label="Top shelves">
        <div className="book-row row-0 west" role="group" aria-label="Westeros">
          <Sign />
          {face(westeros[0])}
          {pile(westeros.slice(1), 2)}
          {face(knight)}
        </div>
        <div className="book-row legends" role="group" aria-label="The Name of the Wind">
          {face(winds[0])}
          {pile(winds.slice(1), 7, true)}
        </div>
        <div className="book-row row-2 red-rising" role="group" aria-label="Red Rising">
          {art(rising.slice(0, -1), 1)}
          {face(rising.at(-1)!)}
        </div>
        {compactShelf && <div className="phone-wizard additional">{wizardShelf}</div>}
        <div className="book-row row-3" role="group" aria-label="The Hobbit and The Lord of the Rings">
          {face(hobbit)}
          {pile(rings)}
        </div>
      </section>
      <section className="additional" aria-label="Bookshelves">
        <div className="ledge wheel" role="group" aria-label="The Wheel of Time, books 1 to 7">
          {face(wheel[0])}
          {art(wheel.slice(1, 7), 3)}
          <Plate>The Wheel of Time · 1–7</Plate>
        </div>
        <div className="ledge wheel" role="group" aria-label="The Wheel of Time, books 8 to 14">
          {pile(wheel.slice(7, 11))}
          {wheel.slice(11, -1).map(spine)}
          {face(wheel.at(-1)!)}
          <Plate>The Wheel of Time · 8–14</Plate>
        </div>
        {!compactShelf && wizardShelf}
        <div className="ledge journeys" role="group" aria-label="Dune and Ender’s Game">
          {journeys.map(face)}
          <Plate>Dune · Ender’s Game</Plate>
        </div>
        <div className="ledge classic-set" role="group" aria-label="Classics and legends">
          {classics.map(face)}
          {face(gatsby)}
          <Plate>Classics &amp; legends</Plate>
        </div>
        <div className="ledge crawler" role="group" aria-label="Dungeon Crawler Carl">
          {face(carl[0])}
          {art(carl.slice(1), 6)}
          <Plate>Dungeon Crawler Carl</Plate>
        </div>
        <div className="shelf-trio">
          <div className="ledge" role="group" aria-label="Joe Abercrombie">
            {law.map(face)}
            <Plate>Joe Abercrombie · The First Law</Plate>
          </div>
          <div className="ledge tarzan" role="group" aria-label="Tarzan">
            {face(jungle[0])}
            {art(jungle.slice(1, 6), 5)}
            {pile(jungle.slice(6))}
            <Plate>Tarzan</Plate>
          </div>
          <div className="ledge" role="group" aria-label="Anthony Ryan">
            {raven.map(face)}
            <Plate>Anthony Ryan · Raven’s Shadow</Plate>
          </div>
        </div>
        <div className="ledge wolves" role="group" aria-label="Space Wolf">
          {wolves.map(face)}
          <Plate>William King · Space Wolf</Plate>
        </div>
        <div className="ledge" role="group" aria-label="Grey Knights">
          {knights.map(face)}
          <Plate>Ben Counter · Grey Knights</Plate>
        </div>
      </section>
    </>
  );
}
