export function ageFactor(age: number, category?: 'lower_body_plyometrics'): number {
    if (category === 'lower_body_plyometrics') {
        if (age <= 12) return 0.72;
        if (age <= 14) return 0.80;
        if (age <= 16) return 0.88;
        if (age <= 18) return 0.94;
        if (age <= 20) return 0.98;
        if (age <= 25) return 1.00;
        if (age <= 30) return 0.97;
        if (age <= 35) return 0.93;
        if (age <= 40) return 0.88;
        if (age <= 45) return 0.82;
        if (age <= 50) return 0.75;
        return 0.68;
    }
    if (age <= 20) return 0.95;
    if (age <= 25) return 1.00;
    if (age <= 30) return 0.97;
    if (age <= 35) return 0.93;
    if (age <= 40) return 0.88;
    if (age <= 45) return 0.82;
    if (age <= 50) return 0.75;
    return 0.68;
}

/**
 * Altersfaktor für Zeit-Tests (Sprint, COD, RST): halber Effekt des Plyo-Faktors.
 * Zeiten lassen mit dem Alter deutlich weniger nach als Sprungkraft — mit dem
 * vollen Faktor landete ein 40-Jähriger mit Durchschnittszeit bei 84 (14.12.).
 */
export function timeAgeFactor(age: number): number {
    return 1 - (1 - ageFactor(age, 'lower_body_plyometrics')) / 2;
}

export function toLevel(z: number): number {
    const clamped = Math.max(-3, Math.min(3, z));
    const normalized = (clamped + 3) / 6;
    return Math.round(1 + normalized * 99);
}
