const MAX_AGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ReplayEligibilityInput = {
    hasPaidEntitlement: boolean | null; // null = noch nie CustomerInfo gesehen
    userCreatedAt: string | null;       // ISO-String, null = unbekannt
    now?: Date;
};

/**
 * Session Replay nur für Trial-/Neu-User: kein bezahltes Abo und Account
 * höchstens 30 Tage alt. Unbekannte Inputs gelten als eligible (fail-open),
 * damit die Erstinstallation — die eigentliche Zielgruppe — aufgenommen wird.
 */
export function computeReplayEligibility(input: ReplayEligibilityInput): boolean {
    if (input.hasPaidEntitlement === true) {
        return false;
    }

    if (input.userCreatedAt == null) {
        return true;
    }
    const createdAt = new Date(input.userCreatedAt);
    if (isNaN(createdAt.getTime())) {
        return true;
    }

    const now = input.now ?? new Date();
    return now.getTime() - createdAt.getTime() <= MAX_AGE_DAYS * DAY_MS;
}

/** TRIAL zählt nicht als bezahlt — Trial-User sollen aufgenommen werden. */
export function isPaidEntitlement(hasActiveEntitlement: boolean, periodType: string | null | undefined): boolean {
    return hasActiveEntitlement && periodType !== 'TRIAL';
}
