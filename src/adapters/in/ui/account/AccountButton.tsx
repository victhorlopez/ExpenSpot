import { Button } from '@kit';
import type { GoogleAccount } from '../../../../bootstrap/useGoogleAccount';

/** Top-bar control: sign in with Google, or show the account and its spreadsheet. */
export const AccountButton = ({ account, sheetUrl }: { account: GoogleAccount; sheetUrl?: string }) => {
  const { state, signIn, signOut } = account;
  switch (state.status) {
    case 'unavailable':
      // Local-only build. In dev, say why there is no sign-in button.
      return import.meta.env.DEV ? (
        <span className="account-status" title="Set VITE_GOOGLE_CLIENT_ID in .env.local and restart npm run dev">
          Google sign-in not configured
        </span>
      ) : null;
    case 'connecting':
      return <span className="account-status">Connecting to Google…</span>;
    case 'signed-out':
      return (
        <div className="account">
          {state.error && <span className="account-error" title={state.error}>Sign-in failed</span>}
          <Button variant="outlined" size="sm" onClick={signIn}>
            {state.lastEmail ? `Continue as ${state.lastEmail}` : 'Sign in with Google'}
          </Button>
        </div>
      );
    case 'signed-in':
      return (
        <div className="account">
          {state.user.picture && <img className="avatar" src={state.user.picture} alt="" referrerPolicy="no-referrer" />}
          <span className="account-status" title={state.user.email}>{state.user.name}</span>
          {sheetUrl && (
            <a className="account-link" href={sheetUrl} target="_blank" rel="noreferrer">Open sheet</a>
          )}
          {state.expired ? (
            <Button variant="tonal" size="sm" onClick={signIn}>Reconnect</Button>
          ) : (
            <Button variant="text" size="sm" onClick={signOut}>Sign out</Button>
          )}
        </div>
      );
  }
};
