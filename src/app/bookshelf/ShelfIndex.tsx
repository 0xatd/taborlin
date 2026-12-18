import { Icon } from './Artwork';
import { groups } from './series';
import { bookKey, type Book } from './library';

// Match initials, curly quotes, accents and hyphens the same way people type them.
const clean = (value: string) =>
  value.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

function results(query: string) {
  const text = clean(query);
  const words = query.split(/\s+/).map(clean).filter(Boolean);
  const rows = groups.flatMap(({ name, ordered, aliases }) => {
    const first = ordered[0];
    if (!text) {
      return [{ title: name, author: first.author, book: first }];
    }
    const group = clean([name, aliases].join(' '));
    return ordered
      .filter((b) => {
        const fields = [clean(b.title), clean(b.author), group];
        return words.every((word) => fields.some((field) => field.includes(word)));
      })
      .map((b) => ({
        title: b.title,
        author: b.position ? name + ' · ' + b.position + ' · ' + b.author : b.author,
        book: b,
      }));
  });
  return rows.sort((a, b) => Number(clean(b.title) === text) - Number(clean(a.title) === text));
}

type Props = { open: (book: Book) => void; query: string; setQuery: (query: string) => void };

export function ShelfIndex({ open, query, setQuery }: Props) {
  const rows = results(query);
  return (
    <div className="shelf-index">
      <h2 id="bs-heading">Find a book</h2>
      <label>
        <Icon name="find" size={20} />
        <input
          type="search"
          name="book"
          autoComplete="off"
          placeholder="World, author, series or title…"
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
      <p role="status" className={rows.length ? 'sr-only' : 'bs-empty'}>
        {rows.length ? rows.length + ' results' : 'No matches. Try a shorter title or an author’s name.'}
      </p>
      <div className="index-rows" key={query}>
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
