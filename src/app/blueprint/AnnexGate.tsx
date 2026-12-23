'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export function AnnexGate() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [denied, setDenied] = useState(false);
  const [pending, setPending] = useState(false);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setDenied(false);
    const response = await fetch('/api/blueprint/unlock', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setPending(false);
    if (!response.ok) {
      setDenied(true);
      return;
    }
    setPassword('');
    router.refresh();
  }

  return (
    <section className="bp-wing bp-annex bp-annex-locked">
      <span className="bp-stem" aria-hidden="true" />
      <div className="bp-suite">
        <p className="bp-suite-label">ANNEX // REDACTED</p>
        {open ? (
          <form className="bp-annex-form" onSubmit={unlock}>
            <label className="bp-annex-label" htmlFor="bp-annex-password">
              Access code
            </label>
            <input
              id="bp-annex-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoFocus
            />
            <button type="submit" disabled={pending || password.length === 0}>
              Unlock
            </button>
            {denied && <p className="bp-annex-denied">Denied</p>}
          </form>
        ) : (
          <button type="button" className="bp-annex-cover" onClick={() => setOpen(true)}>
            <span className="bp-redact-block" aria-hidden="true">
              <span className="bp-redact-bar" />
              <span className="bp-redact-bar bp-redact-bar-short" />
            </span>
            <span className="bp-redact-block" aria-hidden="true">
              <span className="bp-redact-bar" />
              <span className="bp-redact-bar bp-redact-bar-short" />
            </span>
            <span className="bp-annex-hint">Classified wing</span>
          </button>
        )}
      </div>
    </section>
  );
}
