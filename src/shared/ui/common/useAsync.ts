import { useCallback, useEffect, useState, type DependencyList } from 'react';

export type AsyncState<T> =
  | { status: 'loading'; data?: T }
  | { status: 'error'; error: Error; data?: T }
  | { status: 'ready'; data: T };

/**
 * Runs an async loader whenever deps change; keeps the previous data while reloading.
 * Returns the state, a reload function, and one to change the loaded data in place.
 */
export const useAsync = <T,>(load: () => Promise<T>, deps: DependencyList): [AsyncState<T>, () => void, (change: (data: T) => T) => void] => {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ status: 'loading', data: s.data }));
    load().then(
      (data) => live && setState({ status: 'ready', data }),
      (error: unknown) => live && setState((s) => ({ status: 'error', error: error as Error, data: s.data })),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const update = useCallback(
    (change: (data: T) => T) => setState((s) => (s.data === undefined ? s : ({ ...s, data: change(s.data) } as AsyncState<T>))),
    [],
  );
  return [state, reload, update];
};
