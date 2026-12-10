import { localizeSessionDescription, localizeSessionName } from '../session-title';

describe('localizeSessionName', () => {
    it('übersetzt alle Worker-Titel ins Englische', () => {
        const cases: [string, string][] = [
            ['Oberkörper — Zug', 'Upper Body — Pull'],
            ['Oberkörper — Drücken', 'Upper Body — Push'],
            ['Beintag — Hüftzug', 'Leg Day — Hinge'],
            ['Beintag — Kniebeuge', 'Leg Day — Squat'],
            ['Beintag', 'Leg Day'],
            ['Oberkörper-Tag', 'Upper Body Day'],
            ['Ganzkörper', 'Full Body'],
            ['Kraft-Tag — alles schwer', 'Strength Day — All Heavy'],
            ['Explosiv-Tag — Unterkörper', 'Explosive Day — Lower Body'],
            ['Explosiv-Tag — Oberkörper', 'Explosive Day — Upper Body'],
            ['Explosiv-Tag — Ganzkörper', 'Explosive Day — Full Body'],
            ['Mobility-Einheit', 'Mobility Session'],
            ['Sprint-Einheit', 'Sprint Session'],
            ['Conditioning — Basis', 'Conditioning — Base'],
            ['Conditioning — Rounds', 'Conditioning — Rounds'],
            ['Conditioning — Intervalle', 'Conditioning — Intervals'],
            ['Athletik-Woche', 'Athletic Week'],
        ];
        for (const [de, en] of cases) expect(localizeSessionName(de, 'en')).toBe(en);
    });

    it('lässt Deutsch und unbekannte Namen unverändert', () => {
        expect(localizeSessionName('Beintag — Hüftzug', 'de')).toBe('Beintag — Hüftzug');
        expect(localizeSessionName('Unterkörper Power — Woche 3', 'en')).toBe('Unterkörper Power — Woche 3');
    });
});

describe('localizeSessionDescription', () => {
    it('übersetzt feste Beschreibungen, freie Texte bleiben', () => {
        expect(localizeSessionDescription('Beweglichkeit und Regeneration — ruhiger Reiz am Ruhetag.', 'en'))
            .toBe('Mobility and recovery — a light stimulus on your rest day.');
        expect(localizeSessionDescription('60-min Kraft-Session', 'en')).toBe('60-min Kraft-Session');
        expect(localizeSessionDescription('Beweglichkeit und Regeneration — ruhiger Reiz am Ruhetag.', 'de'))
            .toBe('Beweglichkeit und Regeneration — ruhiger Reiz am Ruhetag.');
    });
});
