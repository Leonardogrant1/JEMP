// Ablauf des Plan-Chat-Abschlusses ohne UI/DB (Schritte als Abhängigkeiten, testbar):
// behalten → nur generieren; anpassen → speichern → Verletzungen bestätigen → Rest-Gate → generieren.
import type { ChatLocal } from '@/components/chat-onboarding/flow-types';
import type { ConfirmedChoice } from '@/lib/injury-constraints';

export type PlanFinishSteps = {
    /** injuriesConfirmed für buildProfileUpdate (false → geänderte Notiz wird pending). */
    save: (injuriesConfirmed: boolean) => Promise<void>;
    confirmInjuries: (choices: ConfirmedChoice[], note: string | null) => Promise<void>;
    /** ensureInjuryGate: true = frei; false = Gate-Sheet offen, onPassed läuft später. */
    gate: (onPassed: () => void) => Promise<boolean>;
    /** Generierung starten + Screen verlassen. */
    complete: () => Promise<void>;
    /** Fortsetzung nach bestandenem Gate (eigener Guard-Lauf im Screen). */
    onGatePassed: () => void;
};

/** 'gated' = Gate blockiert, der Screen gibt den Abschluss wieder frei. Fehler werden geworfen. */
export async function runPlanFinish(
    local: Pick<ChatLocal, 'keepSettings' | 'pendingInjuryConfirm' | 'injuriesConfirmed'>,
    steps: PlanFinishSteps,
): Promise<'done' | 'gated'> {
    // Einstellungen behalten: nichts schreiben; das Gate lief schon vor dem Öffnen des Chats
    if (local.keepSettings === true) {
        await steps.complete();
        return 'done';
    }
    // Bestätigung folgt erst nach dem Speichern: zuerst als pending speichern, damit ein
    // fehlgeschlagenes Bestätigen + Schließen das Rest-Gate beim nächsten Mal auslöst
    await steps.save(local.pendingInjuryConfirm ? false : local.injuriesConfirmed);
    // Danach: setzt injury_extraction_status = confirmed für die neue Notiz
    if (local.pendingInjuryConfirm) {
        await steps.confirmInjuries(local.pendingInjuryConfirm.choices, local.pendingInjuryConfirm.note);
    }
    // Wie der alte Wizard: Notiz geändert ohne Bestätigung (pending) → Rest-Gate vor der Generierung
    const passed = await steps.gate(steps.onGatePassed);
    if (!passed) return 'gated';
    await steps.complete();
    return 'done';
}
