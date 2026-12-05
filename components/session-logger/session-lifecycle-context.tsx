import { useSessionLifecycle } from '@/components/session-logger/use-session-lifecycle';
import { createContext, useContext, type ReactNode } from 'react';

type Lifecycle = ReturnType<typeof useSessionLifecycle>;

const LifecycleContext = createContext<Lifecycle | null>(null);

/** EINE Lifecycle-Instanz pro Screen — der Hook hält Refs für den Status-Sync. */
export function SessionLifecycleProvider({ children }: { children: ReactNode }) {
    const lifecycle = useSessionLifecycle();
    return <LifecycleContext.Provider value={lifecycle}>{children}</LifecycleContext.Provider>;
}

export function useLifecycle(): Lifecycle {
    const ctx = useContext(LifecycleContext);
    if (!ctx) throw new Error('useLifecycle must be used within SessionLifecycleProvider');
    return ctx;
}
