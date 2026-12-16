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
        {
            name: 'block-intro',
            storage: createJSONStorage(() => AsyncStorage),
            // v1 (16.12.): Plyo-Block heißt Power und enthält Cleans/Swings — die
            // neue Einführung soll jeder einmal sehen, auch wer die alte schon kannte.
            version: 1,
            migrate: (persisted, version) => {
                const state = (persisted ?? {}) as Pick<BlockIntroState, 'seen'>;
                if (version < 1) {
                    const { plyo_lower: _lower, plyo_upper: _upper, ...seen } = state.seen ?? {};
                    return { ...state, seen };
                }
                return state;
            },
        },
    ),
);
