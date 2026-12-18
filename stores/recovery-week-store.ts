import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Erholungswoche (v3, Woche 4): der Einmal-Hinweis erscheint je Plan-Woche genau
// einmal — Schlüssel `${planId}:${Montag der Woche}`. hydrated wird nicht
// gespeichert: bis AsyncStorage gelesen ist, bleibt der Hinweis aus.
type RecoveryWeekStore = {
    seen: Record<string, true>;
    hydrated: boolean;
    markSeen: (key: string) => void;
};

export const useRecoveryWeekStore = create<RecoveryWeekStore>()(
    persist(
        (set) => ({
            seen: {},
            hydrated: false,
            markSeen: (key) => set(state => ({ seen: { ...state.seen, [key]: true } })),
        }),
        {
            name: 'recovery-week-store',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (s) => ({ seen: s.seen }),
            onRehydrateStorage: () => () => useRecoveryWeekStore.setState({ hydrated: true }),
        },
    ),
);
