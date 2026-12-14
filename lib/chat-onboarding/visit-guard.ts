/**
 * Bindet eine Aktion an den Knoten-Besuch, in dem sie gerendert wurde: Läuft
 * sie später (Timer, await, Doppel-Tipp nach dem Weiterschalten), ist der
 * Besuch veraltet und der Aufruf ein No-op.
 */
export function bindToVisit<A extends unknown[], R>(
    visit: number,
    currentVisit: () => number,
    fn: (...args: A) => R,
    fallback: R,
): (...args: A) => R {
    return (...args: A) => (currentVisit() === visit ? fn(...args) : fallback);
}

/**
 * Pro Knoten-Besuch genau eine Antwort. claim(visit) ist beim ersten Aufruf
 * true, danach false — bis ein neuer Besuch beginnt (auch Zurück auf denselben
 * Knoten ist ein neuer Besuch).
 */
export function createAnswerClaim(): (visit: number) => boolean {
    let claimed = -1;
    return (visit: number) => {
        if (claimed === visit) return false;
        claimed = visit;
        return true;
    };
}

/**
 * Antwort des Besuchs beanspruchen, BEVOR geschrieben oder getrackt wird:
 * Doppel-Tipp → zweiter Aufruf schreibt nichts und feuert keine Events.
 */
export function commitOnce(claim: (visit: number) => boolean, visit: number, fn: () => unknown): boolean {
    if (!claim(visit)) return false;
    fn();
    return true;
}
