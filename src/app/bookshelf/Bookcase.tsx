import type { CSSProperties, ReactNode } from 'react';
import { fiction as f } from './fiction';
import { Cover } from './Book';
import { bookKey, type Book } from './library';
import { edition, landscapePosition } from './editions';
import { shelf } from './shelves';
import { Sign, type lamps } from './Sign';
import { DeskGlobe } from './DeskGlobe';
import { RolledBlueprints } from './RolledBlueprints';

type PickBook = (book: Book) => void;
type Style = CSSProperties & Record<'--cloth' | '--foil' | '--height' | '--width', string>;

const palette = ['#15504d', '#e5bc81', '#20395b', '#9d2f19', '#d3962e', '#194053', '#711b37', '#efe0bf'];
type Print = { panel: number; part: number; total: number };
function Painting({ print, flat }: { print: Print; flat?: boolean }) {
  const { panel, part, total } = print;
  // Every physical spine is a window into one landscape in the illustration sheets.
  const style: CSSProperties = {
    backgroundPosition:
      panel >= 9
        ? ((panel - 9) % 2) * 100 + '% ' + (panel < 11 ? 0 : 100) + '%'
        : landscapePosition(panel),
    ...(flat
      ? { height: total * 100 + '%', top: -part * 100 + '%' }
      : { width: total * 100 + '%', left: -part * 100 + '%' }),
  };
  return (
    <div className="paint-window" aria-hidden="true">
      <div className={panel >= 9 ? 'landscape epics' : 'landscape'} style={style} />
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
  'The Stormlight Archive': {
    colors: ['#294459', '#154360', '#814327', '#502748', '#1e4551'],
    stamp: 'M12 1L15 8L22 6L17 12L22 18L15 16L12 23L9 16L2 18L7 12L2 6L9 8Z M12 6V18',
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

function Spine({
  book,
  open,
  flat,
  print,
}: {
  book: Book;
  open: PickBook;
  flat?: boolean;
  print?: Print;
}) {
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

// Plaques belong to the books they identify. A row can also hold unlabelled singles.
function Volumes({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="volumes" role={label ? 'group' : undefined} aria-label={label}>
      {children}
      {label && (
        <div className="plate" aria-hidden="true">
          {label}
        </div>
      )}
    </div>
  );
}

// Each sign occupies space in the same flex layout as the books. On phones
// it stays with its own half of the shelf, even as the two halves stack.
function Bay({
  name,
  label,
  lamp,
  lampAt = 'end',
  children,
}: {
  name: string;
  label?: string;
  lamp?: keyof typeof lamps;
  lampAt?: 'start' | 'end';
  children: ReactNode;
}) {
  return (
    <div className={'bay ' + name}>
      {lamp && lampAt === 'start' && <Sign place={lamp} />}
      <Volumes label={label}>{children}</Volumes>
      {lamp && lampAt === 'end' && <Sign place={lamp} />}
    </div>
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
    wheel,
    classics,
    jungle,
    carl,
    law,
    raven,
    wolves,
    knights,
  } = shelf;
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
  function pile(group: Book[], panel?: number, extra?: Book) {
    return (
      <div className="flat-pile">
        {panel !== undefined
          ? art(group, panel, true)
          : group.map((book) => <Spine key={bookKey(book)} book={book} open={open} flat />)}
        {extra && <Spine book={extra} open={open} flat />}
      </div>
    );
  }
  return (
    <section className="cabinet" aria-label="Bookshelves">
      <div className="plank">
        <Bay name="west" label="Westeros" lamp="west" lampAt="start">
          {face(westeros[0])}
          {pile(westeros.slice(1), 2, f.fire[0])}
          {face(knight)}
        </Bay>
        <Bay name="legends" label="The Kingkiller Chronicle">
          {face(winds[0])}
          {pile(winds.slice(1), 7)}
        </Bay>
      </div>
      <div className="plank globe-shelf">
        <Bay name="red-rising" label="Red Rising">
          <div className="shelf-cluster">
            {art(rising.slice(0, -1), 1)}
            {face(rising.at(-1)!)}
          </div>
        </Bay>
        <div className="bay journeys">
          <Volumes>
            {face(hobbit)}
            {face(journeys[0])}
            <DeskGlobe />
          </Volumes>
        </div>
      </div>
      <div className="plank">
        <Bay name="wheel" label="The Wheel of Time · 1–7" lamp="wheel">
          {face(wheel[0])}
          {art(wheel.slice(1, 7), 3)}
        </Bay>
        <Bay name="wheel" label="The Wheel of Time · 8–14">
          {art(wheel.slice(7, 13), 9)}
          {face(wheel[13])}
        </Bay>
      </div>
      <div className="plank sanderson" role="group" aria-label="Brandon Sanderson">
        <Bay name="stormlight" label="The Stormlight Archive">
          {face(f.stormlight[0])}
          {pile(f.stormlight.slice(1))}
        </Bay>
        <Bay name="mistborn" label="Mistborn · Era One">
          {f.mistborn.map(face)}
        </Bay>
        <Bay name="reckoners" label="The Reckoners">
          {f.reckoners.map(face)}
        </Bay>
      </div>
      <div className="plank">
        <Bay name="wizard potter" label="Harry Potter">
          {face(harry[0])}
          {art(harry.slice(1), 0)}
        </Bay>
        <Bay name="crawler" label="Dungeon Crawler Carl">
          {face(carl[0])}
          {art(carl.slice(1), 6)}
          {face(journeys[1])}
        </Bay>
      </div>
      <div className="plank blueprints-shelf">
        <Bay name="classic-set">
          {classics.map(face)}
          <RolledBlueprints />
        </Bay>
        <Bay name="tarzan" label="Tarzan">
          {face(jungle[0])}
          {art(jungle.slice(1, 6), 5)}
          {pile(jungle.slice(6))}
        </Bay>
      </div>
      <div className="plank">
        <Bay name="law" label="Joe Abercrombie">
          {face(law[0])}
          {law.slice(1, 3).map(spine)}
          {pile(law.slice(3))}
          {face(f.devils[0])}
        </Bay>
        <Bay name="raven" label="Anthony Ryan">
          {raven.map(face)}
          {f.blade.map(spine)}
        </Bay>
      </div>
      <div className="plank warhammer" role="group" aria-label="Warhammer">
        <Bay name="wolves" label="Warhammer">
          {face(wolves[0])}
          {art(wolves.slice(1), 10)}
          {face(f.lion[0])}
        </Bay>
        <Bay name="knights" label="Warhammer" lamp="warhammer">
          {[...knights, ...f.slayer].map(face)}
        </Bay>
      </div>
      <div className="plank">
        <Bay name="thieves">
          <Volumes label="Gentleman Bastards">{art(f.locke, 8)}</Volumes>
          <Volumes label="Farseer">
            {face(f.farseer[0])}
            {f.farseer.slice(1).map(spine)}
          </Volumes>
        </Bay>
        <Bay name="kings">
          <Volumes label="Tad Williams">
            {face(f.dragonbone[0])}
            {f.dragonbone.slice(1).map(spine)}
          </Volumes>
          <Volumes label="Night Angel">
            {face(f.nightAngel[0])}
            {f.nightAngel.slice(1).map(spine)}
          </Volumes>
          {face(f.snow[0])}
        </Bay>
      </div>
      <div className="plank">
        <Bay name="north" label="John Gwynne">
          {face(f.faithful[0])}
          {f.faithful.slice(1).map(spine)}
          {f.bone.map(spine)}
          {art(f.bloodsworn, 12)}
        </Bay>
        <Bay name="prism" label="Lightbringer">
          {f.lightbringer.map(face)}
        </Bay>
      </div>
      <div className="plank">
        <div className="bay disc">
          <Volumes label="Discworld">{art(f.discworld, 11)}</Volumes>
          <Sign place="discworld" />
          {face(f.lattes[0])}
        </div>
        <Bay name="band">
          <Volumes label="The Witcher">{f.witcher.map(face)}</Volumes>
          <Volumes label="The Band">{f.band.map(face)}</Volumes>
        </Bay>
      </div>
      <div className="plank">
        <Bay name="mercenaries">
          <Volumes label="Malazan">
            {face(f.malazan[0])}
            {spine(f.malazan[1])}
          </Volumes>
          <Volumes label="The Black Company">
            {face(f.company[0])}
            {spine(f.company[1])}
          </Volumes>
          {face(f.gunslinger[0])}
          {spine(f.prince[0])}
        </Bay>
        <Bay name="empires">
          {[...f.poppy, ...f.grace, ...f.jasmine, ...f.gunmetal, ...f.giants].map(face)}
        </Bay>
      </div>
    </section>
  );
}
