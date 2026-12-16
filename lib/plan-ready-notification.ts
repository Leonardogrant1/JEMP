// „Plan ist bereit"-Push nur im Hintergrund (Task 24): Ist die App offen,
// zeigt die Lade-Ansicht den fertigen Plan schon selbst — das Banner wäre
// doppelt. Im Hintergrund stellt das Betriebssystem die Nachricht ohnehin dar.
// data.screen === 'plan' deckt alte Worker ab, die noch kein type senden.

export function isPlanReadyNotification(data: Record<string, unknown> | null | undefined): boolean {
    return data?.type === 'plan_ready' || data?.screen === 'plan';
}

/** Banner/Liste unterdrücken? Nur für die Plan-Nachricht bei aktiver App. */
export function shouldHidePlanReadyNotification(
    data: Record<string, unknown> | null | undefined,
    appState: string | null | undefined,
): boolean {
    return appState === 'active' && isPlanReadyNotification(data);
}
