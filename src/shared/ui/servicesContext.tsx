import { createContext, useContext, type ReactNode } from 'react';

/** Makes the provider and the hook with which one app's pages reach its use cases. */
export const createServicesContext = <T,>() => {
  const Ctx = createContext<T | null>(null);
  const ServicesProvider = ({ services, children }: { services: T; children: ReactNode }) => (
    <Ctx.Provider value={services}>{children}</Ctx.Provider>
  );
  const useServices = (): T => {
    const s = useContext(Ctx);
    if (!s) throw new Error('ServicesProvider missing');
    return s;
  };
  return { ServicesProvider, useServices };
};
