import { useEffect, useState } from 'react';
import { useFeatureFlag } from 'posthog-react-native';
import { FLAG_TIMEOUT_MS, resolveFlagState, type FlagState } from '@/lib/chat-onboarding/flag-state';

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
