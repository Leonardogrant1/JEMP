// Sport-Mapping (Chat-Onboarding): Freitext → Sport-Slug + athletische Gruppe.
// Muster aus requestExtraction (lib/injury-constraints.ts). Fehler/Timeout → null,
// der Aufrufer fällt dann auf die Gruppen-Auswahl zurück.
import i18n from '@/i18n';
import { supabase } from '@/services/supabase/client';
import { ATHLETIC_GROUPS, fallbackSportSlug, type AthleticGroup } from '@/constants/athletic-groups';

export type SportMappingResult = { sport_slug: string | null; athletic_group: AthleticGroup | null };

export type SportResolution =
    | { kind: 'sport'; slug: string; group: AthleticGroup; matched: 'sport' }
    | { kind: 'sport'; slug: string; group: AthleticGroup; matched: 'group' }
    | { kind: 'pick_group' };

const MAPPING_TIMEOUT_MS = 15_000;
const MAX_TEXT_LENGTH = 80;

// Memo erfolgreicher Ergebnisse; Key = Sprache + getrimmter, kleingeschriebener Text.
const memo = new Map<string, SportMappingResult>();

export function __resetSportMappingMemo(): void {
    memo.clear();
}

/** Antwort der API prüfen — unerwartete Form → null (Gruppen-Auswahl, kein Memo). */
export function parseSportMappingResult(json: unknown): SportMappingResult | null {
    if (!json || typeof json !== 'object') return null;
    const { sport_slug, athletic_group } = json as Record<string, unknown>;
    if (sport_slug !== null && (typeof sport_slug !== 'string' || sport_slug === '')) return null;
    if (athletic_group !== null && !(ATHLETIC_GROUPS as unknown[]).includes(athletic_group)) return null;
    return { sport_slug: sport_slug as string | null, athletic_group: athletic_group as AthleticGroup | null };
}

export async function requestSportMapping(text: string): Promise<SportMappingResult | null> {
    const trimmed = text.trim().slice(0, MAX_TEXT_LENGTH).trim();
    if (!trimmed) return null;

    const language = i18n.language === 'de' ? 'de' : 'en';
    const key = `${language}:${trimmed.toLowerCase()}`;
    const cached = memo.get(key);
    if (cached) return cached;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MAPPING_TIMEOUT_MS);
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return null;

        const res = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL}/api/sport-mapping`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${session.access_token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ text: trimmed, language }),
            signal: controller.signal,
        });
        if (!res.ok) return null;
        const result = parseSportMappingResult(await res.json());
        if (!result) return null;
        memo.set(key, result);
        return result;
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

export function resolveSportMapping(r: SportMappingResult | null): SportResolution {
    if (!r || !r.athletic_group) return { kind: 'pick_group' };
    if (r.sport_slug) {
        return { kind: 'sport', slug: r.sport_slug, group: r.athletic_group, matched: 'sport' };
    }
    return {
        kind: 'sport',
        slug: fallbackSportSlug(r.athletic_group),
        group: r.athletic_group,
        matched: 'group',
    };
}

type SportRowLike = { slug: string; athletic_group: AthleticGroup | null };

/**
 * Sport-Zeile zur Auflösung finden. Unbekannter Slug (Client-Liste älter als
 * API) → Gruppen-Fallback-Zeile. Die Gruppe kommt aus der DB-Zeile, nicht aus
 * der API-Antwort (nur wenn die Zeile keine hat, die der API).
 */
export function sportRowForResolution<R extends SportRowLike>(
    sports: R[] | null,
    res: Extract<SportResolution, { kind: 'sport' }>,
): { row: R; group: AthleticGroup; matched: 'sport' | 'group' } | null {
    const find = (slug: string) => sports?.find((s) => s.slug === slug) ?? null;
    let row = find(res.slug);
    let matched: 'sport' | 'group' = res.matched;
    if (!row) {
        row = find(fallbackSportSlug(res.group));
        matched = 'group';
    }
    if (!row) return null;
    return { row, group: row.athletic_group ?? res.group, matched };
}
