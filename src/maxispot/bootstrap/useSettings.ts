import { useCallback, useEffect, useMemo, useState } from 'react';
import { DeviceCopyStore, forgetDeviceCopy } from '../../shared/adapters/local/DeviceCopyStore';
import type { RecordStore } from '../../shared/application/ports';
import { useLanguage } from '../../shared/ui/i18n/LanguageContext';
import type { Language } from '../../shared/ui/i18n/i18n';
import type { AppId, SpotApp } from '../domain/apps';
import { appsOn, appSetting, languageOf, languageSetting, withSetting, type Setting } from '../domain/settings';
import { LOCAL_PROFILE } from './files';

const deviceKey = (owner: string) => `expenspot:settings:${owner}`;

/** Signing out leaves nothing behind, except what never reached the spreadsheet. */
export const forgetSettingsOnDevice = (email: string): void => forgetDeviceCopy(deviceKey(email));

export interface Settings {
  /** Undefined for a moment, while this device's copy is read. */
  apps?: readonly SpotApp[];
  turnApp: (id: AppId, on: boolean) => void;
  chooseLanguage: (language: Language) => void;
  /** Whether something was not sent to the spreadsheet yet. */
  waiting: boolean;
}

/** The settings of the person using the app: from this device at once, then together with their spreadsheet's. */
export const useSettings = (email: string | null, remote?: RecordStore<Setting>): Settings => {
  const store = useMemo(() => new DeviceCopyStore<Setting>(deviceKey(email ?? LOCAL_PROFILE), remote), [email, remote]);
  const [settings, setSettings] = useState<readonly Setting[]>();
  const [waiting, setWaiting] = useState(false);
  const { language, chosen, setLanguage } = useLanguage();

  const save = useCallback(
    (setting: Setting) => {
      setSettings((now) => withSetting(now ?? [], setting));
      setWaiting(true);
      void store.save(setting).then(() => setWaiting(store.waiting() > 0));
    },
    [store],
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      await store.sync(); // sends what was changed without a connection
      const list = await store.list();
      if (cancelled) return;
      setSettings(list);
      setWaiting(store.waiting() > 0);
      const saved = languageOf(list);
      if (saved) setLanguage(saved);
      // Chosen on this device before there were settings.
      else if (remote && chosen) save(languageSetting(language));
    };
    void load();
    window.addEventListener('online', load);
    return () => {
      cancelled = true;
      window.removeEventListener('online', load);
    };
    // Only when the settings come from somewhere else: later choices go through save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  return {
    apps: useMemo(() => settings && appsOn(settings), [settings]),
    turnApp: useCallback((id, on) => save(appSetting(id, on)), [save]),
    chooseLanguage: useCallback((next) => (setLanguage(next), save(languageSetting(next))), [save, setLanguage]),
    waiting,
  };
};
