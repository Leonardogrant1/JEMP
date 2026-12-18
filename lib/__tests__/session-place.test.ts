import { showPlaces } from '../session-place';

describe('showPlaces', () => {
    it('verschiedene Orte im Plan: anzeigen', () => {
        expect(showPlaces({ slugs: ['gym', 'outdoor', 'gym'], userPlaceCount: 1, generatorVersion: 'v2' })).toBe(true);
    });

    it('v3-Plan, User mit mehreren Orten: anzeigen, auch wenn alles im Gym liegt', () => {
        expect(showPlaces({ slugs: ['gym', 'gym'], userPlaceCount: 2, generatorVersion: 'v3' })).toBe(true);
    });

    it('nur ein Ort gewählt: nichts anzeigen', () => {
        expect(showPlaces({ slugs: ['gym', 'gym'], userPlaceCount: 1, generatorVersion: 'v3' })).toBe(false);
    });

    it('Altplan (v2) mit überall gleichem Ort: nichts anzeigen', () => {
        expect(showPlaces({ slugs: ['gym', null, 'gym'], userPlaceCount: 2, generatorVersion: 'v2' })).toBe(false);
        expect(showPlaces({ slugs: ['gym'], userPlaceCount: 3, generatorVersion: null })).toBe(false);
    });
});
