import { describe, it, expect } from 'vitest'
import { trainingSessionDescription, trainingSessionTitle } from '../session-title'
import { day } from './fixtures'

const b = (block_type: string, extra: any = {}) => ({ block_type, emphasis: 'normal', variant: null, ...extra })
const heavyLower = (pattern: string) => b('lower_strength', {
  emphasis: 'heavy', patterns: [{ pattern, emphasis: 'heavy' }, { pattern: pattern === 'hinge' ? 'knee_dominant' : 'hinge', emphasis: 'normal' }],
})
const heavyUpper = (heavyPattern: string) => b('upper_strength', {
  emphasis: 'heavy', patterns: [
    { pattern: heavyPattern, emphasis: 'heavy' },
    { pattern: heavyPattern.startsWith('push') ? 'pull_horizontal' : 'push_vertical', emphasis: 'normal' },
  ],
})

describe('trainingSessionTitle — Schwerpunkt statt Beintag (12.12.)', () => {
  it('schwerer Unterkörper-Block → Schwerpunkt Beine, egal ob Kniebeuge oder Hüftzug', () => {
    expect(trainingSessionTitle([b('warmup'), b('plyo'), heavyLower('hinge'), b('upper_strength', { patterns: [{ pattern: 'pull_horizontal', emphasis: 'normal' }] }), b('cooldown')], day()))
      .toBe('Schwerpunkt Beine')
    expect(trainingSessionTitle([b('warmup'), heavyLower('knee_dominant'), b('cooldown')], day())).toBe('Schwerpunkt Beine')
  })
  it('schwerer Oberkörper-Block → Schwerpunkt Oberkörper', () => {
    expect(trainingSessionTitle([b('warmup'), heavyUpper('pull_horizontal'), b('lower_strength', { patterns: [{ pattern: 'knee_dominant', emphasis: 'normal' }] }), b('cooldown')], day()))
      .toBe('Schwerpunkt Oberkörper')
    expect(trainingSessionTitle([b('warmup'), heavyUpper('push_vertical'), b('cooldown')], day())).toBe('Schwerpunkt Oberkörper')
  })
  it('Plyo-Lead führt: Schwerpunkt Sprungkraft', () => {
    expect(trainingSessionTitle([b('plyo', { emphasis: 'heavy', variant: 'lower' }), heavyLower('knee_dominant')], day()))
      .toBe('Schwerpunkt Sprungkraft')
  })
  it('Doppel-heavy-Tag (§3.3): Schwerpunkt Ganzkörper', () => {
    expect(trainingSessionTitle([b('warmup'), heavyLower('knee_dominant'), heavyUpper('pull_horizontal'), b('cooldown')], day()))
      .toBe('Schwerpunkt Ganzkörper')
  })
  it('kein heavy Lead (gedämpfter Tag): Lockerer Tag', () => {
    expect(trainingSessionTitle([b('warmup'), b('upper_strength', { patterns: [{ pattern: 'pull_horizontal', emphasis: 'normal' }] }), b('plyo'), b('cooldown')], day()))
      .toBe('Lockerer Tag')
  })
  it('Legacy-Blöcke (Alt-Pläne): heavy lower_body', () => {
    expect(trainingSessionTitle([b('warmup'), b('lower_body', { emphasis: 'heavy', variant: 'knee_dominant' }), b('push'), b('cooldown')], day()))
      .toBe('Schwerpunkt Beine')
  })
  it('nennt nie Sportart oder Tag-Nummer', () => {
    const title = trainingSessionTitle([b('warmup'), heavyLower('hinge'), b('cooldown')], day())
    expect(title).not.toMatch(/\d/)
    expect(title.toLowerCase()).not.toContain('kickbox')
  })
  it('Fallback Ganzkörper, wenn nur warmup/cooldown übrig', () => {
    expect(trainingSessionTitle([b('warmup'), b('cooldown')], day())).toBe('Ganzkörper')
  })
})

describe('trainingSessionDescription — Bausteine als Unterzeile', () => {
  it('Beine schwer: nur das schwere Muster, der Begleitblock mit allen Mustern', () => {
    const blocks = [b('warmup'), b('plyo', { emphasis: 'light' }), heavyLower('hinge'),
      b('upper_strength', { patterns: [{ pattern: 'push_vertical', emphasis: 'normal' }, { pattern: 'pull_horizontal', emphasis: 'normal' }] }),
      b('core'), b('accessory'), b('cooldown')]
    expect(trainingSessionDescription(blocks, { conditioning: false })).toBe('Sprünge · Hüftzug schwer · Drücken + Ziehen · Rumpf')
  })
  it('Oberkörper schwer + Kondition am Ende', () => {
    const blocks = [b('warmup'), heavyUpper('pull_vertical'), b('lower_strength', { patterns: [{ pattern: 'knee_dominant', emphasis: 'normal' }] }), b('cooldown')]
    expect(trainingSessionDescription(blocks, { conditioning: true })).toBe('Ziehen schwer · Kniebeuge · Kondition')
  })
  it('Plyo-Lead und Kraftblock ohne Muster fällt auf die Region zurück', () => {
    expect(trainingSessionDescription([b('plyo', { emphasis: 'heavy' }), b('lower_strength'), b('upper_strength')], { conditioning: false }))
      .toBe('Sprünge schwer · Beine · Oberkörper')
  })
  it('Legacy-Blöcke: Variante bzw. Blocktyp', () => {
    expect(trainingSessionDescription([b('lower_body', { emphasis: 'heavy', variant: 'knee_dominant' }), b('push'), b('pull')], { conditioning: false }))
      .toBe('Kniebeuge schwer · Drücken · Ziehen')
  })
  it('doppelte Bausteine erscheinen einmal', () => {
    expect(trainingSessionDescription([b('plyo'), b('plyo'), b('core'), b('core')], { conditioning: false })).toBe('Sprünge · Rumpf')
  })
})
