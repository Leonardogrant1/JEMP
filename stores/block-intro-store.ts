import type { BlockIntroKey } from '@/lib/block-intro';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Welche Block-Einführungen dieses Gerät schon gezeigt hat — jede genau einmal.
type BlockIntroState = {
    seen: Partial<Record<BlockIntroKey, true>>;
    markSeen: (key: BlockIntroKey) => void;
    /** DEV: alle Einführungen wieder zeigen */
    reset: () => void;
};

export const useBlockIntroStore = create<BlockIntroState>()(
    persist(
        (set) => ({
            seen: {},
            markSeen: (key) => set(state => ({ seen: { ...state.seen, [key]: true } })),
            reset: () => set({ seen: {} }),
        }),
        { name: 'block-intro', storage: createJSONStorage(() => AsyncStorage) },
    ),
);
