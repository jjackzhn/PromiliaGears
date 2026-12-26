import { describe, expect, it } from 'vitest'
import {
  computeRotationTimelines,
  normalizeRotation,
} from './rotationTimeline'

const PARTY = ['104001', '199003', '108002']
const SAMPLE = 'e|3ez|2eara|1raaaeszaaa'

describe('rotation timeline', () => {
  it('normalizes the sample with stage numbers, auto star-carry skills and derived heavies', () => {
    const normalized = normalizeRotation(PARTY, SAMPLE)
    expect(normalized.normalized).toBe(
      'e |3 e z x |2 x e z r z |1 x r a1 a2 a3 e s z a1 a2 a3',
    )
    expect(normalized.actions).toHaveLength(20)
    expect(normalized.actions.filter((action) => action.autoX)).toHaveLength(3)
    expect(normalized.actions.filter((action) => action.derived)).toHaveLength(2)
    expect(normalized.notes.some((note) => note.includes('自动星携技'))).toBe(true)
    expect(normalized.notes.some((note) => note.includes('a→z'))).toBe(true)
    expect(normalized.actions[0]).toMatchObject({
      charId: '104001',
      kind: 'e',
      duration: 195,
      lastHit: 86,
    })
    // Nono's first a after e is converted into a max-charge derived heavy.
    expect(normalized.actions[6]).toMatchObject({
      charId: '199003',
      kind: 'z',
      derived: true,
      duration: 231,
      lastHit: 96,
    })
  })

  it('computes the three requested timelines for the sample', () => {
    const result = computeRotationTimelines(PARTY, SAMPLE)
    expect(result.modes.full.totalFrames).toBe(5325)
    expect(result.modes.interrupt.totalFrames).toBe(4268)
    expect(result.modes.dodge.totalFrames).toBe(4159)
    expect(result.modes.full.totalSeconds).toBeCloseTo(88.75, 8)
    expect(result.modes.interrupt.totalSeconds).toBeCloseTo(71.1333333333, 8)
    expect(result.modes.dodge.totalSeconds).toBeCloseTo(69.3166666667, 8)

    // Nono's auto entry x is cancelled by e at the 118-frame allow window:
    // x starts at 777 (frame in full mode) and e starts at 895 in interrupt mode.
    expect(result.modes.interrupt.actions[4].startFrame).toBe(777)
    expect(result.modes.interrupt.actions[5]).toMatchObject({
      kind: 'e',
      startFrame: 895,
      endFrame: 1139,
    })
    // e -> derived z uses allowAttack (window starts at 125, after lastHit 123).
    expect(result.modes.interrupt.actions[6]).toMatchObject({
      kind: 'z',
      startFrame: 1020,
      endFrame: 1251,
    })
    // Derived z -> r at its last hit (96).
    expect(result.modes.interrupt.actions[7].startFrame).toBe(1116)
    // r -> next derived z at r's last hit (217).
    expect(result.modes.interrupt.actions[8].startFrame).toBe(1333)
    // Yuan entry x -> r at the last hit of x (159).
    expect(result.modes.interrupt.actions[9].startFrame).toBe(1564)
    expect(result.modes.interrupt.actions[10].startFrame).toBe(1723)
    // a3 -> e at a3's last hit (36).
    expect(result.modes.interrupt.actions[14].startFrame).toBe(2759)

    // Mode 2 ignores dodge, so s waits for e's full duration; mode 3 lets
    // dodge cancel e at its last hit (86).
    expect(result.modes.full.actions[15].startFrame).toBe(4011)
    expect(result.modes.interrupt.actions[15]).toMatchObject({
      startFrame: 2954,
      cancelled: false,
    })
    expect(result.modes.dodge.actions[15]).toMatchObject({
      startFrame: 2845,
      endFrame: 2875,
      cancelled: true,
    })
    expect(result.modes.dodge.actions[16].startFrame).toBe(2875)
    expect(result.modes.dodge.actions[16].cancelled).toBe(false)
  })

  it('keeps Yuan current normal-attack stage through dodge, but not for others', () => {
    const yuan = normalizeRotation(['104001'], 'aasa')
    expect(yuan.actions.map((action) => action.display)).toEqual([
      'a1',
      'a2',
      's',
      'a3',
    ])
    const nono = normalizeRotation(['199003'], 'aasa')
    expect(nono.actions.map((action) => action.display)).toEqual([
      'a1',
      'a2',
      's',
      'a1',
    ])
    const lulu = normalizeRotation(['108002'], 'aasa')
    expect(lulu.actions.map((action) => action.display)).toEqual([
      'a1',
      'a2',
      's',
      'a1',
    ])
  })

  it('supports explicit stages and rejects impossible inputs', () => {
    expect(
      normalizeRotation(['104001'], 'a1a2z1a1').actions.map((action) => action.display),
    ).toEqual(['a1', 'a2', 'z1', 'a1'])
    expect(() => normalizeRotation(PARTY, '|4')).toThrow(/超出编队/)
    expect(() => normalizeRotation(PARTY, '|3a2')).toThrow(/当前只能打出 a1/)
    expect(() => normalizeRotation(PARTY, '|3a4')).toThrow(/没有 a4/)
    expect(() => normalizeRotation(PARTY, 'z3')).toThrow(/没有 z3/) // Yuan max is 2
    expect(() => normalizeRotation(PARTY, 'q')).toThrow(/没有奇波特技/)
    expect(() => normalizeRotation(PARTY, 'e|')).toThrow(/必须紧跟单个数字/)
    expect(() => normalizeRotation(PARTY, 'e|3e3')).toThrow(/不接受段数数字/)
    expect(() => normalizeRotation(['104001', '107002'], 'e')).toThrow(/只支持/)
    expect(() =>
      normalizeRotation(['104001', '199003'], 'e|3'),
    ).toThrow(/超出编队/)
  })

  it('only converts a to derived z directly after Nono e/r', () => {
    const afterE = normalizeRotation(['199003'], 'ea')
    expect(afterE.actions[1]).toMatchObject({ kind: 'z', derived: true, display: 'z' })
    const afterR = normalizeRotation(['199003'], 'ra')
    expect(afterR.actions[1]).toMatchObject({ kind: 'z', derived: true })
    // A dodge between the skill and attack breaks the immediate conversion.
    const afterDodge = normalizeRotation(['199003'], 'esa')
    expect(afterDodge.actions[2]).toMatchObject({ kind: 'a', stage: 1 })
    expect(() => normalizeRotation(['199003'], 'ea1')).toThrow(/只能转化为 z/)
  })

  it('never cancels across a character switch and starts x cooldown at cast start', () => {
    // e ends at 195; Lulu's z must start after the switch, not at Yuan's
    // stale e→z allow window (86).
    const cross = computeRotationTimelines(PARTY, 'e|3z')
    expect(cross.modes.full.actions[1].startFrame).toBe(195)
    expect(cross.modes.interrupt.actions[1]).toMatchObject({
      startFrame: 195,
      cancelled: false,
    })

    // Nono's first auto x starts at 0 (ends 243). By the time the loop comes
    // back at 1532 full-animation frames, 24s have elapsed since cast start
    // (1440), so the second auto x must be inserted. Counting CD from x end
    // (1683) would wrongly skip it.
    const cd = normalizeRotation(PARTY, '|2erz|3e|2')
    expect(cd.normalized).toBe('|2 x e r z |3 e x |2 x')
    expect(cd.actions.filter((action) => action.autoX && action.charId === '199003')).toHaveLength(2)
  })
})
