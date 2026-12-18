import { Icon } from './Artwork';
import { groups, shelfBooks } from './series';
import { bookKey, type Book } from './library';

// Match initials, curly quotes, accents and hyphens the same way people type them.
const clean = (value: string) =>
  value
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

function results(query: string) {
  const text = clean(query);
  const words = query.split(/\s+/).map(clean).filter(Boolean);
  const rows = groups.flatMap(({ name, ordered, aliases, books }) => {
    const first = ordered[0];
    if (!text) {
      return [
        {
          title: name,
          author: first.author + (books.length > 1 ? ' · ' + books.length + ' books' : ''),
          book: first,
        },
      ];
    }
    const group = clean(name);
    const tags = clean(aliases || '');
    return ordered
      .filter((b) => {
        const fields = [clean(b.title), clean(b.author), group, tags];
        // Avoid stitching titles out of unrelated aliases, e.g. Two Rivers and Towers of Midnight.
        if (words.length > 1 && words[0] === 'the') return fields.some((field) => field.includes(text));
        return words.every((word) => fields.some((field) => field.includes(word)));
      })
      .map((b) => ({
        title: b.title,
        author: b.position
          ? name + ' · ' + b.position + ' · ' + b.author + (!books.includes(b) ? ' · Guide only' : '')
          : b.author,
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
      <p className="index-total">{shelfBooks.length} books on the shelf</p>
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
