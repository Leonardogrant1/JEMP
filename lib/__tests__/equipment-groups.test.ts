import { groupEquipment } from '@/lib/equipment-groups';

describe('groupEquipment', () => {
    it('Gruppen aufsteigend, je Gruppe die Alternativen; ohne Gruppe = 1; leere Geräte fallen raus', () => {
        const groups = groupEquipment([
            { requirement_group: 2, equipment: { slug: 'bench', name_i18n: null } },
            { requirement_group: 1, equipment: { slug: 'dumbbell', name_i18n: null } },
            { requirement_group: null, equipment: { slug: 'kettlebell', name_i18n: null } },
            { requirement_group: 2, equipment: { slug: 'plyo_box', name_i18n: null } },
            { requirement_group: 3, equipment: null },
        ]);
        expect(groups.map((g) => g.map((e) => e.slug))).toEqual([['dumbbell', 'kettlebell'], ['bench', 'plyo_box']]);
    });
});
