import { useState } from 'react';
import { Icon } from './Artwork';
import { groups } from './series';
import { bookKey, type Book } from './library';

const clean = (value: string) =>
  value
    .toLowerCase()
    .replace(/[’'.-]/g, '')
    .trim();

export function ShelfIndex({ open }: { open: (book: Book) => void }) {
  const [query, setQuery] = useState('');
  const text = clean(query);
  const rows = groups.flatMap((group) => {
    const { name, ordered, aliases } = group;
    const first = ordered[0];
    const exact = ordered.find((b) => clean(b.title) === text);
    const summary = clean([name, first.author, aliases].join(' '));
    if (!text || exact === first || summary.includes(text)) {
      return [{ title: name, author: first.author, book: first }];
    }
    return ordered
      .filter((b) => clean(b.title + ' ' + b.author).includes(text))
      .map((b) => ({
        title: b.title,
        author: name + ' · ' + b.position,
        book: b,
      }));
  });
  return (
    <div className="shelf-index">
      <h2 id="bs-heading">Find a book</h2>
      <label>
        <Icon name="find" size={20} />
        <input
          type="search"
          placeholder="World, author, series or title"
          aria-label="World, author, series or title"
          data-initial-focus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && rows.length && !e.nativeEvent.isComposing) {
              e.preventDefault();
              open(rows[0].book);
            }
          }}
        />
      </label>
      <div className="index-rows">
        {!rows.length && <p>No matching books.</p>}
        {rows.map(({ title, author, book }) => (
          <button key={bookKey(book)} onClick={() => open(book)}>
            <span>
              <strong>{title}</strong>
              <small>{author}</small>
            </span>
            <Icon name="next" />
          </button>
        ))}
      </div>
    </div>
  );
}
