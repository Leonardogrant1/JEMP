// Testhelfer für v3: kleine handgebaute Übungen.
import type { V3Exercise } from '../types'

/** V3Exercise mit neutralen Standardwerten (keine Rolle, Klasse 1, Level unbekannt). */
export function ex(over: Partial<V3Exercise>): V3Exercise {
  return {
    id: over.slug ?? 'x', slug: 'x', name: 'X', category_slug: 'strength',
    body_region: null, dominant_region: null, strength_pattern: null, plyo_type: null,
    plyo_slot: null, plyo_direction: null, isometric_type: null, dosing_override: null,
    core_type: null, sprint_type: null, covered_patterns: null, laterality: 'bilateral',
    min_level: 1, max_level: 100, intensity_score: 5, measurement_type: 'reps',
    legacy_block_slugs: null, movement_type: 'sagittal', is_explosive: false, regions: null,
    roles: [], heavy_ok: false, focus: null, role_max_level: null, load_class: 1, user_level: null, power_type: null,
    ...over,
  }
}
