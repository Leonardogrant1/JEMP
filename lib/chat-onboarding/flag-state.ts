// Reine Entscheidungslogik für das Chat-Onboarding-Flag (ohne React, testbar).
export const FLAG_TIMEOUT_MS = 1500;

export type FlagRaw = boolean | string | undefined;
export type FlagState = boolean | 'loading';

// Env-Override gewinnt sofort; sonst gewinnt der erste definierte Wert,
// ohne Wert nach Timeout → false (klassisches Onboarding).
export function resolveFlagState(raw: FlagRaw, elapsedMs: number, forced: boolean): FlagState {
    if (forced) return true;
    if (raw !== undefined) return raw === true || (typeof raw === 'string' && raw !== '' && raw !== 'false' && raw !== 'control');
    if (elapsedMs >= FLAG_TIMEOUT_MS) return false;
    return 'loading';
}
