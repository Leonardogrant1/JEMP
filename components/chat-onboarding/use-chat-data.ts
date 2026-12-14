import type { AthleticGroup } from '@/constants/athletic-groups';
import type { CategoryI18n } from '@/constants/category-labels';
import { supabase } from '@/services/supabase/client';
import { useCallback, useEffect, useState } from 'react';
import type { CategoryRow, ChatData, EnvRow, PresetRow, SportRow } from './flow-types';

type Base = { sports: SportRow[]; categories: CategoryRow[]; environments: EnvRow[] };
type Presets = { sportId: string; rows: PresetRow[] | null; error: boolean };

// Listen, die mehrere Chat-Knoten brauchen — einmal beim Mount geladen, die
// Relevanz-Presets bei jedem Sportwechsel neu (gleiche Abfrage wie pillar-stepper-step)
export function useChatData(sportId: string | null): ChatData {
    const [base, setBase] = useState<Base | null>(null);
    const [baseError, setBaseError] = useState(false);
    const [presets, setPresets] = useState<Presets | null>(null);
    const [nonce, setNonce] = useState(0);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            supabase.from('sports').select('id, slug, athletic_group'),
            supabase.from('categories').select('id, slug, name_i18n').eq('is_active', true),
            supabase.from('environments').select('id, slug, name_i18n'),
        ]).then(([sports, categories, environments]) => {
            if (cancelled) return;
            if (!sports.data || !categories.data || !environments.data) {
                setBaseError(true);
                return;
            }
            setBaseError(false);
            setBase({
                sports: sports.data.map((s: any) => ({
                    id: s.id,
                    slug: s.slug,
                    athletic_group: (s.athletic_group ?? null) as AthleticGroup | null,
                })),
                categories: categories.data.map((c: any) => ({
                    id: c.id,
                    slug: c.slug,
                    name_i18n: c.name_i18n as CategoryI18n,
                })),
                environments: environments.data.map((e: any) => ({
                    id: e.id,
                    slug: e.slug,
                    name_i18n: e.name_i18n as Record<string, string> | null,
                })),
            });
        }).catch(() => {
            if (!cancelled) setBaseError(true);
        });
        return () => { cancelled = true; };
    }, [nonce]);

    useEffect(() => {
        if (!sportId) return;
        let cancelled = false;
        Promise.resolve(
            supabase
                .from('sport_category_relevance')
                .select('relevance, categories!inner(id, slug, name_i18n, description_i18n, is_active)')
                .eq('sport_id', sportId)
                .eq('categories.is_active', true),
        ).then(({ data }) => {
            if (cancelled) return;
            if (!data || data.length === 0) {
                setPresets({ sportId, rows: [], error: true });
                return;
            }
            setPresets({
                sportId,
                error: false,
                rows: data.map((r: any) => ({
                    categoryId: r.categories.id,
                    slug: r.categories.slug,
                    level: r.relevance,
                    name_i18n: r.categories.name_i18n as CategoryI18n,
                    description_i18n: r.categories.description_i18n as CategoryI18n,
                })),
            });
        }).catch(() => {
            if (!cancelled) setPresets({ sportId, rows: [], error: true });
        });
        return () => { cancelled = true; };
    }, [sportId, nonce]);

    const reload = useCallback(() => setNonce((n) => n + 1), []);

    const current = presets && presets.sportId === sportId ? presets : null;
    return {
        sports: base?.sports ?? null,
        categories: base?.categories ?? null,
        environments: base?.environments ?? null,
        presets: current ? current.rows : null,
        presetsError: current?.error ?? false,
        baseError,
        reload,
    };
}
