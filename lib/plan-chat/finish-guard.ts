// Abschluss des Plan-Chats genau einmal: Doppel-Tipp / zweiter Aufruf während
// Speichern + Generierung laufen → false, kein zweiter Plan.
export type FinishGuard = {
    /** false = läuft schon oder war erfolgreich; wirft den Fehler von fn weiter. */
    run: (fn: () => Promise<void>) => Promise<boolean>;
    /** Wieder freigeben, obwohl fn durchlief (Rest-Gate blockiert → Chat darf erneut abschließen). */
    release: () => void;
};

export function createFinishGuard(): FinishGuard {
    let locked = false;
    return {
        async run(fn) {
            if (locked) return false;
            locked = true;
            try {
                await fn();
            } catch (err) {
                // Fehler: wieder frei, damit der Nutzer erneut abschließen kann
                locked = false;
                throw err;
            }
            // Erfolg bleibt gesperrt — der Screen schließt sich danach
            return true;
        },
        release() {
            locked = false;
        },
    };
}
