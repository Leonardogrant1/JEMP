import { sameUnitIds } from '@/lib/plan-unit';

const t = (id: string, day_of_week: number, session_type = 'training', plan_id: string | null = 'p1') =>
    ({ id, plan_id, day_of_week, session_type });

describe('sameUnitIds', () => {
    it('v3: alle vier Wochen-Vorlagen desselben Wochentags und Typs', () => {
        const templates = [t('mo1', 1), t('mo2', 1), t('mo3', 1), t('mo4', 1), t('mi1', 3), t('mo-mob', 1, 'mobility')];
        expect(sameUnitIds('mo3', templates).sort()).toEqual(['mo1', 'mo2', 'mo3', 'mo4']);
    });
    it('Altplan: nur die eine Vorlage', () => {
        expect(sameUnitIds('mo', [t('mo', 1), t('mi', 3), t('fr', 5)])).toEqual(['mo']);
    });
    it('anderer Plan zählt nicht mit', () => {
        expect(sameUnitIds('a', [t('a', 1), t('b', 1, 'training', 'p2')])).toEqual(['a']);
    });
    it('unbekannte Vorlage oder ohne Plan → nur die eigene ID', () => {
        expect(sameUnitIds('x', [t('a', 1)])).toEqual(['x']);
        expect(sameUnitIds('a', [t('a', 1, 'training', null), t('b', 1, 'training', null)])).toEqual(['a']);
    });
});
