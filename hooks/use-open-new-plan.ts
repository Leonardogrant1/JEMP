import { useRef } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useChatPlanEnabled } from '@/hooks/use-chat-plan-enabled';
import { decidePlanEntry, planChatRoute } from '@/lib/plan-chat/entry';
import { hasCompletePlanSettings } from '@/lib/plan-settings-complete';
import { startPlanGeneration } from '@/lib/start-plan-generation';
import { useCurrentUser } from '@/providers/current-user-provider';
import { useSuperwallFunctions } from '@/services/purchases/superwall/useSuperwall';
import { ensureInjuryGate } from '@/stores/injury-gate-store';
import { useToastStore } from '@/stores/toast-store';

// Zentraler Einstieg „Plan erstellen/neu erstellen". Flag an → Plan-Chat bzw.
// Direktstart; Flag aus/loading → bisheriges Verhalten (Wizard / /new-plan).
// Rest-Gate (ensureInjuryGate) läuft immer VOR der Paywall.
export function useOpenNewPlan(): (opts: { hasPlan: boolean }) => Promise<void> {
    const { t } = useTranslation();
    const router = useRouter();
    const { profile } = useCurrentUser();
    const { openWithPlacement } = useSuperwallFunctions();
    const chatEnabled = useChatPlanEnabled();
    const decidingRef = useRef(false);

    // Rest-Gate → Paywall → `action`. Fail-closed: ensureInjuryGate wirft statt
    // stillschweigend „kein Gate nötig" anzunehmen → Toast statt unhandled rejection.
    async function gateAndRun(action: () => void) {
        const trigger = () => openWithPlacement('generate_plan', action);
        let gatePassed: boolean;
        try {
            gatePassed = await ensureInjuryGate(router, trigger);
        } catch {
            useToastStore.getState().show(t('ui.plan_generate_start_error'));
            return;
        }
        if (!gatePassed) return;
        trigger();
    }

    const startDirect = () => {
        startPlanGeneration().catch(() => {
            useToastStore.getState().show(t('ui.plan_generate_start_error'));
        });
    };

    const openClassicWizard = () => gateAndRun(() => router.push('/generate-plan'));

    return async function openNewPlan({ hasPlan }) {
        if (decidingRef.current) return;
        decidingRef.current = true;
        try {
            if (chatEnabled === true) {
                // Ohne Profil ist nichts vollständig → Chat fragt alles ab.
                const complete = profile ? await hasCompletePlanSettings(profile) : false;
                const entry = decidePlanEntry({ complete, hasPlan });
                if (entry === 'start') await gateAndRun(startDirect);
                else await gateAndRun(() => router.push(planChatRoute(entry)));
                return;
            }
            // Flag aus oder noch 'loading' → alter Pfad unverändert.
            if (!profile) { await openClassicWizard(); return; }
            const complete = await hasCompletePlanSettings(profile);
            if (!complete) { await openClassicWizard(); return; }
            if (hasPlan) { router.push('/new-plan'); return; }
            await gateAndRun(startDirect);
        } finally {
            decidingRef.current = false;
        }
    };
}
