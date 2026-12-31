import { describe, expect, it } from 'vitest';
import { APPS } from './apps';
import { appSetting, appsOn, languageOf, languageSetting, withSetting, type Setting } from './settings';

const ids = (settings: Setting[]) => appsOn(settings).map((a) => a.id);

describe('settings', () => {
  it('has every app on until it is turned off', () => {
    expect(ids([])).toEqual(APPS.map((a) => a.id));
    expect(ids([appSetting('fit', false)])).toEqual(['expenses']);
    expect(ids(withSetting([appSetting('fit', false)], appSetting('fit', true)))).toEqual(['expenses', 'fit']);
  });

  it('never leaves the user without apps', () => {
    expect(ids(APPS.map((a) => appSetting(a.id, false)))).toEqual(APPS.map((a) => a.id));
  });

  it('only takes languages it knows', () => {
    expect(languageOf([languageSetting('ca')])).toBe('ca');
    expect(languageOf([{ id: 'language', value: 'xx' }])).toBeUndefined();
    expect(languageOf([])).toBeUndefined();
  });
});
