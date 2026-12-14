// Stufen-Karten für Selbsteinschätzungs-Tests (14.12.): statt „1–10, wie leicht
// fiel es dir?“ wählt der User eine von 5 beschriebenen Stufen (Mobility) bzw. die
// schwerste Variante, die er 3-mal sauber schafft (Klatsch-Liegestütz-Leiter).
// Gespeichert auf der bisherigen 1–10-Skala (Stufe 1–5 → 2/4/6/8/10).
// Texte: i18n `assessment_anchor.<slug>_<1..5>`, Frage `assessment_anchor.pick_<slug>` (optional).

export const ANCHOR_SLUGS = [
    'standing_toe_touch',
    'hip_90_90_switch',
    'thomas_test',
    'thoracic_rotation',
    'behind_back_clasp',
    'clap_pushup_ladder',
] as const;

export type AnchorSlug = typeof ANCHOR_SLUGS[number];

/** Stufe 1–5 → Rating 2/4/6/8/10 */
export const ANCHOR_RATINGS = [2, 4, 6, 8, 10] as const;

export function hasAnchors(slug: string): slug is AnchorSlug {
    return (ANCHOR_SLUGS as readonly string[]).includes(slug);
}
