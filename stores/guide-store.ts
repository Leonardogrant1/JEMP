import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GuideId } from '@/lib/spotlight-guide';

// Erst-Erklärungen: pro Guide und User einmal gesehen (auch übersprungen).
// hydrated wird nicht gespeichert: bis AsyncStorage gelesen ist, bleibt jeder
// Guide aus, sonst blitzt er bei jedem Start kurz auf (wie share-hint-store).
type GuideStore = {
    seen: Partial<Record<GuideId, Record<string, true>>>;
    hydrated: boolean;
    markSeen: (guide: GuideId, userId: string) => void;
};

export const useGuideStore = create<GuideStore>()(
    persist(
        (set) => ({
            seen: {},
            hydrated: false,
            markSeen: (guide, userId) => set((s) => ({
                seen: { ...s.seen, [guide]: { ...(s.seen[guide] ?? {}), [userId]: true } },
            })),
        }),
        {
            name: 'guide-store',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (s) => ({ seen: s.seen }),
            onRehydrateStorage: () => () => useGuideStore.setState({ hydrated: true }),
        },
    ),
);
