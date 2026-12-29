import { createContext, useContext, type ReactNode } from 'react';
import { invoke } from '@/lib/transport';

export interface AppOutletServices {
  invoke: typeof invoke;
  navigate: (to: string | number, options?: { replace?: boolean; state?: unknown }) => void;
  openCommandPalette: (seedQuery?: string) => void;
}

const AppOutletContext = createContext<AppOutletServices | null>(null);

export interface AppOutletContextProviderProps {
  value: AppOutletServices;
  children: ReactNode;
}

export function AppOutletContextProvider({ value, children }: AppOutletContextProviderProps) {
  return <AppOutletContext.Provider value={value}>{children}</AppOutletContext.Provider>;
}

export function useAppOutletContext(): AppOutletServices | null {
  return useContext(AppOutletContext);
}

export function useRequiredAppOutletContext(): AppOutletServices {
  const services = useAppOutletContext();
  if (!services) {
    throw new Error(
      'App services are required. Mount AppOutletContextProvider, or use the optional capability accessor in a read-only preview.',
    );
  }
  return services;
}
