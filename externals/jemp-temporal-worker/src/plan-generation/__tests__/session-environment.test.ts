import { describe, expect, it } from 'vitest'
import { sessionEnvironmentId } from '../session-environment'

const envs = (entries: Record<string, string[]>) => new Map(Object.entries(entries).map(([slug, ids]) => [slug, new Set(ids)]))
const ALL = ['gym', 'home', 'outdoor']

describe('sessionEnvironmentId', () => {
  it('nimmt die erste gewählte Umgebung, in der alle Übungen gehen', () => {
    const bySlug = envs({ squat: ['gym'], plank: ['gym', 'home', 'outdoor'] })
    expect(sessionEnvironmentId(['squat', 'plank'], bySlug, ['home', 'gym'], ALL)).toBe('gym')
    expect(sessionEnvironmentId(['plank'], bySlug, ['home', 'gym'], ALL)).toBe('home')
  })

  it('Sprint-Einheit bei reinem Gym-User landet draußen', () => {
    const bySlug = envs({ sprint_10m: ['outdoor'], easy_jog: ['gym', 'home', 'outdoor'] })
    expect(sessionEnvironmentId(['sprint_10m', 'easy_jog'], bySlug, ['gym'], ALL)).toBe('outdoor')
  })

  it('gemischt: gewählte Umgebung mit den wenigsten Ausreißern', () => {
    const bySlug = envs({ squat: ['gym'], bench: ['gym'], band_pulldown: ['home', 'outdoor'], sprint: ['outdoor'] })
    expect(sessionEnvironmentId(['squat', 'bench', 'band_pulldown'], bySlug, ['outdoor', 'gym'], ALL)).toBe('gym')
  })

  it('ohne Übungen die erste gewählte Umgebung, ohne Umgebungen null', () => {
    expect(sessionEnvironmentId([], new Map(), ['home'], ALL)).toBe('home')
    expect(sessionEnvironmentId([], new Map(), [], ALL)).toBeNull()
  })
})
