import { localizeSessionDescription, localizeSessionName } from '../session-title';

describe('localizeSessionName', () => {
    it('übersetzt alle Worker-Titel ins Englische', () => {
        const cases: [string, string][] = [
            ['Schwerpunkt Beine', 'Leg Focus'],
            ['Schwerpunkt Oberkörper', 'Upper Body Focus'],
            ['Schwerpunkt Power', 'Power Focus'],
            ['Schwerpunkt Ganzkörper', 'Full Body Focus'],
            ['Lockerer Tag', 'Easy Day'],
            ['Ganzkörper', 'Full Body'],
            ['Mobility-Einheit', 'Mobility Session'],
            ['Sprint-Einheit', 'Sprint Session'],
            ['Conditioning — Basis', 'Conditioning — Base'],
            ['Conditioning — Rounds', 'Conditioning — Rounds'],
            ['Conditioning — Intervalle', 'Conditioning — Intervals'],
            ['Athletik-Woche', 'Athletic Week'],
        ];
        for (const [de, en] of cases) expect(localizeSessionName(de, 'en')).toBe(en);
    });

    it('zeigt Alt-Titel (bis 12.12.) als Schwerpunkt-Titel, auch auf Deutsch', () => {
        const cases: [string, string, string][] = [
            ['Beintag — Hüftzug', 'Schwerpunkt Beine', 'Leg Focus'],
            ['Beintag — Kniebeuge', 'Schwerpunkt Beine', 'Leg Focus'],
            ['Beintag', 'Schwerpunkt Beine', 'Leg Focus'],
            ['Oberkörper — Zug', 'Schwerpunkt Oberkörper', 'Upper Body Focus'],
            ['Oberkörper — Drücken', 'Schwerpunkt Oberkörper', 'Upper Body Focus'],
            ['Oberkörper-Tag', 'Schwerpunkt Oberkörper', 'Upper Body Focus'],
            ['Explosiv-Tag — Unterkörper', 'Schwerpunkt Power', 'Power Focus'],
            // Power-Block (16.12.): Worker-Titel bis zum v3-Umstieg
            ['Schwerpunkt Sprungkraft', 'Schwerpunkt Power', 'Power Focus'],
            ['Kraft-Tag — alles schwer', 'Schwerpunkt Ganzkörper', 'Full Body Focus'],
        ];
        for (const [old, de, en] of cases) {
            expect(localizeSessionName(old, 'de')).toBe(de);
            expect(localizeSessionName(old, 'en')).toBe(en);
        }
    });

    it('lässt unbekannte Namen unverändert', () => {
        expect(localizeSessionName('Unterkörper Power — Woche 3', 'en')).toBe('Unterkörper Power — Woche 3');
        expect(localizeSessionName('Unterkörper Power — Woche 3', 'de')).toBe('Unterkörper Power — Woche 3');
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

    it('übersetzt die Bausteine-Zeile, der Verletzungs-Hinweis bleibt', () => {
        expect(localizeSessionDescription('Sprünge · Hüftzug schwer · Drücken + Ziehen · Rumpf', 'en'))
            .toBe('Jumps · Heavy Hinge · Push + Pull · Core');
        expect(localizeSessionDescription('Sprünge schwer · Beine · Oberkörper · Kondition', 'en'))
            .toBe('Heavy Jumps · Legs · Upper Body · Conditioning');
        expect(localizeSessionDescription('Ziehen schwer · Kniebeuge\nHinweis: box_jump wegen deiner Verletzungs-Angabe aus dieser Session entfernt.', 'en'))
            .toBe('Heavy Pull · Squat\nHinweis: box_jump wegen deiner Verletzungs-Angabe aus dieser Session entfernt.');
        expect(localizeSessionDescription('Sprünge · Hüftzug schwer', 'de')).toBe('Sprünge · Hüftzug schwer');
    });
});
