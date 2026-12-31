import { useCallback, useEffect, useState } from 'react';
import { clearPendingScansOnDevice } from '../../financespot/adapters/local/IndexedDbPendingScanStore';
import { forgetFitOnDevice } from '../../fitspot/bootstrap/createFitServices';
import { GoogleAuth, type GoogleSession, type GoogleUser } from '../../shared/adapters/google/GoogleAuth';
import { forgetSettingsOnDevice } from './useSettings';

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const comdirectScriptId = import.meta.env.VITE_COMDIRECT_SCRIPT_ID;
// The comdirect relay runs as an Apps Script that calls an outside URL; callers need this scope.
const extraScopes = comdirectScriptId ? ['https://www.googleapis.com/auth/script.external_request'] : [];
// Never touch the real spreadsheets while working on exported copies.
const auth = clientId && !__LOCAL_SHEET__ ? new GoogleAuth(clientId, extraScopes) : null;

export type AccountState =
  | { status: 'unavailable' } // no client id configured: local-only build
  | { status: 'signed-out'; lastEmail: string | null; error?: Error }
  | { status: 'connecting' }
  | { status: 'signed-in'; user: GoogleUser; expired: boolean };

export interface GoogleAccount {
  state: AccountState;
  /** What each app opens its own spreadsheet with. */
  session: GoogleSession | null;
  /** The account used last on this device, also while signed out. */
  lastEmail: string | null;
  signIn: () => void;
  signOut: () => void;
}

/** Owns the Google session. */
export const useGoogleAccount = (): GoogleAccount => {
  const [session, setSession] = useState<GoogleSession | null>(() => auth?.restore() ?? null);
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);

  useEffect(() => auth?.preload(), []);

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
      .then((s) => (setSession(s), setError(undefined)))
      .catch((e: Error) => setError(e))
      .finally(() => setBusy(false));
  }, []);

  const signOut = useCallback(() => {
    if (session) {
      forgetFitOnDevice(session.user.email);
      forgetSettingsOnDevice(session.user.email);
    }
    auth?.signOut(session);
    // Waiting ticket photos belong to the signed-in person; don't leave them behind.
    void clearPendingScansOnDevice().catch(() => undefined);
    setSession(null);
  }, [session]);

  let state: AccountState;
  if (!auth) state = { status: 'unavailable' };
  else if (busy) state = { status: 'connecting' };
  else if (session) state = { status: 'signed-in', user: session.user, expired };
  else state = { status: 'signed-out', lastEmail: auth.lastEmail(), error };

  return { state, session, lastEmail: auth?.lastEmail() ?? null, signIn, signOut };
};
