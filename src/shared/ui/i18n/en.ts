import { SHARED_ERROR_TEXT } from '../../domain/appError';
import type { ProblemKind } from '../../domain/schema';

/**
 * The English texts both apps use. They also define what every other language must provide:
 * a missing or misnamed text there is a type error.
 */
export const en = {
  common: {
    loading: 'Loading…',
    close: 'Close',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving…',
    delete: 'Delete',
    deleting: 'Deleting…',
    choose: 'Choose…',
    date: 'Date',
    cannotUndo: 'This cannot be undone.',
  },
  shell: {
    language: 'Language',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    otherApps: 'Other apps',
    settings: 'Settings',
    back: 'Back',
    apps: 'Apps',
    appsHelp: 'An app you turn off is hidden and its spreadsheet is not opened. Its data stays, and you can turn it back on.',
    oneApp: 'At least one app stays on.',
    settingsWaiting: 'Saved on this device. They reach your other devices once you are online and signed in.',
    openFailed: 'Could not open your data.',
    reload: 'Reload',
    tryAgain: 'Try again',
    settingsFailed: 'Could not open your settings in Google Drive, so this device’s are used.',
  },
  account: {
    connecting: 'Connecting to Google…',
    signInFailed: 'Sign-in failed',
    signIn: 'Sign in',
    signInGoogle: 'Sign in with Google',
    continueAs: (email: string) => `Continue as ${email}`,
    openSheet: 'Open sheet',
    reconnect: 'Reconnect',
    signOut: 'Sign out',
    demoTitle: "You're viewing sample data.",
    demoText: 'Sign in with Google to use your own data.',
  },
  rows: {
    title: (count: number) => (count === 1 ? '1 row of your spreadsheet could not be read.' : `${count} rows of your spreadsheet could not be read.`),
    text: (count: number): string => (count === 1 ? 'It is left out here, and stays in the spreadsheet as it is.' : 'They are left out here, and stay in the spreadsheet as they are.'),
    show: 'Show details',
    hide: 'Hide details',
    where: (tab: string, row: number) => `${tab}, row ${row}:`,
    why: {
      missing: (column: string) => `${column} is empty`,
      number: (column: string) => `${column} is not a number`,
      date: (column: string) => `${column} is not a date`,
      option: (column: string) => `${column} has a value the app does not know`,
      list: (column: string) => `${column} is not a valid list`,
      repeatedId: (column: string) => `a later row has the same ${column}`,
    } satisfies Record<ProblemKind, (column: string) => string>,
    more: (count: number) => `And ${count} more.`,
    fix: 'Correct this in the spreadsheet, then reload this page.',
  },
  errors: SHARED_ERROR_TEXT,
};

export type SharedMessages = typeof en;
