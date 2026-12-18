import { groupByTier, isPreselected, mergeTierRows } from '@/lib/equipment-tiers';

const eq = (id: string) => ({ id, slug: id, name_i18n: null });

describe('Geräte-Stufen (18.12.)', () => {
    it('mergeTierRows: ein Gerät an mehreren Orten bekommt die beste Stufe', () => {
        const items = mergeTierRows([
            { tier: 'ask', equipment: eq('plyo_box') },
            { tier: 'standard', equipment: eq('plyo_box') },
            { tier: 'optional', equipment: eq('sled') },
            { tier: null, equipment: eq('dumbbell') },
            { tier: 'standard', equipment: null },
        ]);
        expect(items.map((i) => [i.id, i.tier])).toEqual([['plyo_box', 'standard'], ['sled', 'optional'], ['dumbbell', 'standard']]);
    });
    it('groupByTier: Standard, Abfragen, Weitere — leere Gruppen fallen weg', () => {
        const groups = groupByTier([{ ...eq('sled'), tier: 'optional' as const }, { ...eq('db'), tier: 'standard' as const }]);
        expect(groups.map((g) => [g.tier, g.items.map((i) => i.id)])).toEqual([['standard', ['db']], ['optional', ['sled']]]);
    });
    it('isPreselected: Standard vorausgewählt, Extras nur wenn gewählt; Abwahl gewinnt', () => {
        const chosen = new Set(['landmine']);
        const deselected = new Set(['bench']);
        expect(isPreselected({ ...eq('dumbbell'), tier: 'standard' }, deselected, chosen)).toBe(true);
        expect(isPreselected({ ...eq('bench'), tier: 'standard' }, deselected, chosen)).toBe(false);
        expect(isPreselected({ ...eq('landmine'), tier: 'ask' }, deselected, chosen)).toBe(true);
        expect(isPreselected({ ...eq('sled'), tier: 'optional' }, deselected, chosen)).toBe(false);
    });
});
