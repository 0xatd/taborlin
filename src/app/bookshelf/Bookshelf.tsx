'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Artwork';
import { Details } from './Details';
import { ShelfIndex } from './ShelfIndex';
import { Bookcase } from './Bookcase';
import { allBooks } from './series';
import { bookKey, type Book } from './library';

function Dialog({ children, close }: { children: React.ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLInputElement>('[data-initial-focus]')?.focus();
    return () => element.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="bs-dialog"
      aria-labelledby="bs-heading"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <button className="bs-close" aria-label="Close" onClick={close}>
        <Icon name="close" size={22} />
      </button>
      <div className="bs-panel">{children}</div>
    </dialog>
  );
}

export default function Bookshelf() {
  const [panel, setPanel] = useState<Book | 'find' | null>(null);
  const [search, setSearch] = useState('');
  useEffect(() => {
    function sync() {
      const key = window.location.hash.slice(1);
      setPanel(key === 'find' ? 'find' : allBooks.find((b) => bookKey(b) === key) || null);
    }
    const frame = requestAnimationFrame(sync);
    window.addEventListener('hashchange', sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  function select(next: Book | 'find') {
    const hash = next === 'find' ? '#find' : '#' + bookKey(next);
    if (!panel || panel === 'find') {
      // Back returns to the shelf or the search, even after browsing a whole series.
      window.history.pushState({ shelfPanel: true }, '', hash);
    } else {
      window.history.replaceState({ shelfPanel: window.history.state?.shelfPanel }, '', hash);
    }
    setPanel(next);
  }
  function showOnShelf(book: Book) {
    const target = document.querySelector<HTMLButtonElement>('[data-volume="' + bookKey(book) + '"]');
    if (!target) return;
    // Dismiss results and details in one step, retaining Back to search.
    window.history.replaceState(null, '', location.pathname + location.search);
    setPanel(null);
    requestAnimationFrame(() => {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
      target.dataset.located = '';
      target.addEventListener('blur', () => delete target.dataset.located, { once: true });
    });
  }
  function close() {
    if (window.history.state?.shelfPanel) {
      window.history.back();
    } else {
      window.history.replaceState(null, '', location.pathname + location.search);
      setPanel(null);
    }
  }
  return (
    <div className="bs">
      <header className="bs-header">
        <Link href="/" className="bs-brand" aria-label="Back to Taborlin">
          <Icon name="back" size={22} />
          Taborlin
        </Link>
        <h1 className="case-heading">My bookshelf</h1>
        <nav className="case-nav" aria-label="Browse books">
          <button aria-label="Find a book" onClick={() => select('find')}>
            <Icon name="find" size={21} />
            <span>Find a book</span>
          </button>
        </nav>
      </header>
      <main className="bs-main">
        <Bookcase open={select} />
      </main>
      <footer className="bs-footer">
        <Link href="/">Taborlin</Link>
        <span>
          Book data and selected covers from{' '}
          <a href="https://openlibrary.org/" rel="noreferrer">
            Open Library
          </a>
        </span>
      </footer>
      {panel && (
        <Dialog key={panel === 'find' ? 'index' : bookKey(panel)} close={close}>
          {panel === 'find' ? (
            <ShelfIndex open={select} query={search} setQuery={setSearch} />
          ) : (
            <Details book={panel} open={select} showOnShelf={showOnShelf} />
          )}
        </Dialog>
      )}
    </div>
  );
}
