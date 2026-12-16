import { supabase } from '@/services/supabase/client';
import { usePlanGenerationStore } from '@/stores/plan-generation-store';

// Startet die Backend-Plan-Generierung auf Basis der bereits gespeicherten
// Profil-Einstellungen und abonniert den Job-Status für den Live-Fortschritt
export async function startPlanGeneration() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('No auth session');

    const store = usePlanGenerationStore.getState();
    // Ab hier zählt die Mindestdauer, und die Lade-Ansicht steht sofort
    // (nur diese App-Sitzung; Task 24)
    store.markStarted();
    store.subscribe(session.user.id);

    const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
    let res: Response;
    try {
        res = await fetch(`${backendUrl}/api/plan-generation/start`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
        });
    } catch (err) {
        store.startFailed();
        throw err;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
        store.startFailed();
        throw new Error(body?.error ?? `HTTP ${res.status}`);
    }
    // v3 ist oft fertig, bevor der Realtime-Channel steht — Job aktiv nachladen
    await store.confirmStarted(typeof body?.job_id === 'string' ? body.job_id : null);
}
