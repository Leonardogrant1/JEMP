// Lesbare Kurzform eines v3-Plans für die Snapshot-Tests: je Woche und Tag die
// Blöcke mit Übung, Sätzen, Wdh./Sekunden/Strecke/Runden, Pause und Last, dazu
// die geschätzte Dauer. Eine Zeile je Übung, damit der Diff zeigt, was sich ändert.

const DOW = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

type Row = {
  exercise_slug: string
  target_sets: number
  target_reps_min: number
  target_reps_max: number
  target_duration_seconds: number
  target_distance_meters?: number | null
  target_rounds?: number | null
  target_rest_seconds: number
  target_load_type?: string | null
  target_load_value?: number | null
}
type Session = {
  week_index: number
  day_of_week: number
  session_type: string
  name: string
  estimated_duration_minutes: number
  blocks: Array<{ block_type: string; exercises: Row[] }>
}

function dose(e: Row): string {
  const parts = [`${e.target_sets}×`]
  if (e.target_reps_max > 0) parts.push(e.target_reps_min === e.target_reps_max ? `${e.target_reps_max}` : `${e.target_reps_min}-${e.target_reps_max}`)
  else if (e.target_duration_seconds > 0) parts.push(`${e.target_duration_seconds}s`)
  else if ((e.target_distance_meters ?? 0) > 0) parts.push(`${e.target_distance_meters}m`)
  if ((e.target_rounds ?? 0) > 0) parts.push(` ${e.target_rounds}R`)
  parts.push(` p${e.target_rest_seconds}`)
  if (e.target_load_type && e.target_load_type !== 'bodyweight' && (e.target_load_value ?? -1) > 0) parts.push(` ${e.target_load_type} ${e.target_load_value}`)
  return parts.join('')
}

export function planSignature(sessions: Session[]): string {
  return [...sessions]
    .sort((a, b) => a.week_index - b.week_index || a.day_of_week - b.day_of_week || a.session_type.localeCompare(b.session_type))
    .map((s) => [
      `W${s.week_index} ${DOW[s.day_of_week]} ${s.session_type} · ${s.estimated_duration_minutes} min · ${s.name}`,
      ...s.blocks.flatMap((b) => [`  ${b.block_type}`, ...b.exercises.map((e) => `    ${e.exercise_slug} ${dose(e)}`)]),
    ].join('\n'))
    .join('\n\n') + '\n'
}
