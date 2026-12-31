import { useEffect } from 'react';
import { useServices } from '../ServicesContext';

/** Keeps this device's copy up to date, and sends what was saved without a connection as soon as there is one. */
export const useFitSync = (onSent?: () => void): void => {
  const { fitSync } = useServices();
  useEffect(() => {
    const sync = () => {
      const waited = fitSync.waiting() > 0;
      void fitSync.sync().then(() => waited && onSent?.());
    };
    sync();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [fitSync, onSent]);
};
