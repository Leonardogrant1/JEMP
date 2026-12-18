import { describe, it, expect } from 'vitest'
import { equipmentGroupsByExercise, equipmentSatisfied } from '../equipment-groups'

describe('Gerätegruppen je Übung (18.12.)', () => {
  const groups = equipmentGroupsByExercise([
    { exercise_id: 'back_squat', equipment_id: 'barbell', requirement_group: 1 },
    { exercise_id: 'back_squat', equipment_id: 'rack', requirement_group: 2 },
    { exercise_id: 'db_row', equipment_id: 'dumbbell', requirement_group: 1 },
    { exercise_id: 'db_row', equipment_id: 'kettlebell', requirement_group: 1 },
    { exercise_id: 'old', equipment_id: 'bench', requirement_group: null },
  ])
  const has = (...ids: string[]) => (id: string) => ids.includes(id)
  it('verschiedene Gruppen: alle nötig', () => {
    expect(equipmentSatisfied(groups.get('back_squat'), has('rack'))).toBe(false)
    expect(equipmentSatisfied(groups.get('back_squat'), has('barbell', 'rack'))).toBe(true)
  })
  it('gleiche Gruppe: eins davon reicht; ohne Gruppe = Gruppe 1; ohne Geräte immer', () => {
    expect(equipmentSatisfied(groups.get('db_row'), has('kettlebell'))).toBe(true)
    expect(equipmentSatisfied(groups.get('old'), has('bench'))).toBe(true)
    expect(equipmentSatisfied(undefined, has())).toBe(true)
  })
})
