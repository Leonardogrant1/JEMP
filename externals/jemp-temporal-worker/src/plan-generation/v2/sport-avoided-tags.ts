// Gemiedene Belastungs-Merkmale je Sportgruppe oder Sportart (18.12.,
// sport_avoided_tags): wirken wie eine Verletzungs-Sperre (block), z. B.
// shoulder_anterior_loaded (Dips) bei Wurf-/Schlag-, Volleyball und Schwimmen.
// Getrennt von den Verletzungen des Nutzers — der Plan gilt dadurch nicht als
// „verletzungsbedingt angepasst“. Pure — auch von jemp-api gebundelt.
import type { InjuryConstraintInput } from './injury-constraints'

export type SportAvoidedTagRow = {
  athletic_group: string | null
  sport_id: string | null
  contraindication_tags?: { slug?: string } | null
}

export function sportAvoidedConstraints(
  rows: SportAvoidedTagRow[],
  athleticGroup: string | null | undefined,
  sportId: string | null | undefined,
): InjuryConstraintInput[] {
  const tags = new Set<string>()
  for (const r of rows) {
    const matches = (r.athletic_group !== null && r.athletic_group === athleticGroup) || (r.sport_id !== null && r.sport_id === sportId)
    const slug = r.contraindication_tags?.slug
    if (matches && slug) tags.add(slug)
  }
  return [...tags].map((tag_slug) => ({ tag_slug, mode: 'block' as const, acute: false }))
}
