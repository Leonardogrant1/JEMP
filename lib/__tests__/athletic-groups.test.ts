import { ATHLETIC_GROUPS, fallbackSportSlug, isListedSport, phaseQuestionFor, type AthleticGroup } from '@/constants/athletic-groups';
import { getSportKind } from '@/constants/sports';

describe('athletic-groups', () => {
    it('listet die 7 Gruppen in Tabellenreihenfolge', () => {
        expect(ATHLETIC_GROUPS).toEqual([
            'combat_striking', 'combat_hybrid', 'combat_grappling',
            'sprint_field', 'jump_court', 'racket_throw', 'general',
        ]);
    });

    it('fallbackSportSlug', () => {
        expect(fallbackSportSlug('jump_court')).toBe('group_jump_court');
        expect(fallbackSportSlug('combat_striking')).toBe('group_combat_striking');
        expect(fallbackSportSlug('general')).toBe('other');
    });

    it('phaseQuestionFor folgt der Sport-Art, nicht der Gruppe', () => {
        const q = (sport_slug: string, athletic_group: AthleticGroup) => phaseQuestionFor({ sport_slug, athletic_group });
        expect(q('soccer', 'sprint_field')).toBe('season');
        expect(q('group_jump_court', 'jump_court')).toBe('season');
        expect(q('sprinting', 'sprint_field')).toBe('competition');
        expect(q('golf', 'racket_throw')).toBe('competition');
        expect(q('muay_thai', 'combat_striking')).toBe('competition');
        expect(q('other', 'general')).toBe('none');
        expect(q('running', 'general')).toBe('none');
        expect(phaseQuestionFor({ sport_slug: null, athletic_group: null })).toBe('none');
    });

    it('getSportKind für neue Slugs', () => {
        for (const s of ['muay_thai', 'sambo', 'combat_sambo', 'pankration', 'kudo',
            'group_combat_striking', 'group_combat_hybrid', 'group_combat_grappling']) {
            expect(getSportKind(s)).toBe('combat');
        }
        for (const s of ['ice_hockey', 'padel', 'table_tennis', 'baseball',
            'group_sprint_field', 'group_jump_court', 'group_racket_throw']) {
            expect(getSportKind(s)).toBe('match');
        }
        expect(getSportKind('golf')).toBe('individual');
        expect(getSportKind('other')).toBe('individual');
    });
});

describe('isListedSport', () => {
    it('hides group fallback rows, keeps real sports and other', () => {
        expect(isListedSport('group_jump_court')).toBe(false);
        expect(isListedSport('soccer')).toBe(true);
        expect(isListedSport('other')).toBe(true);
    });
});
