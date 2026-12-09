import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Einmal-Hinweis „Hier kannst du deine Stats teilen" im Fortschritt-Tab.
// hydrated wird nicht gespeichert: bis AsyncStorage gelesen ist, bleibt der
// Hinweis aus, sonst blitzt er bei jedem Start kurz auf.
type ShareHintStore = {
    progressHintSeen: boolean;
    hydrated: boolean;
    setProgressHintSeen: () => void;
};

export const useShareHintStore = create<ShareHintStore>()(
    persist(
        (set) => ({
            progressHintSeen: false,
            hydrated: false,
            setProgressHintSeen: () => set({ progressHintSeen: true }),
        }),
        {
            name: 'share-hint-store',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (s) => ({ progressHintSeen: s.progressHintSeen }),
            onRehydrateStorage: () => () => useShareHintStore.setState({ hydrated: true }),
        },
    ),
);
