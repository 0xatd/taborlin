import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../Artwork';
import type { SignDesign } from './catalog';

const aliases: Record<string, string> = {
  'The Hobbit': 'Bilbo Shire Middle-earth Tolkien',
  'The First Law': 'Joe Abercrombie Blade Itself',
  'Raven’s Shadow': 'Blood Song Vaelin Anthony Ryan',
  'Greek mythology': 'Edith Hamilton Olympus Greek myths',
  'King Arthur': 'Knights of the Round Table Camelot',
  'A Song of Ice and Fire': 'Game of Thrones George Martin',
  'Dungeon Crawler Carl': 'DCC',
  'The Wheel of Time': 'The Eye of the World Robert Jordan',
  'The Kingkiller Chronicle': 'Name of the Wind Rothfuss Kvothe',
  'Red Rising': 'Darrow Pierce Brown',
};

type Props = {
  designs: SignDesign[];
  world: string;
  current: SignDesign;
  choose: (world: string, sign: SignDesign, pin: boolean) => void;
  close: () => void;
};

export function Picker({ designs, world, current, choose, close }: Props) {
  const [selected, setSelected] = useState(world);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(30);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const names = [...new Set(designs.map((d) => d.world))].filter((n) => n !== 'The library').sort();
  const byWorld = selected ? designs.filter((d) => d.world === selected) : designs;
  const words = query.toLowerCase().replace(/[’']/g, '').split(/\s+/);
  const matches = byWorld.filter((d) => {
    const text = [d.name, d.world, aliases[d.world]].join(' ').toLowerCase().replace(/[’']/g, '');
    return words.every((word) => text.includes(word));
  });
  function reset() {
    setLimit(30);
    ref.current?.querySelector('.light-grid')?.scrollTo(0, 0);
  }
  return createPortal(
    <dialog
      ref={ref}
      className="bs-dialog light-picker"
      aria-labelledby="light-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="picker-body">
        <button className="bs-close" onClick={close} aria-label="Close signs">
          <Icon name="close" size={19} />
        </button>
        <h2 id="light-title">Neon signs</h2>
        <p>Pick a sign to hold it on the shelf, or play a collection.</p>
        <div className="light-options">
          <select
            aria-label="Neon collection"
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setQuery('');
              reset();
            }}
          >
            <option value="">All collections</option>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <input
            aria-label="Search signs"
            placeholder="Find a place or symbol"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
          <button className="bs-btn" onClick={() => choose(selected, byWorld[0], false)}>
            Play {byWorld.length.toLocaleString('en-US')}
          </button>
        </div>
        <div className="light-grid">
          {matches.slice(0, limit).map((sign) => {
            const [collection, scene, objects] = sign.name.split(' · ');
            return (
              <button
                key={sign.name}
                aria-pressed={sign === current}
                title={sign.name}
                onClick={() => choose(selected, sign, true)}
              >
                <svg
                  viewBox="0 0 180 126"
                  stroke={sign.color}
                  style={{ color: sign.color }}
                  fill="none"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={sign.line + sign.detail} />
                </svg>
                <small>{collection}</small>
                <strong>{scene || sign.name}</strong>
                {objects && <span>{objects}</span>}
              </button>
            );
          })}
          {!matches.length && <p>No signs match this search.</p>}
          {matches.length > limit && (
            <button className="more-lights" onClick={() => setLimit((n) => n + 30)}>
              Show more signs
            </button>
          )}
        </div>
      </div>
    </dialog>,
    document.querySelector('.bs')!,
  );
}
