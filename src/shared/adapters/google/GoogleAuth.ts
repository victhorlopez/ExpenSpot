// Browser-only Google sign-in with Google Identity Services (token model).
// No backend: the access token lives in sessionStorage and expires after ~1h,
// after which the user is asked to sign in again (one click, account remembered).
import { SharedError } from '../../domain/appError';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
// drive.file: the app only sees files it created itself, never the rest of the user's Drive.
const SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.file';
const TOKEN_KEY = 'expenspot:google:token';
const HINT_KEY = 'expenspot:google:email';

export interface GoogleUser {
  email: string;
  name: string;
  picture?: string;
}

export interface GoogleSession {
  accessToken: string;
  expiresAt: number;
  user: GoogleUser;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(config: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }): TokenClient;
          revoke(token: string, done?: () => void): void;
        };
      };
    };
  }
}

let gisLoading: Promise<void> | undefined;
const loadGis = (): Promise<void> =>
  (gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisLoading = undefined;
      reject(new SharedError('googleSignInLoad'));
    };
    document.head.appendChild(s);
  }));

export class GoogleAuth {
  /** extraScopes: e.g. script.external_request, needed only when the comdirect relay is configured. */
  constructor(
    private readonly clientId: string,
    private readonly extraScopes: readonly string[] = [],
  ) {}

  /** Call early (e.g. on page load) so the popup opens synchronously on click. */
  preload(): void {
    void loadGis().catch(() => {});
  }

  /** A still-valid session from earlier in this tab, if any. */
  restore(): GoogleSession | null {
    try {
      const s = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as GoogleSession | null;
      return s && s.expiresAt > Date.now() + 60_000 ? s : null;
    } catch {
      return null;
    }
  }

  /** Email of the last account used, so the UI can say "Continue as …". */
  lastEmail(): string | null {
    return localStorage.getItem(HINT_KEY);
  }

  /** Opens Google's popup. Must be called from a click handler. */
  async signIn(): Promise<GoogleSession> {
    await loadGis();
    const token = await new Promise<TokenResponse>((resolve, reject) => {
      const client = window.google!.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: [SCOPES, ...this.extraScopes].join(' '),
        callback: (r) => (r.error ? reject(new Error(r.error_description ?? r.error)) : resolve(r)),
        error_callback: (e) =>
          reject(e.type === 'popup_closed' ? new SharedError('googleSignInCancelled') : new Error(e.message ?? e.type)),
      });
      const hint = this.lastEmail();
      client.requestAccessToken(hint ? { login_hint: hint, prompt: '' } : { prompt: 'consent' });
    });
    const accessToken = token.access_token!;
    const user = await fetchUser(accessToken);
    const session: GoogleSession = {
      accessToken,
      expiresAt: Date.now() + (token.expires_in ?? 3600) * 1000,
      user,
    };
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(session));
    localStorage.setItem(HINT_KEY, user.email);
    return session;
  }

  signOut(session: GoogleSession | null): void {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(HINT_KEY);
    if (session) window.google?.accounts.oauth2.revoke(session.accessToken);
  }
}

const fetchUser = async (accessToken: string): Promise<GoogleUser> => {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new SharedError('googleProfile', { status: res.status });
  const u = (await res.json()) as { email: string; name?: string; picture?: string };
  return { email: u.email, name: u.name ?? u.email, picture: u.picture };
};
