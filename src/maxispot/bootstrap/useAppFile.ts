import { useCallback, useEffect, useState } from 'react';
import type { GoogleSession } from '../../shared/adapters/google/GoogleAuth';
import { NewerFileError } from '../../shared/adapters/google/SheetsClient';
import type { OpenFile } from './files';

export interface AppFile<S> {
  file?: OpenFile<S>;
  /** Why it could not be opened. */
  error?: Error;
  retry: () => void;
}

/**
 * One open per session: StrictMode runs effects twice, and two concurrent opens
 * race to add the same missing tabs, which Sheets resolves as "<Tab>_conflict…".
 */
export const oncePerSession = <T>(open: (session: GoogleSession) => Promise<T>) => {
  const opening = new WeakMap<GoogleSession, Promise<T>>();
  return (session: GoogleSession): Promise<T> => {
    let p = opening.get(session);
    if (!p) {
      p = open(session);
      opening.set(session, p);
      p.catch(() => opening.delete(session));
    }
    return p;
  };
};

/**
 * One app's spreadsheet, opened when it is first wanted and kept from then on. A new session for the
 * same person opens it again, and the previous one stays in use meanwhile, unless it turns out to be newer than the app. `open` must not change
 * between renders, and open once per session.
 */
export const useAppFile = <S>(
  open: (session: GoogleSession) => Promise<OpenFile<S>>,
  session: GoogleSession | null,
  wanted: boolean,
): AppFile<S> => {
  const [file, setFile] = useState<OpenFile<S>>();
  const [error, setError] = useState<Error>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => (setError(undefined), setAttempt((n) => n + 1)), []);

  useEffect(() => {
    if (!session) {
      setFile(undefined);
      setError(undefined);
      return;
    }
    if (!wanted) return;
    let cancelled = false;
    open(session).then(
      (f) => !cancelled && (setFile(f), setError(undefined)),
      (e: Error) => {
        if (cancelled) return;
        setError(e);
        // Opened before another device wrote to it with a newer version: saving now could damage it.
        if (e instanceof NewerFileError) setFile(undefined);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, session, wanted, attempt]);

  useEffect(() => {
    if (!error) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [error, retry]);

  // Someone else's file is never shown, not even while theirs opens.
  return { file: session && file?.email === session.user.email ? file : undefined, error, retry };
};
