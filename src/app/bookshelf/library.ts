export type Book = {
  title: string;
  author: string;
  year?: number;
  cover?: number;
  isbn?: string;
  work?: string;
  blurb?: string;
  series?: string;
  position?: number;
};

export function bookKey(book: Book) {
  return book.title
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '');
}

export function catalogLink(book: Book) {
  if (book.work) return 'https://openlibrary.org/works/' + book.work;
  if (book.isbn) return 'https://openlibrary.org/isbn/' + book.isbn;
  return 'https://openlibrary.org/search?q=' + encodeURIComponent(book.title + ' ' + book.author);
}
