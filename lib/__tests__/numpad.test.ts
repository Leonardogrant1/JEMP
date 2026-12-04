import { numpadHasDecimals, numpadInit, numpadPress, numpadText, numpadValue, type NumpadKey, type NumpadMode } from '@/lib/numpad';

function type(start: number | null, keys: NumpadKey[], mode: NumpadMode = 'load') {
    return keys.reduce((s, k) => numpadPress(s, k, mode), numpadInit(start));
}

describe('numpad — Ziffern', () => {
    it('erste Ziffer ersetzt den vorbelegten Wert, weitere hängen an', () => {
        expect(numpadValue(type(80, ['5']))).toBe(5);
        expect(numpadValue(type(80, ['5', '2']))).toBe(52);
    });
    it('Dezimalpunkt: frisch → "0.", zweiter Punkt und zweite Nachkommastelle werden ignoriert', () => {
        expect(numpadText(type(80, ['.']))).toBe('0.');
        expect(numpadValue(type(null, ['1', '.', '.', '5', '5']))).toBe(1.5);
    });
    it('höchstens vier Vorkommastellen bei Gewicht', () => {
        expect(numpadValue(type(null, ['1', '2', '3', '4', '5']))).toBe(1234);
    });
    it('führende Null wird ersetzt statt verlängert', () => {
        expect(numpadText(type(null, ['0', '0', '7']))).toBe('7');
    });
});

describe('numpad — Wiederholungen', () => {
    it('kein Punkt, höchstens drei Stellen', () => {
        expect(numpadValue(type(null, ['8', '.'], 'reps'))).toBe(8);
        expect(numpadValue(type(null, ['9', '9', '9', '9'], 'reps'))).toBe(999);
    });
    it('Schritt 1', () => {
        expect(numpadValue(type(6, ['plus'], 'reps'))).toBe(7);
        expect(numpadValue(type(6, ['minus'], 'reps'))).toBe(5);
    });
});

describe('numpad — Plus/Minus', () => {
    it('Gewicht in 0,5er-Schritten', () => {
        expect(numpadValue(type(80, ['plus']))).toBe(80.5);
        expect(numpadValue(type(80, ['plus', 'minus', 'minus']))).toBe(79.5);
    });
    it('nie unter 0, leeres Feld rechnet ab 0', () => {
        expect(numpadValue(type(0, ['minus']))).toBe(0);
        expect(numpadValue(type(null, ['plus']))).toBe(0.5);
    });
    it('nie über das Maximum', () => {
        expect(numpadValue(type(9999.5, ['plus']))).toBe(9999.5);
        expect(numpadValue(type(999, ['plus'], 'reps'))).toBe(999);
    });
    it('nach Plus tippt eine Ziffer wieder frisch', () => {
        expect(numpadValue(type(80, ['plus', '6']))).toBe(6);
    });
});

describe('numpad — Löschen und leer', () => {
    it('Löschen entfernt die letzte Stelle, einstellig → leer → null', () => {
        expect(numpadValue(type(82.5, ['back']))).toBe(82);
        expect(numpadText(type(82.5, ['back']))).toBe('82.');
        expect(numpadValue(type(7, ['back']))).toBeNull();
        expect(numpadValue(type(null, ['back']))).toBeNull();
    });
    it('Anzeige ohne überflüssige Nachkommastelle', () => {
        expect(numpadText(numpadInit(80))).toBe('80');
        expect(numpadText(numpadInit(82.5))).toBe('82.5');
        expect(numpadText(numpadInit(null))).toBe('');
    });
});

describe('numpad — Sekunden', () => {
    it('Zehntelschritte ohne Rundungsreste', () => {
        expect(numpadValue(type(0.1, ['plus', 'plus'], 'seconds'))).toBe(0.3);
        expect(numpadValue(type(4.2, ['minus'], 'seconds'))).toBe(4.1);
    });
    it('eine Nachkommastelle, höchstens drei Vorkommastellen', () => {
        expect(numpadValue(type(null, ['4', '.', '8', '7'], 'seconds'))).toBe(4.8);
        expect(numpadValue(type(null, ['1', '2', '3', '4'], 'seconds'))).toBe(123);
    });
    it('Komma-Taste nur in Modi mit Nachkommastellen', () => {
        expect(numpadHasDecimals('load')).toBe(true);
        expect(numpadHasDecimals('seconds')).toBe(true);
        expect(numpadHasDecimals('reps')).toBe(false);
    });
});
