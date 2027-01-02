// What the user chose for MyAppSpot as a whole. Pure.
import { isLanguage, type Language } from '../../shared/ui/i18n/i18n';
import { APPS, type AppId, type SpotApp } from './apps';

/** One row in the Settings tab: people's data, so never rename the ids. */
export interface Setting {
  /** "language", or "app:" and the app's id. */
  readonly id: string;
  readonly value: string | boolean;
}

const LANGUAGE = 'language';
const appKey = (id: AppId) => `app:${id}`;

export const languageSetting = (language: Language): Setting => ({ id: LANGUAGE, value: language });
export const appSetting = (id: AppId, on: boolean): Setting => ({ id: appKey(id), value: on });

export const languageOf = (settings: readonly Setting[]): Language | undefined => {
  const value = settings.find((s) => s.id === LANGUAGE)?.value;
  return isLanguage(value) ? value : undefined;
};

/** Apps are on until they are turned off, new ones too. Never none: with all of them off, all are on. */
export const appsOn = (settings: readonly Setting[]): readonly SpotApp[] => {
  const on = APPS.filter((app) => settings.find((s) => s.id === appKey(app.id))?.value !== false);
  return on.length ? on : APPS;
};

export const withSetting = (settings: readonly Setting[], changed: Setting): Setting[] => [
  ...settings.filter((s) => s.id !== changed.id),
  changed,
];
