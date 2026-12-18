'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Artwork';
import { Details } from './Details';
import { ShelfIndex } from './ShelfIndex';
import { Bookcase } from './Bookcase';
import { allBooks } from './series';
import { bookKey, type Book } from './library';

function Dialog({ children, close }: { children: React.ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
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
      onCancel={close}
      onClick={(e) => {
        if (e.currentTarget === e.target) close();
      }}
    >
      <div className="bs-panel">
        <button className="bs-close" aria-label="Close" onClick={close}>
          <Icon name="close" size={22} />
        </button>
        {children}
      </div>
    </dialog>
  );
}

export default function Bookshelf() {
  const [panel, setPanel] = useState<Book | 'find' | null>(null);
  useEffect(() => {
    function sync() {
      setPanel(allBooks.find((b) => bookKey(b) === window.location.hash.slice(1)) || null);
    }
    const frame = requestAnimationFrame(sync);
    window.addEventListener('hashchange', sync);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  function select(book: Book | null) {
    window.history.replaceState(
      null,
      '',
      location.pathname + location.search + (book ? '#' + bookKey(book) : ''),
    );
    setPanel(book);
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
          <button aria-label="Find a book" onClick={() => setPanel('find')}>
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
        <Dialog key={panel === 'find' ? 'index' : bookKey(panel)} close={() => select(null)}>
          {panel === 'find' ? <ShelfIndex open={select} /> : <Details book={panel} open={select} />}
        </Dialog>
      )}
    </div>
  );
}
