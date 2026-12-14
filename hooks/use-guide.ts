import { guideEligible, type GuideId } from '@/lib/spotlight-guide';
import { useCurrentUser } from '@/providers/current-user-provider';
import { useGuideStore } from '@/stores/guide-store';
import { useEffect, useState } from 'react';

const SHOW_DELAY_MS = 900;

/**
 * Sichtbarkeit einer Erst-Erklärung: einmal pro User, erst wenn der Screen
 * bereit ist (Layout steht, Spotlight misst Positionen) und die Zielgruppe
 * feststeht. `done` markiert sie als gesehen — sie verschwindet damit.
 */
export function useGuide(guide: GuideId, a: { ready: boolean; focused: boolean; audience: boolean | null }) {
    const { profile } = useCurrentUser();
    const userId = profile?.id;
    const hydrated = useGuideStore((s) => s.hydrated);
    const seen = useGuideStore((s) => (userId ? !!s.seen[guide]?.[userId] : true));
    const eligible = hydrated && !!userId && guideEligible({ seen, ...a });

    // Kurz warten, bis Layout und Einblend-Animationen stehen
    const [delayPassed, setDelayPassed] = useState(false);
    useEffect(() => {
        if (!eligible || delayPassed) return;
        const id = setTimeout(() => setDelayPassed(true), SHOW_DELAY_MS);
        return () => clearTimeout(id);
    }, [eligible, delayPassed]);

    function done() {
        if (userId) useGuideStore.getState().markSeen(guide, userId);
    }

    return { visible: eligible && delayPassed, eligible, done };
}
