import { createContext, useContext, type ReactNode } from 'react';
import type { AppServices } from '../../../bootstrap/container';

const Ctx = createContext<AppServices | null>(null);

export const ServicesProvider = ({ services, children }: { services: AppServices; children: ReactNode }) => (
  <Ctx.Provider value={services}>{children}</Ctx.Provider>
);

export const useServices = (): AppServices => {
  const s = useContext(Ctx);
  if (!s) throw new Error('ServicesProvider missing');
  return s;
};
