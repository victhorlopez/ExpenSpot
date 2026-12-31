import { AppError, type ErrorParams } from '../../shared/domain/appError';

/** Every problem a user of FinanceSpot can run into, with its English text; `{name}` marks a value to fill in. */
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
    'Google refused to run the ticket reader. It only works for the Google account that set up the relay; if that is you, sign out and in again to grant the permission.',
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
};

export type ErrorCode = keyof typeof ERROR_TEXT;

export class ExpenseError extends AppError {
  constructor(
    override readonly code: ErrorCode,
    params?: ErrorParams,
  ) {
    super(code, ERROR_TEXT[code], params);
  }
}
