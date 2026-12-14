import { useEffect, useRef, useState } from 'react';
import { useFeatureFlag, usePostHog } from 'posthog-react-native';
import { FLAG_TIMEOUT_MS, resolveFlagState, type FlagRaw, type FlagState } from '@/lib/chat-onboarding/flag-state';

// Gemeinsamer Helfer für eingefrorene PostHog-Flags: der erste definierte
// Wert gewinnt und ändert sich pro Mount nicht mehr; ohne Wert nach
// FLAG_TIMEOUT_MS → false. `forced` (Dev-Override) gewinnt sofort.
export function useFrozenFlag(key: string, forced: boolean): FlagState {
    const raw = useFeatureFlag(key);
    const [frozen, setFrozen] = useState<boolean | null>(null);
    const [timedOut, setTimedOut] = useState(false);

    useEffect(() => {
        const id = setTimeout(() => setTimedOut(true), FLAG_TIMEOUT_MS);
        return () => clearTimeout(id);
    }, []);

    const state = resolveFlagState(raw, timedOut ? FLAG_TIMEOUT_MS : 0, forced);

    // Einfrieren per Render-Phase-setState (React-Muster für abgeleiteten State)
    if (frozen === null && state !== 'loading') setFrozen(state);

    return frozen ?? state;
}

// Experiment-Variante (z. B. Onboarding A/B): Flags einmal frisch laden — der
// Cache kann noch die Variante der anonymen ID vor dem Login halten — und erst
// danach lesen. getFeatureFlag sendet die Exposure; nach dem Timeout wird nicht
// mehr gelesen, damit PostHog keine Variante zählt, die der User nicht sieht.
export const EXPERIMENT_FLAG_TIMEOUT_MS = 3000;

export function useFrozenExperimentFlag(key: string, forced: boolean): FlagState {
    const posthog = usePostHog();
    const [raw, setRaw] = useState<FlagRaw>(undefined);
    const [timedOut, setTimedOut] = useState(false);
    const timedOutRef = useRef(false);
    const [frozen, setFrozen] = useState<boolean | null>(null);

    useEffect(() => {
        const id = setTimeout(() => {
            timedOutRef.current = true;
            setTimedOut(true);
        }, EXPERIMENT_FLAG_TIMEOUT_MS);
        return () => clearTimeout(id);
    }, []);

    useEffect(() => {
        if (forced || !posthog) return;
        let live = true;
        posthog.reloadFeatureFlagsAsync()
            .then(() => {
                if (!live || timedOutRef.current) return;
                setRaw(posthog.getFeatureFlag(key) ?? false);
            })
            .catch(() => {});
        return () => { live = false; };
    }, [posthog, key, forced]);

    const state = resolveFlagState(raw, timedOut ? FLAG_TIMEOUT_MS : 0, forced);
    if (frozen === null && state !== 'loading') setFrozen(state);
    return frozen ?? state;
}
