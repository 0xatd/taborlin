import type { Book } from './library';

export const panels = ['OL36287W', 'OL3461893W', 'OL20806530W'];

export function specialJacket(book: Book) {
  if (book.work === 'OL27482W') return 'bag-end';
  if (book.work === 'OL49488W') return 'battle-school';
}

export const dunkAndEgg = ['The Hedge Knight', 'The Sworn Sword', 'The Mystery Knight'];
