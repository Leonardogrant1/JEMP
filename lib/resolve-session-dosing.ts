import { supabase } from '@/services/supabase/client';

// POST /api/sessions/:id/resolve-dosing — Muster aus lib/fetch-swap-alternatives.ts.
// Der Server hebt die Regel-Dosierung einer noch nicht gestarteten Session auf
// den aktuellen Log-Stand (Stufen-Rampe). Reine Verbesserung: scheitert der
// Aufruf (offline, Timeout, alter Server), bleibt die gespeicherte Dosierung.

const TIMEOUT_MS = 2500;
// Die Stufe ändert sich nur mit einem Session-Abschluss — einmal pro Session
// in kurzer Zeit reicht, Refetches sollen den Server nicht jedes Mal fragen.
const THROTTLE_MS = 10 * 60 * 1000;
const lastResolvedAt = new Map<string, number>();

export async function resolveSessionDosing(sessionId: string): Promise<void> {
    const last = lastResolvedAt.get(sessionId);
    if (last !== undefined && Date.now() - last < THROTTLE_MS) return;

    const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
    if (!backendUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const res = await fetch(`${backendUrl}/api/sessions/${sessionId}/resolve-dosing`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
            signal: controller.signal,
        });
        if (res.ok) lastResolvedAt.set(sessionId, Date.now());
    } catch {
        // bewusst still — siehe oben
    } finally {
        clearTimeout(timer);
    }
}
