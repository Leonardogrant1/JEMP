// Eingabelogik des Ziffernfeld-Sheets (Spec 2026-12-01 §4.6) als reiner
// Reducer: Der Session-Logger öffnet nie die System-Tastatur.

export type NumpadMode = 'load' | 'reps' | 'seconds';
export type NumpadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back' | 'plus' | 'minus';
/** fresh: der Text ist vorbelegt bzw. per ± gesetzt — die nächste Ziffer ersetzt ihn. */
export type NumpadState = { text: string; fresh: boolean };

const LIMITS: Record<NumpadMode, { step: number; max: number; intDigits: number; decimals: number }> = {
    load: { step: 0.5, max: 9999.5, intDigits: 4, decimals: 1 },
    reps: { step: 1, max: 999, intDigits: 3, decimals: 0 },
    // Zeiten im Assessment (Sprint, Hold): Zehntelsekunden
    seconds: { step: 0.1, max: 999.9, intDigits: 3, decimals: 1 },
};

/** Ganzzahlige Modi zeigen keine Komma-Taste. */
export function numpadHasDecimals(mode: NumpadMode): boolean {
    return LIMITS[mode].decimals > 0;
}

function format(value: number): string {
    return String(Math.round(value * 10) / 10);
}

export function numpadInit(value: number | null): NumpadState {
    return { text: value == null ? '' : format(value), fresh: true };
}

export function numpadText(state: NumpadState): string {
    return state.text;
}

export function numpadValue(state: NumpadState): number | null {
    if (state.text === '') return null;
    const value = parseFloat(state.text);
    return Number.isFinite(value) ? value : null;
}

export function numpadPress(state: NumpadState, key: NumpadKey, mode: NumpadMode): NumpadState {
    const limits = LIMITS[mode];

    if (key === 'plus' || key === 'minus') {
        const current = numpadValue(state) ?? 0;
        const next = Math.min(limits.max, Math.max(0, current + (key === 'plus' ? limits.step : -limits.step)));
        return { text: format(next), fresh: true };
    }

    if (key === 'back') {
        return { text: state.text.slice(0, -1), fresh: false };
    }

    const base = state.fresh ? '' : state.text;

    if (key === '.') {
        if (limits.decimals === 0) return state;
        if (base.includes('.')) return state;
        return { text: base === '' ? '0.' : `${base}.`, fresh: false };
    }

    const [intPart, decPart] = base.split('.');
    if (decPart !== undefined) {
        if (decPart.length >= limits.decimals) return { text: base, fresh: false };
        return { text: base + key, fresh: false };
    }
    // Führende Null ersetzen statt "007"
    if (intPart === '0') return { text: key, fresh: false };
    if (intPart.length >= limits.intDigits) return { text: base, fresh: false };
    return { text: base + key, fresh: false };
}
