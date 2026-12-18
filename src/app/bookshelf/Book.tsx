import { useState } from 'react';
import { edition, illustratedCover, landscapeIndex, landscapePosition } from './editions';
import { panels, specialJacket } from './classics';
import type { Book } from './library';

export function Cover({ book, small = false }: { book: Book; small?: boolean }) {
  const [loaded, setLoaded] = useState('');
  const [broken, setBroken] = useState<string[]>([]);
  const special = specialJacket(book);
  if (special) return <span className={'bs-cover story-panel ' + special} aria-hidden="true" />;
  const panel = panels.indexOf(book.work || '');
  if (panel >= 0)
    return (
      <span
        className="bs-cover classic-panel"
        aria-hidden="true"
        style={{ backgroundPosition: panel * 50 + '% center' }}
      />
    );
  const featured = edition(book);
  const art = illustratedCover(book);
  const candidates = [
    art && 'id/' + art,
    featured?.url,
    book.isbn && 'isbn/' + book.isbn,
    book.cover && 'id/' + book.cover,
  ];
  const id = candidates.find((path) => path && !broken.includes(path));
  function checkImage(image: HTMLImageElement | null) {
    if (!id || !image?.complete || loaded === id) return;
    if (image.naturalWidth > 4) setLoaded(id);
    else setBroken((previous) => (previous.includes(id) ? previous : [...previous, id]));
  }
  const scene = landscapeIndex(book.series);
  const backdrop = scene >= 0 ? scene : (book.title.length + 3 * book.author.length) % 9;
  const color = ['#3d5950', '#90442e', '#344462', '#694236', '#5f344a'][book.title.length % 5];
  return (
    <span className="bs-cover" aria-hidden="true" style={{ backgroundColor: color }}>
      {loaded !== id && (
        <span
          className="landscape backup-art"
          style={{ backgroundPosition: landscapePosition(backdrop) }}
        />
      )}
      <span className="bs-cloth">
        <span>{book.title}</span>
        <span>{book.author}</span>
      </span>
      {id && (
        // The image may already have loaded or failed before hydration attaches the handlers.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={id}
          ref={checkImage}
          className={
            id === featured?.url && featured?.house ? 'house-picture house-' + book.position : undefined
          }
          src={
            id === featured?.url
              ? id
              : `https://covers.openlibrary.org/b/${id}-${small ? 'M' : 'L'}.jpg?default=false`
          }
          style={{ opacity: loaded === id ? 1 : 0 }}
          width={small ? 180 : 360}
          height={small ? 277 : 554}
          alt=""
          loading={featured && small ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onLoad={(e) => checkImage(e.currentTarget)}
          onError={(e) => checkImage(e.currentTarget)}
        />
      )}
    </span>
  );
}
