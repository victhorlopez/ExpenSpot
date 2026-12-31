/**
 * Every problem a user can run into, with its English text. The UI translates
 * errors by code (see adapters/in/ui/i18n); `{name}` marks a value to fill in.
 * Errors that only a programming mistake can cause stay plain Errors.
 */
export const ERROR_TEXT = {
  /** Text that came from somewhere else and has no translation. */
  external: '{reason}',

  categoryNameRequired: 'Category name is required',
  categoryNameTaken: 'A category named "{name}" already exists',
  categoryFixed: 'Uncategorized cannot be changed',
  categoryBuiltInType: 'The type of a built-in category cannot be changed',
  categoryBuiltInDelete: 'Built-in categories cannot be deleted',
  categorySameTarget: 'Choose another category to move the transactions to',
  categoryUnknown: 'Unknown category: {id}',
  productCategoryUnknown: 'Unknown product category: {id}',
  budgetSpendOnly: 'Only spending categories can have a budget',
  budgetDeleteFirst: 'Only spending categories can have a budget. Delete its budget first.',
  budgetCategory: 'Choose a category',
  budgetLimit: 'The limit must be more than zero',
  budgetWarnAt: 'Warn threshold must be between 1% and 100%',
  rulePattern: 'The rule needs some text to match',
  ruleRegex: 'Invalid regular expression: {reason}',

  accountNameRequired: 'Account name is required',
  accountNameTaken: 'An account named "{name}" already exists',
  accountTypeTaken: 'You already have a {bank} {type} account',
  accountLocked: 'The bank and connection cannot be changed once the account has transactions',
  accountPulled: 'An account with bank transactions cannot be deleted: a later pull would import them again',
  accountSameTarget: 'Choose another account to move the transactions to',
  accountUnknown: 'Unknown account: {id}',
  accountNotManual: 'Only transactions added by hand can change account',

  amountZero: 'The amount cannot be zero',
  bankDateAmount: "The date and amount of a bank transaction are the bank's and cannot be changed",
  expenseNotFound: 'Expense not found: {id}',
  dateInvalid: 'Invalid date: {date}',
  descriptionRequired: 'Description is required',

  scanQueueFull: '{max} photos are already waiting. Read or delete some before saving another.',
  bookingUnavailable: 'That bank booking is not available to link any more.',
  ticketLinked: 'This ticket is already linked to a bank booking.',
  ticketNotLinked: 'This ticket is not linked to a bank booking.',
  bookingWithoutLines: 'This booking has no ticket lines.',
  receiptLineNotFound: 'Receipt line not found: {id}',
  photoPrepare: 'Could not prepare the photo',

  scanSignIn: 'Sign in with Google to read tickets.',
  scanNotSetUp: 'Ticket reading is not set up in this build.',
  offline: 'You are offline.',
  geminiSilent: 'Gemini did not answer.',
  geminiUnreachable: 'Could not reach Gemini.',
  geminiQuota: 'The free Gemini quota is used up for now.',
  geminiRefused: 'Gemini refused the request: {reason}',
  geminiNoAnswer: 'Gemini returned no answer for this photo.',
  geminiRelayDenied:
    'Google refused to run the ticket reader. It only works for the Google account that set up the ExpenSpot relay; if that is you, sign out and in again to grant the permission.',
  geminiRelayFailed: 'Gemini relay failed: {reason}',
  geminiRelayEmpty: 'Gemini relay returned nothing.',

  pullRunning: 'A pull is already running.',
  tanCancelled: 'TAN cancelled.',
  approvalNeeded: 'The approval for {bank} has expired or was withdrawn. Connect it again.',
  approvalCancelled: 'The bank was not connected: {reason}',
  approvalUnexpected: 'This approval was not started here, or was already used. Connect the bank again.',
  approvalOtherAccount: 'The approval does not include the account that "{name}" was linked to. Connect again and allow access to it.',
  bankAccountTaken: 'That bank account is already linked to "{name}"',
  enableBankingNotSetUp: 'Enable Banking is not set up. See the README.',
  enableBankingNoAccounts: 'The Enable Banking application has no linked accounts. Link your bank account to it on enablebanking.com first.',
  enableBankingRateLimit: 'The bank is limiting requests. Try again later.',
  enableBankingFailed: 'Enable Banking request failed ({status}): {reason}',
  enableBankingRelayDenied:
    'Google refused to run the Enable Banking relay. It only works for the Google account that set it up; if that is you, sign out and in again.',
  enableBankingRelayFailed: 'Enable Banking relay failed: {reason}',
  comdirectNoSession: 'comdirect returned no session.',
  comdirectNoTan: 'comdirect did not start a TAN challenge.',
  comdirectNoAccount: 'No {type} account found on this comdirect login.',
  comdirectLoginRejected:
    "comdirect rejected the login ({status} {reason}). Check Zugangsnummer and PIN, and client_id / client_secret (typed, or COMDIRECT_CLIENT_ID / COMDIRECT_CLIENT_SECRET in the relay's Script Properties).",
  comdirectLoginFailed: 'comdirect login failed ({status}): {reason}',
  comdirectRateLimit: 'comdirect is rate-limiting requests. Try again in a few minutes.',
  comdirectRequestFailed: 'comdirect request failed ({status} on {path}): {reason}',
  comdirectRelayDenied:
    'Google refused to run the comdirect relay. Sign out and in again to grant the new permission, and check the script is deployed as an API executable in the same Cloud project.',
  comdirectRelayFailed: 'comdirect relay failed: {reason}',
  comdirectRelayEmpty: 'comdirect relay returned nothing.',

  routineEmpty: 'Add at least one workout',
  workoutNameRequired: 'Every workout needs a name',
  weightInvalid: 'Enter a weight between 20 and 300 kg',
  bodyFatInvalid: 'Enter a body fat between 0 and 80%',
  heightInvalid: 'Enter a height between 80 and 250 cm',
  weighInFile: 'This is not a weight file from Zepp Life. In its export, choose the CSV file in the BODY folder.',
  zeppNotSetUp: 'Zepp Life is not set up. Add ZEPP_USER_ID and ZEPP_APP_TOKEN to the script properties of your relay (see the README).',
  zeppToken: 'Zepp Life no longer accepts the token. Copy a new one into ZEPP_APP_TOKEN in the script properties of your relay (see the README).',
  zeppFailed: 'Zepp Life did not answer as expected ({status}): {reason}',
  zeppRelayDenied:
    'Google refused to run the relay. It only works for the Google account that set it up; if that is you, sign out and in again.',
  zeppRelayFailed: 'Zepp Life relay failed: {reason}',

  sessionExpired: 'Your Google session expired. Sign in again to keep saving.',
  googleSignInLoad: 'Could not load Google sign-in. Check your connection or ad blocker.',
  googleSignInCancelled: 'Sign-in was cancelled.',
  googleProfile: 'Could not read your Google profile ({status}).',
  googleApi: 'Google API error {status}: {reason}',
  appsScriptApi: 'Apps Script API error {status}: {reason}',
};

export type ErrorCode = keyof typeof ERROR_TEXT;
export type ErrorParams = Readonly<Record<string, string | number>>;

/** Puts the values into a text's `{name}` marks. */
export const fillIn = (text: string, params: ErrorParams): string =>
  text.replace(/\{(\w+)\}/g, (mark, name: string) => String(params[name] ?? mark));

/** An error the user may see. Its message is in English, for logs and tests. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly params: ErrorParams = {},
  ) {
    super(fillIn(ERROR_TEXT[code], params));
    this.name = 'AppError';
  }
}
