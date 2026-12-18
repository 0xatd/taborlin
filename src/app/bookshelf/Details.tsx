import { useEffect, useRef, type CSSProperties } from 'react';
import { edition, illustratedCover, landscapeIndex, landscapePosition } from './editions';
import { dunkAndEgg, specialJacket } from './classics';
import { Cover } from './Book';
import { Icon } from './Artwork';
import { bookKey, catalogLink, type Book } from './library';
import { groupFor } from './series';
import { shelf } from './shelves';

type Props = { book: Book; open: (book: Book) => void };

function Series({ book, open }: Props) {
  const { ordered, name, books } = groupFor(book);
  const partial = ordered.some((b, i) => b.position !== i + 1);
  const row = useRef<HTMLDivElement>(null);
  const panel = landscapeIndex(book.series);
  const columns =
    ordered.length > 8 && ordered.length <= 14
      ? Math.ceil(ordered.length / 2)
      : Math.min(8, ordered.length);
  useEffect(() => {
    const container = row.current;
    const current = container?.querySelector<HTMLElement>('[aria-current]');
    if (!container || !current) return;
    // The dialog opens in the parent effect. Measure only once it has a layout.
    const observer = new ResizeObserver(() => {
      container.scrollLeft = current.offsetLeft - (container.clientWidth - current.offsetWidth) / 2;
      container.scrollTop = current.offsetTop - (container.clientHeight - current.offsetHeight) / 2;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [book]);
  return (
    <nav className="face-out" aria-label="Series guide">
      {panel >= 0 && (
        <div
          aria-hidden="true"
          className="landscape"
          style={{ backgroundPosition: landscapePosition(panel) }}
        />
      )}
      <div className="face-out-name">
        <strong>{name}</strong>
        <small>
          {books.length !== ordered.length
            ? 'Reading order · ' +
              books.length +
              (books.length === 1 ? ' book' : ' books') +
              ' on this shelf'
            : partial
              ? 'Selected volumes in reading order'
              : 'Reading order'}
        </small>
      </div>
      <div ref={row} className="face-out-row" style={{ '--per-row': columns } as CSSProperties}>
        {ordered.map((volume) => (
          <button
            key={bookKey(volume)}
            aria-label={volume.position + '. ' + volume.title}
            title={volume.title}
            data-guide-only={books.includes(volume) ? undefined : true}
            aria-current={book === volume ? 'step' : undefined}
            onClick={() => open(volume)}
          >
            <Cover book={volume} small />
            <span>{volume.position}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function Details({ book, open, showOnShelf }: Props & { showOnShelf: (book: Book) => void }) {
  const { ordered, description, guide, books } = groupFor(book);
  const i = ordered.indexOf(book);
  const knight = book === shelf.knight;
  const related = knight ? shelf.westeros[0] : shelf.westeros.includes(book) ? shelf.knight : undefined;
  const credit = !illustratedCover(book) && !specialJacket(book) ? edition(book) : undefined;
  return (
    <>
      {ordered.length > 1 && <Series book={book} open={open} />}
      <div className="bs-detail">
        <Cover book={book} />
        <div>
          <div className="bs-book-heading">
            {book.position && (
              <span className="book-edition">
                {book.series} · Book {book.position}
                {!books.includes(book) && ' · Guide only'}
              </span>
            )}
            <h2 id="bs-heading">{book.title}</h2>
            <p className="bs-author">
              {book.author}
              {book.year && ' · ' + book.year}
            </p>
          </div>
          {book.blurb && <p className="bs-reminder">{book.blurb}</p>}
          {!book.blurb && description && (
            <p className="bs-reminder">
              <strong>About the series</strong>
              {description}
            </p>
          )}
          {knight && (
            <div className="dunk-order">
              <strong>Dunk and Egg · Reading order</strong>
              <ol>
                {dunkAndEgg.map((title) => (
                  <li key={title}>{title}</li>
                ))}
              </ol>
            </div>
          )}
          {related && (
            <button className="related-title" onClick={() => open(related)}>
              Also in Westeros · {related.title} <Icon name="next" size={15} />
            </button>
          )}
          <div className="bs-actions">
            {books.includes(book) && (
              <button className="bs-locate" onClick={() => showOnShelf(book)}>
                <Icon name="find" size={15} /> Show on shelf
              </button>
            )}
            <a href={catalogLink(book)} target="_blank" rel="noreferrer">
              Open Library <Icon name="arrow" size={14} />
            </a>
            {credit && (
              <a href={credit.source} target="_blank" rel="noreferrer">
                {credit.name} <Icon name="arrow" size={14} />
              </a>
            )}
            {guide && (
              <a href={guide} target="_blank" rel="noreferrer">
                Publisher’s guide <Icon name="arrow" size={14} />
              </a>
            )}
          </div>
        </div>
      </div>
      {ordered.length > 1 && (
        <nav className="bs-neighbors" aria-label="Reading order">
          {[-1, 1].map((step) => {
            const item = ordered[i + step];
            if (!item) return <span key={step} />;
            return (
              <button key={step} onClick={() => open(item)}>
                <small>{step < 0 ? '← Previous' : 'Next →'}</small>
                {item.title}
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
