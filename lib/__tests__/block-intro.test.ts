import { blockIntroKey } from '@/lib/block-intro';

describe('blockIntroKey', () => {
    it('Kraftblöcke: je nach Fokus Kraft oder Muskelaufbau', () => {
        expect(blockIntroKey('lower_strength', ['strength'], false)).toBe('strength');
        expect(blockIntroKey('upper_strength', ['strength'], false)).toBe('strength');
        expect(blockIntroKey('lower_strength', ['strength'], true)).toBe('hypertrophy');
    });
    it('Plyo: Oberkörper nur, wenn ALLE Übungen Oberkörper-Plyo sind', () => {
        expect(blockIntroKey('plyo', ['lower_body_plyometrics', 'lower_body_plyometrics'], false)).toBe('plyo_lower');
        expect(blockIntroKey('plyo', ['upper_body_plyometrics'], false)).toBe('plyo_upper');
        expect(blockIntroKey('plyo', ['upper_body_plyometrics', 'lower_body_plyometrics'], false)).toBe('plyo_lower');
    });
    it('Sprint, COD, Conditioning, Mobility', () => {
        expect(blockIntroKey('sprint', [], false)).toBe('sprint');
        expect(blockIntroKey('cod', [], false)).toBe('cod');
        expect(blockIntroKey('conditioning', [], false)).toBe('conditioning');
        expect(blockIntroKey('mobility', [], false)).toBe('mobility');
    });
    it('alte Hauptblöcke: nach der Kategorie der ersten Übung', () => {
        expect(blockIntroKey('primary', ['strength', 'mobility'], false)).toBe('strength');
        expect(blockIntroKey('primary', ['strength'], true)).toBe('hypertrophy');
        expect(blockIntroKey('secondary', ['lower_body_plyometrics'], false)).toBe('plyo_lower');
        expect(blockIntroKey('primary', ['sprints'], false)).toBe('sprint');
        expect(blockIntroKey('primary', [], false)).toBeNull();
    });
    it('Rahmen- und Ergänzungsblöcke haben eine eigene Einführung', () => {
        for (const slug of ['warmup', 'cooldown', 'accessory', 'core', 'optional'] as const) {
            expect(blockIntroKey(slug, ['strength'], true)).toBe(slug);
        }
    });
    it('unbekannte Blocktypen: keine Einführung', () => {
        for (const slug of ['rotation', 'push', 'pull', 'lower_body', null, undefined]) {
            expect(blockIntroKey(slug, ['strength'], false)).toBeNull();
        }
    });
});
