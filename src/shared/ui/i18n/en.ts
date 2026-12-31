import { SHARED_ERROR_TEXT } from '../../domain/appError';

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
  errors: SHARED_ERROR_TEXT,
};

export type SharedMessages = typeof en;
