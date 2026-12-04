import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Von Hand getroffene Wahl „Ausführungs-Hinweis offen/zu" — gilt ab dem
// ersten Umschalten für alle Übungen (null = nie umgeschaltet).
type HintPrefsState = {
    manualOpen: boolean | null;
    setManualOpen: (v: boolean) => void;
};

export const useHintPrefsStore = create<HintPrefsState>()(
    persist(
        (set) => ({
            manualOpen: null,
            setManualOpen: (manualOpen) => set({ manualOpen }),
        }),
        { name: 'hint-prefs', storage: createJSONStorage(() => AsyncStorage) },
    ),
);
