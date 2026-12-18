// Wo eine Session stattfindet (18.12.): die Umgebung, in der jede ihrer Übungen
// laut exercise_environments machbar ist. Die App zeigt sie als Ort an der
// Session. Bevorzugt eine vom User gewählte Umgebung (in seiner Reihenfolge);
// passt keine, eine andere (Sprint-Einheit draußen bei reinem Gym-User); passt
// gar keine, die gewählte mit den wenigsten Ausreißern.

export function sessionEnvironmentId(
  slugs: string[],
  envIdsBySlug: Map<string, Set<string>>,
  userEnvIds: string[],
  allEnvIds: string[],
): string | null {
  if (slugs.length === 0) return userEnvIds[0] ?? null
  const misfits = (env: string) => slugs.filter((slug) => !envIdsBySlug.get(slug)?.has(env)).length
  const own = userEnvIds.find((env) => misfits(env) === 0)
  if (own) return own
  const other = allEnvIds.find((env) => misfits(env) === 0)
  if (other) return other
  return [...userEnvIds].sort((a, b) => misfits(a) - misfits(b))[0] ?? null
}
