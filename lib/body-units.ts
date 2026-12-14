// Körperdaten-Einheiten — geteilt von BodyStep (klassisch) und den Chat-Knoten
// height/weight. Gespeichert wird immer metrisch (cm, kg); unit_system ist nur
// die Anzeige-Präferenz.

export type UnitSystem = 'metric' | 'imperial';

export const DEFAULT_HEIGHT_CM = 175;
export const DEFAULT_WEIGHT_KG = 75;

// Rad-Bereiche je Einheit (wie im BodyStep)
export const HEIGHT_CM_RANGE = { min: 120, max: 220 } as const;
export const HEIGHT_FT_RANGE = { min: 3, max: 7 } as const;
export const HEIGHT_IN_RANGE = { min: 0, max: 11 } as const;
export const WEIGHT_KG_RANGE = { min: 35, max: 200 } as const;
export const WEIGHT_LB_RANGE = { min: 70, max: 440 } as const;

// cm ↔ ft/in und kg ↔ lb
export function cmToFtIn(cm: number): { ft: number; inch: number } {
    const totalIn = Math.round(cm / 2.54);
    return { ft: Math.floor(totalIn / 12), inch: totalIn % 12 };
}
export const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * 2.54);
export const kgToLb = (kg: number) => Math.round(kg * 2.2046);
export const lbToKg = (lb: number) => Math.round(lb / 2.2046);

/** Anzeige wie auf den Rädern: „178 cm“ bzw. „5 ft 10 in“. */
export function formatHeight(cm: number, system: UnitSystem): string {
    if (system === 'metric') return `${cm} cm`;
    const { ft, inch } = cmToFtIn(cm);
    return `${ft} ft ${inch} in`;
}

/** Anzeige wie auf den Rädern: „82 kg“ bzw. „181 lb“. */
export function formatWeight(kg: number, system: UnitSystem): string {
    return system === 'metric' ? `${kg} kg` : `${kgToLb(kg)} lb`;
}
