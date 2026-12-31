import { useAsync } from '../../shared/ui/common/useAsync';
import { useServices } from './ServicesContext';
import { useFitSync } from './useFitSync';

/** The routine and what was done. */
export const useTraining = () => {
  const { training } = useServices();
  const [state, reload] = useAsync(async () => {
    const [routine, sessions] = await Promise.all([training.routine(), training.sessions()]);
    return { routine, sessions, active: training.active() };
  }, [training]);
  useFitSync(reload);
  return [state, reload] as const;
};
