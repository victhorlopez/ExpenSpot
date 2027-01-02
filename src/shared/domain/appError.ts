export type ErrorParams = Readonly<Record<string, string | number>>;

/** Puts the values into a text's `{name}` marks. */
export const fillIn = (text: string, params: ErrorParams): string =>
  text.replace(/\{(\w+)\}/g, (mark, name: string) => String(params[name] ?? mark));

/**
 * An error the user may see. Each app has its own kind with its own codes; the UI
 * translates them by code (see ui/i18n). The message is in English, for logs and tests.
 * Errors that only a programming mistake can cause stay plain Errors.
 */
export abstract class AppError extends Error {
  constructor(
    readonly code: string,
    englishText: string,
    readonly params: ErrorParams = {},
  ) {
    super(fillIn(englishText, params));
    this.name = 'AppError';
  }
}

/** The problems both apps can have, such as with signing in and with the spreadsheet; `{name}` marks a value to fill in. */
export const SHARED_ERROR_TEXT = {
  dateInvalid: 'Invalid date: {date}',
  sessionExpired: 'Your Google session expired. Sign in again to keep saving.',
  googleSignInLoad: 'Could not load Google sign-in. Check your connection or ad blocker.',
  googleSignInCancelled: 'Sign-in was cancelled.',
  googleProfile: 'Could not read your Google profile ({status}).',
  googleApi: 'Google API error {status}: {reason}',
  appsScriptApi: 'Apps Script API error {status}: {reason}',
  fileNewer: 'This spreadsheet was saved by a newer version of MyAppSpot. Reload this page to get that version. Until then nothing is saved to it.',
  moveIncomplete: 'Your data did not arrive complete in its new spreadsheet, so it is not used yet. Nothing was deleted: try again.',
};

export type SharedErrorCode = keyof typeof SHARED_ERROR_TEXT;

export class SharedError extends AppError {
  constructor(code: SharedErrorCode, params?: ErrorParams) {
    super(code, SHARED_ERROR_TEXT[code], params);
  }
}
