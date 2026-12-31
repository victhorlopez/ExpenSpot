import { useCallback, useEffect, useState } from 'react';
import { clearPendingScansOnDevice } from '../adapters/out/local/IndexedDbPendingScanStore';
import { GoogleAuth, type GoogleSession, type GoogleUser } from '../adapters/out/google/GoogleAuth';
import { forgetTrainingOnDevice, openGoogleStores, type GoogleData } from './container';

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const comdirectScriptId = import.meta.env.VITE_COMDIRECT_SCRIPT_ID;
// The comdirect relay runs as an Apps Script that calls an outside URL; callers need this scope.
const extraScopes = comdirectScriptId ? ['https://www.googleapis.com/auth/script.external_request'] : [];
// Never touch the real spreadsheet while working on an exported copy.
const auth = clientId && !__LOCAL_SHEET__ ? new GoogleAuth(clientId, extraScopes) : null;

// One open per session: StrictMode runs effects twice, and two concurrent opens
// race to add the same missing tabs, which Sheets resolves as "<Tab>_conflict…".
const opening = new WeakMap<GoogleSession, Promise<GoogleData>>();
const openOnce = (session: GoogleSession): Promise<GoogleData> => {
  let p = opening.get(session);
  if (!p) {
    p = openGoogleStores(session);
    opening.set(session, p);
    p.catch(() => opening.delete(session));
  }
  return p;
};

export type AccountState =
  | { status: 'unavailable' } // no client id configured: local-only build
  | { status: 'signed-out'; lastEmail: string | null; error?: Error }
  | { status: 'connecting'; user?: GoogleUser }
  | { status: 'signed-in'; user: GoogleUser; expired: boolean };

export interface GoogleAccount {
  state: AccountState;
  google?: GoogleData;
  /** The account used last on this device, also while signed out. */
  lastEmail: string | null;
  signIn: () => void;
  signOut: () => void;
}

/** Owns the Google session and the Sheets-backed stores opened with it. */
export const useGoogleAccount = (): GoogleAccount => {
  const [session, setSession] = useState<GoogleSession | null>(() => auth?.restore() ?? null);
  const [google, setGoogle] = useState<GoogleAccount['google']>();
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => auth?.preload(), []);

  // Open the spreadsheet whenever a new session arrives (sign-in or page reload).
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setBusy(true);
    openOnce(session)
      .then((g) => !cancelled && (setGoogle(g), setError(undefined)))
      .catch((e: Error) => !cancelled && (setError(e), setSession(null)))
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
  }, [session]);

  // Tokens last about an hour; flag it so the UI can offer to reconnect.
  useEffect(() => {
    if (!session) return;
    setExpired(false);
    const t = setTimeout(() => setExpired(true), Math.max(0, session.expiresAt - Date.now() - 60_000));
    return () => clearTimeout(t);
  }, [session]);

  const signIn = useCallback(() => {
    if (!auth) return;
    setBusy(true);
    auth
      .signIn()
      .then(setSession)
      .catch((e: Error) => (setError(e), setBusy(false)));
  }, []);

  const signOut = useCallback(() => {
    if (session) forgetTrainingOnDevice(session.user.email);
    auth?.signOut(session);
    // Waiting ticket photos belong to the signed-in person; don't leave them behind.
    void clearPendingScansOnDevice().catch(() => undefined);
    setSession(null);
    setGoogle(undefined);
  }, [session]);

  let state: AccountState;
  if (!auth) state = { status: 'unavailable' };
  else if (busy) state = { status: 'connecting', user: session?.user };
  else if (session && google) state = { status: 'signed-in', user: session.user, expired };
  else state = { status: 'signed-out', lastEmail: auth.lastEmail(), error };

  return { state, google: session ? google : undefined, lastEmail: auth?.lastEmail() ?? null, signIn, signOut };
};
