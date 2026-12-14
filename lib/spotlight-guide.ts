// Erst-Erklärungen mit Spotlight (Assessments, Test-Detail, Plan, Fortschritt):
// Einleitung über abgedunkeltem Screen, danach je ein Bereich hervorgehoben
// mit Coach-Blase (Leonardo 14.12.). Hier nur die reine Logik.

// today_checklist ist bewusst getrennt: die Wochen-Checkliste kann erst mit einem
// späteren Plan auftauchen und braucht dann ihre eigene Erklärung
export type GuideId = 'assessments' | 'assessment_detail' | 'plan' | 'progress' | 'today_sessions' | 'today_checklist';

/** Gemeinsame Bedingung: nicht gesehen, Screen bereit und im Fokus, Zielgruppe erfüllt (null = noch unbekannt). */
export function guideEligible(a: { seen: boolean; ready: boolean; focused: boolean; audience: boolean | null }): boolean {
    return !a.seen && a.ready && a.focused && a.audience === true;
}

export type Rect = { x: number; y: number; width: number; height: number };

/** Spotlight-Loch um das Ziel, mit Abstand und im Fenster geklemmt. */
export function spotlightHole(target: Rect, window: { width: number; height: number }, padding = 8): Rect {
    const x = Math.max(0, target.x - padding);
    const y = Math.max(0, target.y - padding);
    const right = Math.min(window.width, target.x + target.width + padding);
    const bottom = Math.min(window.height, target.y + target.height + padding);
    return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/** Vier abgedunkelte Flächen rund um das Loch (oben, unten, links, rechts). */
export function dimRects(hole: Rect, window: { width: number; height: number }): Rect[] {
    return [
        { x: 0, y: 0, width: window.width, height: hole.y },
        { x: 0, y: hole.y + hole.height, width: window.width, height: Math.max(0, window.height - hole.y - hole.height) },
        { x: 0, y: hole.y, width: hole.x, height: hole.height },
        { x: hole.x + hole.width, y: hole.y, width: Math.max(0, window.width - hole.x - hole.width), height: hole.height },
    ];
}

/** Coach-Blase unter das Ziel, außer es sitzt in der unteren Hälfte — dann darüber. */
export function bubblePlacement(hole: Rect, windowHeight: number): 'below' | 'above' {
    return hole.y + hole.height / 2 > windowHeight / 2 ? 'above' : 'below';
}

/**
 * Sehr hohe Ziele (z. B. Tages-Karte im Plan) lassen ober- und unterhalb kaum
 * Platz für die Blase — dann sitzt sie unten über dem Ziel.
 */
export function bubbleFits(hole: Rect, windowHeight: number, bubbleHeight = 220): boolean {
    return hole.y >= bubbleHeight || windowHeight - (hole.y + hole.height) >= bubbleHeight;
}
