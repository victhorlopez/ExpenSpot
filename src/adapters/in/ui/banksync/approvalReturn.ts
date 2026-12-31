// The bank sends the user back to the app with ?code=…&state=… in the address. It is
// moved to this tab's storage at once, so that a reload cannot send it a second time
// and it survives signing in with Google first.
import type { ApprovalReturn } from '../../../../application/ports/in';

const KEY = 'expenspot:bank-approval:return';

/** Call before the app starts. */
export const captureApprovalReturn = (): void => {
  const q = new URLSearchParams(location.search);
  const state = q.get('state');
  const code = q.get('code') ?? undefined;
  const error = q.get('error_description') ?? q.get('error') ?? undefined;
  if (!state || !(code || error)) return;
  sessionStorage.setItem(KEY, JSON.stringify({ state, code, error } satisfies ApprovalReturn));
  for (const name of ['state', 'code', 'error', 'error_description']) q.delete(name);
  history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}#/accounts`);
};

export const hasApprovalReturn = (): boolean => sessionStorage.getItem(KEY) !== null;

/** Returns it once: a code can only be used one time. */
export const takeApprovalReturn = (): ApprovalReturn | undefined => {
  const saved = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return saved ? (JSON.parse(saved) as ApprovalReturn) : undefined;
};

/** Where the bank sends the user back to: must be registered with Enable Banking exactly like this. */
export const approvalRedirectUrl = (): string => `${location.origin}${import.meta.env.BASE_URL}`;
