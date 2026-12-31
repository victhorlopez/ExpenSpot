import { Avatar, Button, ErrorText, Text } from '@kit';
import type { GoogleAccount } from '../../../../bootstrap/useGoogleAccount';

/** Sign in with Google, or show the account and its spreadsheet. */
export const AccountButton = ({ account, sheetUrl }: { account: GoogleAccount; sheetUrl?: string }) => {
  const { state, signIn, signOut } = account;
  switch (state.status) {
    case 'unavailable':
      // Local-only build. In dev, say why there is no sign-in button.
      return import.meta.env.DEV ? (
        <Text muted small title="Set VITE_GOOGLE_CLIENT_ID in .env.local and restart npm run dev">
          Google sign-in not configured
        </Text>
      ) : null;
    case 'connecting':
      return <Text muted small>Connecting to Google…</Text>;
    case 'signed-out':
      return (
        <div className="account">
          {state.error && <ErrorText title={state.error}>Sign-in failed</ErrorText>}
          <Button variant="outlined" size="sm" onClick={signIn}>
            <Text lines={1}>{state.lastEmail ? `Continue as ${state.lastEmail}` : 'Sign in with Google'}</Text>
          </Button>
        </div>
      );
    case 'signed-in':
      return (
        <div className="account">
          <div className="account-user">
            {state.user.picture && <Avatar src={state.user.picture} />}
            <Text lines={1} title={state.user.email}>{state.user.name}</Text>
          </div>
          <div className="row">
            {sheetUrl && (
              <Button asChild variant="text" size="sm">
                <a href={sheetUrl} target="_blank" rel="noreferrer">Open sheet</a>
              </Button>
            )}
            {state.expired ? (
              <Button variant="tonal" size="sm" onClick={signIn}>Reconnect</Button>
            ) : (
              <Button variant="text" size="sm" onClick={signOut}>Sign out</Button>
            )}
          </div>
        </div>
      );
  }
};
