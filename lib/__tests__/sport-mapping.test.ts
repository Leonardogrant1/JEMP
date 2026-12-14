jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({
    supabase: { auth: { getSession: jest.fn() } },
}));

import {
    parseSportMappingResult, resolveSportMapping, requestSportMapping, sportRowForResolution, __resetSportMappingMemo,
} from '../sport-mapping';
import { supabase } from '@/services/supabase/client';

describe('resolveSportMapping', () => {
    it('sport slug wins', () => {
        expect(resolveSportMapping({ sport_slug: 'soccer', athletic_group: 'sprint_field' })).toEqual({
            kind: 'sport', slug: 'soccer', group: 'sprint_field', matched: 'sport',
        });
    });
    it('group fallback row', () => {
        expect(resolveSportMapping({ sport_slug: null, athletic_group: 'jump_court' })).toEqual({
            kind: 'sport', slug: 'group_jump_court', group: 'jump_court', matched: 'group',
        });
    });
    it('general maps to other', () => {
        expect(resolveSportMapping({ sport_slug: null, athletic_group: 'general' })).toEqual({
            kind: 'sport', slug: 'other', group: 'general', matched: 'group',
        });
    });
    it('nothing → pick_group', () => {
        expect(resolveSportMapping({ sport_slug: null, athletic_group: null })).toEqual({ kind: 'pick_group' });
    });
    it('null → pick_group', () => {
        expect(resolveSportMapping(null)).toEqual({ kind: 'pick_group' });
    });
    it('sport slug without group → pick_group', () => {
        expect(resolveSportMapping({ sport_slug: 'soccer', athletic_group: null })).toEqual({ kind: 'pick_group' });
    });
});

describe('requestSportMapping', () => {
    const fetchMock = jest.fn();
    beforeEach(() => {
        __resetSportMappingMemo();
        fetchMock.mockReset();
        (global as any).fetch = fetchMock;
        (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { access_token: 't' } } });
    });

    it('posts trimmed text + language and memoizes', async () => {
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ sport_slug: 'soccer', athletic_group: 'sprint_field' }) });
        const a = await requestSportMapping('  Fussball ');
        const b = await requestSportMapping('fussball');
        expect(a).toEqual({ sport_slug: 'soccer', athletic_group: 'sprint_field' });
        expect(b).toEqual(a);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ text: 'Fussball', language: 'de' });
    });

    it('null on non-200, throw, no session', async () => {
        fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({}) });
        expect(await requestSportMapping('a')).toBeNull();
        fetchMock.mockRejectedValueOnce(new Error('x'));
        expect(await requestSportMapping('b')).toBeNull();
        (supabase.auth.getSession as jest.Mock).mockResolvedValueOnce({ data: { session: null } });
        expect(await requestSportMapping('c')).toBeNull();
    });

    it('truncates to 80 chars, empty → null', async () => {
        fetchMock.mockResolvedValue({ ok: true, json: async () => ({ sport_slug: null, athletic_group: 'general' }) });
        await requestSportMapping('x'.repeat(120));
        expect(JSON.parse(fetchMock.mock.calls[0][1].body).text).toHaveLength(80);
        expect(await requestSportMapping('   ')).toBeNull();
    });
});

describe('parseSportMappingResult', () => {
    it('accepts the valid shapes', () => {
        expect(parseSportMappingResult({ sport_slug: 'soccer', athletic_group: 'sprint_field' }))
            .toEqual({ sport_slug: 'soccer', athletic_group: 'sprint_field' });
        expect(parseSportMappingResult({ sport_slug: null, athletic_group: null }))
            .toEqual({ sport_slug: null, athletic_group: null });
    });
    it('rejects unexpected shapes', () => {
        expect(parseSportMappingResult(null)).toBeNull();
        expect(parseSportMappingResult('soccer')).toBeNull();
        expect(parseSportMappingResult({})).toBeNull();
        expect(parseSportMappingResult({ sport_slug: 3, athletic_group: 'general' })).toBeNull();
        expect(parseSportMappingResult({ sport_slug: 'soccer', athletic_group: 'combat' })).toBeNull();
        expect(parseSportMappingResult({ sport_slug: '', athletic_group: 'general' })).toBeNull();
    });
});

describe('requestSportMapping response validation', () => {
    const fetchMock = jest.fn();
    beforeEach(() => {
        __resetSportMappingMemo();
        fetchMock.mockReset();
        (global as any).fetch = fetchMock;
        (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { access_token: 't' } } });
    });

    it('invalid shape → null and not memoized', async () => {
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ sport_slug: 'soccer', athletic_group: 'team' }) });
        expect(await requestSportMapping('fussball')).toBeNull();
        fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ sport_slug: 'soccer', athletic_group: 'sprint_field' }) });
        expect(await requestSportMapping('fussball')).toEqual({ sport_slug: 'soccer', athletic_group: 'sprint_field' });
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
});

describe('sportRowForResolution', () => {
    const SPORTS = [
        { id: '1', slug: 'muay_thai', athletic_group: 'combat_striking' as const },
        { id: '2', slug: 'group_jump_court', athletic_group: 'jump_court' as const },
    ];
    it('uses the DB row group, not the API group', () => {
        const hit = sportRowForResolution(SPORTS, { kind: 'sport', slug: 'muay_thai', group: 'combat_hybrid', matched: 'sport' });
        expect(hit).toEqual({ row: SPORTS[0], group: 'combat_striking', matched: 'sport' });
    });
    it('unknown slug → group fallback row', () => {
        const hit = sportRowForResolution(SPORTS, { kind: 'sport', slug: 'sepak_takraw', group: 'jump_court', matched: 'sport' });
        expect(hit).toEqual({ row: SPORTS[1], group: 'jump_court', matched: 'group' });
    });
    it('nothing found → null', () => {
        expect(sportRowForResolution(SPORTS, { kind: 'sport', slug: 'x', group: 'racket_throw', matched: 'sport' })).toBeNull();
        expect(sportRowForResolution(null, { kind: 'sport', slug: 'muay_thai', group: 'combat_striking', matched: 'sport' })).toBeNull();
    });
});
