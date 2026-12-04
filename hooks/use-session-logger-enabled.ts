// Weiche zwischen altem Active-Session-Screen und dem neuen Session-Logger.
// Vorerst eine Konstante, damit der neue Screen lokal sofort erscheint; die
// PostHog-Abfrage (Flag `new-active-session`) kommt genau hier dazu.
// VOR EINEM RELEASE: Flag anbinden oder auf false stellen.
export const SESSION_LOGGER_ENABLED = true;

export function useSessionLoggerEnabled(): boolean {
    return SESSION_LOGGER_ENABLED;
}
