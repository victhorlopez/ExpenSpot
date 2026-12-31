import { useEffect } from 'react';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';

/** Sends what was saved without a connection as soon as there is one. */
export const useTrainingSync = (onSent?: () => void): void => {
  const { training } = useServices();
  useEffect(() => {
    const send = () => {
      if (training.waiting()) void training.sync().then(onSent);
    };
    send();
    window.addEventListener('online', send);
    return () => window.removeEventListener('online', send);
  }, [training, onSent]);
};

/** The routine and what was done. */
export const useTraining = () => {
  const { training } = useServices();
  const [state, reload] = useAsync(async () => {
    const [routine, sessions] = await Promise.all([training.routine(), training.sessions()]);
    return { routine, sessions, active: training.active(), waiting: training.waiting() };
  }, [training]);
  useTrainingSync(reload);
  return [state, reload] as const;
};
