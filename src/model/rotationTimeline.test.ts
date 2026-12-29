import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import {
  ROTATION_SUPPORTED_IDS,
  computeRotationTimelines,
  normalizeRotation,
} from './rotationTimeline'
import { computeRotationCombat, rotationDamageCombos } from './rotationCombat'
import { solveTeam } from './team'
import type { Dataset, OptimizeRequest } from './types'

const PARTY = ['104001', '199003', '108002']
const SAMPLE = 'e|3ez|2eara|1raaaeszaaa'
const dataset = datasetJson as unknown as Dataset
const ALL_IDS = dataset.characters.map((character) => character.id)

function request(characterId: string): OptimizeRequest {
  return {
    characterId,
    grade: 6,
    soulId: null,
    level: 100,
    mode: 'max',
    includeConditionalBuffs: false,
    fullCoverageBuffKeys: [],
  }
}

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
      ready: 86,
      lastHit: 86,
      switchSafe: true,
    })
    // Nono's first a after e is converted into a max-charge derived heavy.
    expect(normalized.actions[6]).toMatchObject({
      charId: '199003',
      kind: 'z',
      derived: true,
      duration: 231,
      ready: 107,
      lastHit: 96,
      switchSafe: false,
    })
  })

  it('computes the three requested timelines for the sample', () => {
    const result = computeRotationTimelines(PARTY, SAMPLE)
    expect(result.modes.full.totalFrames).toBe(1880)
    expect(result.modes.interrupt.totalFrames).toBe(1809)
    expect(result.modes.dodge.totalFrames).toBe(1746)
    expect(result.modes.full.totalSeconds).toBeCloseTo(31.3333333333, 8)
    expect(result.modes.interrupt.totalSeconds).toBeCloseTo(30.15, 8)
    expect(result.modes.dodge.totalSeconds).toBeCloseTo(29.1, 8)
    expect(result.modes.full.pausedFrames).toBe(319)
    expect(result.modes.full.gameFrames).toBe(1561)
    expect(result.modes.full.gameSeconds).toBeCloseTo(26.0166666667, 8)
    expect(result.modes.full.timeStopWindows).toEqual([
      { startFrame: 195, endFrame: 227 },
      { startFrame: 568, endFrame: 643 },
      { startFrame: 929, endFrame: 989 },
      { startFrame: 1088, endFrame: 1183 },
      { startFrame: 1234, endFrame: 1291 },
    ])

    // Minamoto Chiyo e says a switch does not interrupt it: Luruka e starts at 0 while
    // Minamoto Chiyo's e still runs to frame 86 in the background.
    expect(result.switches).toEqual([1, 3, 9])
    expect(result.modes.full.actions[0]).toMatchObject({
      display: 'e',
      switchSafe: true,
      startFrame: 0,
      endFrame: 86,
    })
    expect(result.modes.full.actions[1]).toMatchObject({
      display: 'e',
      startFrame: 0,
      endFrame: 55,
    })

    // Luruka's exit x is off-field: it is inserted but occupies zero frames.
    expect(result.modes.full.actions[3]).toMatchObject({
      kind: 'x',
      autoX: true,
      startFrame: 195,
      endFrame: 195,
    })
    // Nono's auto entry x starts at 195 and, in the interrupt timeline, e can
    // start at 313 after x and e's natural all-actions-allowed point.
    expect(result.modes.interrupt.actions[4].startFrame).toBe(195)
    expect(result.modes.interrupt.actions[5]).toMatchObject({
      kind: 'e',
      startFrame: 313,
      endFrame: 461,
    })
    // e -> derived z uses its allowAttack window at 125, earlier than the
    // natural all-actions-allowed point at 148.
    expect(result.modes.interrupt.actions[6]).toMatchObject({
      kind: 'z',
      startFrame: 438,
      endFrame: 545,
      cancelled: true,
      savedFrames: 23,
    })
    // Derived z -> r at 96, r -> next derived z at 217, z -> Minamoto Chiyo x at 107.
    expect(result.modes.interrupt.actions[7]).toMatchObject({
      startFrame: 534,
      cancelled: true,
      savedFrames: 11,
    })
    expect(result.modes.interrupt.actions[8]).toMatchObject({
      startFrame: 751,
      cancelled: true,
      savedFrames: 37,
    })
    expect(result.modes.interrupt.actions[9].startFrame).toBe(858)
    expect(result.modes.interrupt.actions[10].startFrame).toBe(1017)
    expect(result.modes.interrupt.actions[11].startFrame).toBe(1313)
    // a3 -> e at a3's last hit (36).
    expect(result.modes.interrupt.actions[14].startFrame).toBe(1418)

    // Full mode also stops at the natural all-actions-allowed point. In this
    // sample s follows Minamoto Chiyo's e; in mode ③ the independent copy
    // (dodgeCancelFrom=23) lets s start at 1418+23 instead of waiting for the
    // all-allowed point.
    expect(result.modes.full.actions[15].startFrame).toBe(1575)
    expect(result.modes.interrupt.actions[15]).toMatchObject({
      startFrame: 1504,
      cancelled: false,
    })
    expect(result.modes.dodge.actions[15]).toMatchObject({
      startFrame: 1441,
      cancelled: true,
      savedFrames: 63,
    })
    expect(result.modes.dodge.actions[16].startFrame).toBe(1471)
    expect(result.modes.dodge.actions[16].cancelled).toBe(false)

    // Nono z3 has an allowDodge window at 96, before its all-allowed point
    // at 107: only mode ③ may start s 11 frames earlier.
    const zDodge = computeRotationTimelines(PARTY, '|2z3s')
    expect(zDodge.modes.full.actions[2].startFrame).toBe(225)
    expect(zDodge.modes.interrupt.actions[2].startFrame).toBe(225)
    expect(zDodge.modes.dodge.actions[2]).toMatchObject({
      startFrame: 214,
      cancelled: true,
      savedFrames: 11,
    })
  })

  it('keeps Minamoto Chiyo current normal-attack stage through dodge, but not for others', () => {
    const minamotoChiyo = normalizeRotation(['104001'], 'aasa')
    expect(minamotoChiyo.actions.map((action) => action.display)).toEqual([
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
    const luruka = normalizeRotation(['108002'], 'aasa')
    expect(luruka.actions.map((action) => action.display)).toEqual([
      'a1',
      'a2',
      's',
      'a1',
    ])
  })

  it('starts Minamoto Chiyo normal chains at a3 after grade-gated e / full heavy / r', () => {
    const displays = (notation: string, grades: number[]) =>
      normalizeRotation(['104001'], notation, grades).actions.map((action) => action.display)

    expect(displays('e a', [0])).toEqual(['e', 'a1'])
    expect(displays('e a', [1])).toEqual(['e', 'a3'])
    expect(displays('e a3', [1])).toEqual(['e', 'a3'])
    expect(() => normalizeRotation(['104001'], 'e a1', [1])).toThrow(/当前只能打出 a3/)
    expect(displays('e s a', [1])).toEqual(['e', 's', 'a3'])

    expect(displays('z a', [1])).toEqual(['z', 'a1'])
    expect(displays('z a', [2])).toEqual(['z', 'a3'])
    expect(displays('z1 a', [2])).toEqual(['z1', 'a1'])

    expect(displays('r a', [5])).toEqual(['r', 'a1'])
    expect(displays('r a', [6])).toEqual(['r', 'a3'])
    expect(displays('r s a', [6])).toEqual(['r', 's', 'a3'])

    // A later non-a action re-opens or clears the start-at-a3 state normally.
    expect(displays('e z a', [1])).toEqual(['e', 'z', 'a1'])
    expect(displays('e z a', [2])).toEqual(['e', 'z', 'a3'])
  })

  it('supports explicit stages and rejects impossible inputs', () => {
    expect(
      normalizeRotation(['104001'], 'a1a2z1a1').actions.map((action) => action.display),
    ).toEqual(['a1', 'a2', 'z1', 'a1'])
    expect(() => normalizeRotation(PARTY, '|4')).toThrow(/超出编队/)
    expect(() => normalizeRotation(PARTY, '|3a2')).toThrow(/当前只能打出 a1/)
    expect(() => normalizeRotation(PARTY, '|3a4')).toThrow(/没有 a4/)
    expect(() => normalizeRotation(PARTY, 'z3')).toThrow(/没有 z3/) // Minamoto Chiyo max is 2
    expect(() => normalizeRotation(PARTY, 'q')).toThrow(/没有奇波特技/)
    expect(() => normalizeRotation(PARTY, 'e|')).toThrow(/必须紧跟单个数字/)
    expect(() => normalizeRotation(PARTY, 'e|3e3')).toThrow(/不接受段数数字/)
    expect(() => normalizeRotation(['104001', '999999'], 'e')).toThrow(
      /暂不支持该角色（999999）/,
    )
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

  it('overlaps a switch after a switch-safe skill and keeps other switches sequential', () => {
    // Nono e is switch-safe: Luruka z starts at Nono e's startFrame (118)
    // while Nono e still finishes at 266 in the background.
    const safe = computeRotationTimelines(PARTY, '|2e|3z')
    expect(safe.normalized).toBe('|2 x e |3 z')
    expect(safe.switches).toEqual([0, 2])
    expect(safe.modes.full.totalFrames).toBe(323)
    expect(safe.modes.full.actions[1]).toMatchObject({
      charId: '199003',
      kind: 'e',
      switchSafe: true,
      startFrame: 118,
      endFrame: 266,
    })
    expect(safe.modes.full.actions[2]).toMatchObject({
      charId: '108002',
      kind: 'z',
      startFrame: 118,
      endFrame: 323,
    })

    // Luruka e is switch-safe too. Start on Luruka (no initial switch) so its e →
    // switch occurs before any switch CD is running; its exit x and Nono's
    // entry x both start at the switch frame (0), so the loop occupies 118 f.
    const luruka = computeRotationTimelines(['108002', '199003'], 'e|2')
    expect(luruka.normalized).toBe('e x |2 x')
    expect(luruka.switches).toEqual([1])
    expect(luruka.modes.full.totalFrames).toBe(118)
    expect(
      luruka.modes.full.actions.map((action) => [
        action.display,
        action.startFrame,
        action.endFrame,
      ]),
    ).toEqual([
      ['e', 0, 55],
      ['x', 0, 0],
      ['x', 0, 118],
    ])

    // Nono r is NOT switch-safe. Luruka z starts after r finishes (372 in full;
    // r itself can still be cancelled by x to 104 in interrupt, then z starts
    // at 358). The stale r→z cancel window at 217 must not leak across slots.
    const unsafe = computeRotationTimelines(PARTY, '|2r|3z')
    expect(unsafe.normalized).toBe('|2 x r |3 z')
    expect(unsafe.modes.full.actions[2].startFrame).toBe(372)
    expect(unsafe.modes.interrupt.actions[1]).toMatchObject({
      startFrame: 104,
      cancelled: true,
    })
    expect(unsafe.modes.interrupt.actions[2]).toMatchObject({
      startFrame: 358,
      cancelled: false,
    })

    // Nono's first auto x starts at 0. Four r-z cycles push wall time past
    // the 24-second auto-x cooldown; switching away and back inserts a second x.
    const cd = normalizeRotation(PARTY, '|2rzrzrzrz|1|2')
    expect(cd.normalized).toBe('|2 x r z r z r z r z |1 x |2 x')
    expect(
      cd.actions.filter((action) => action.autoX && action.charId === '199003'),
    ).toHaveLength(2)
  })

  it('validates the switch cooldown and the three-charge dodge cooldown', () => {
    expect(() => normalizeRotation(PARTY, '|3|1')).toThrow(/切换冷却中/)
    expect(() => normalizeRotation(PARTY, '|3e|2')).toThrow(/切换冷却中/)

    // After a 30-frame dodge the 24-frame switch cooldown has elapsed.
    const afterDodge = computeRotationTimelines(PARTY, '|3s|1')
    expect(afterDodge.normalized).toBe('|3 s x |1 x')
    expect(afterDodge.switches).toEqual([0, 1])

    // Three dodges at 0/30/60 frames are allowed; a fourth at 90 is not
    // because the 60-frame cooldown set at frame 60 ends at frame 120.
    const three = computeRotationTimelines(['104001'], 'sss')
    expect(three.modes.full.totalFrames).toBe(90)
    expect(three.modes.dodge.actions.map((action) => action.startFrame)).toEqual([
      0, 30, 60,
    ])
    expect(() => normalizeRotation(['104001'], 'ssss')).toThrow(/闪避冷却中/)
    // e runs from 90 to 176, by which time the cooldown has ended in full
    // mode. In dodge mode, however, Minamoto Chiyo's e exposes its
    // dodgeCancelFrom=23 window, so the trailing s would start at 113 and is
    // correctly rejected by the still-running dodge cooldown.
    expect(computeRotationTimelines(['104001'], 'sss e').modes.full.totalFrames).toBe(176)
    expect(normalizeRotation(['104001'], 'ssses').actions).toHaveLength(5)
    expect(() => computeRotationTimelines(['104001'], 'ssses')).toThrow(/闪避冷却中/)
  })

  it('validates 星鸣技 cooldown, charges, and 枫糖 second casts inside 喵喵连击', () => {
    expect(() => normalizeRotation(['104001'], 'e e')).toThrow(/星鸣技冷却中.*10 秒/)

    // 璐璐卡 and 末音 have two charges: two e in a row are legal, a third is not.
    expect(() => normalizeRotation(['108002'], 'e e')).not.toThrow()
    expect(() => normalizeRotation(['108002'], 'e e e')).toThrow(/充能 0\/2/)
    expect(() => normalizeRotation(['109001'], 'e e')).not.toThrow()
    expect(() => normalizeRotation(['109001'], 'e e e')).toThrow(/充能 0\/2/)

    // 枫糖's e is single-charge: 喵喵连击 from z (but not x) allows one
    // window second cast that ignores the 24s cooldown; without the state it
    // still needs the normal cooldown.
    expect(() => normalizeRotation(['199008'], 'e e')).toThrow(/星鸣技冷却中/)
    expect(() => normalizeRotation(['199008'], 'z e e')).not.toThrow()
    expect(() => normalizeRotation(['199008'], 'z e e e')).toThrow(/星鸣技冷却中/)
    expect(() => normalizeRotation(['199008'], 'r e e')).not.toThrow()
    expect(() => normalizeRotation(['199008'], 'z e e', [1])).not.toThrow()

    // A single-charge e can be cast again after enough wall time has passed.
    expect(() =>
      normalizeRotation(['101003'], 'e ' + 'z '.repeat(40) + 'e z1'),
    ).not.toThrow()
  })

  it('keeps Minamoto Chiyo heavy damage when dodging after the independent-skill window', () => {
    // 10400110 (z2): the independent-skill copy starts at frame 135.  The
    // final six keyframes (180..215) have independentUse=1, so dodging from
    // 135 onward cancels only the main skill; all heavy hits still land.
    const z2 = computeRotationTimelines(['104001'], 'zs')
    expect(z2.modes.full.totalFrames).toBe(246)
    expect(z2.modes.interrupt.totalFrames).toBe(246)
    expect(z2.modes.dodge.totalFrames).toBe(216)
    expect(z2.modes.dodge.actions[0]).toMatchObject({
      control: '10400110',
      startFrame: 0,
      endFrame: 216,
      dodgeCancelFrom: 135,
    })
    expect(z2.modes.dodge.actions[1]).toMatchObject({
      startFrame: 135,
      endFrame: 165,
      cancelled: true,
      savedFrames: 81,
    })

    // 104001103 (fast z2 after e): the independent copy starts at 78 and the
    // final six hits are at 118..153.
    const fast = computeRotationTimelines(['104001'], 'ezs')
    expect(fast.modes.full.actions[1].control).toBe('104001103')
    expect(fast.modes.full.totalFrames).toBe(286)
    expect(fast.modes.interrupt.totalFrames).toBe(286)
    expect(fast.modes.dodge.totalFrames).toBe(256)
    expect(fast.modes.dodge.actions[2]).toMatchObject({
      startFrame: 164,
      endFrame: 194,
      cancelled: true,
      savedFrames: 92,
    })

    // z1 (104001101) has no independent copy and no early dodge-cancel point.
    const z1 = computeRotationTimelines(['104001'], 'z1s')
    expect(z1.modes.dodge.totalFrames).toBe(z1.modes.full.totalFrames)
    expect(z1.modes.dodge.actions[1].startFrame).toBe(60)
    expect(z1.modes.dodge.actions[1].cancelled).toBe(false)
  })

  it('lets Minamoto Chiyo dodge out of e once its independent copy has spawned', () => {
    // 10400112 P0 has one non-independent keyframe hit at 20; the independent
    // skill track starts at frame 23 and drives the six remaining keyframes
    // 71..85.  Cancelling the main skill with a dodge from frame 23 onward
    // therefore keeps all seven hits.
    const es = computeRotationTimelines(['104001'], 'es')
    expect(es.normalized).toBe('e s')
    expect(es.modes.full.totalFrames).toBe(116)
    expect(es.modes.interrupt.totalFrames).toBe(116)
    expect(es.modes.dodge.totalFrames).toBe(86)
    expect(es.modes.dodge.actions[0]).toMatchObject({
      control: '10400112',
      startFrame: 0,
      endFrame: 86,
      lastHitFrame: 86,
      dodgeCancelFrom: 23,
    })
    expect(es.modes.dodge.actions[1]).toMatchObject({
      kind: 's',
      startFrame: 23,
      endFrame: 53,
      cancelled: true,
      savedFrames: 63,
    })
    // An earlier/other follow-up still waits for the natural all-allowed point.
    const ea = computeRotationTimelines(['104001'], 'ea')
    expect(ea.modes.dodge.actions[1].startFrame).toBe(86)
    expect(ea.modes.dodge.actions[1].cancelled).toBe(false)
  })

  it('marks an 11-second stance-break window at each ^ marker', () => {
    const without = computeRotationTimelines(PARTY, SAMPLE)
    expect(without.breaks).toEqual([])
    expect(without.modes.full.breakWindows).toEqual([])

    const withBreak = computeRotationTimelines(PARTY, 'e|3ez^|2eara|1raaaeszaaa')
    expect(withBreak.normalized).toBe(
      'e |3 e z ^ x |2 x e z r z |1 x r a1 a2 a3 e s z a1 a2 a3',
    )
    expect(withBreak.breaks).toEqual([3])
    expect(withBreak.modes.full.breakStarts).toEqual([195])
    expect(withBreak.modes.full.breakWindows).toEqual([
      // 11s of game time (660 frames) plus the 32+75+60 frozen frames
      // inside the window: wall frames 195..1022.
      { startFrame: 195, endFrame: 1022 },
    ])
    expect(withBreak.modes.interrupt.breakWindows).toEqual([
      { startFrame: 195, endFrame: 1117 },
    ])

    const trailing = computeRotationTimelines(['104001'], 'e^')
    expect(trailing.normalized).toBe('e ^')
    expect(trailing.breaks).toEqual([1])
    expect(trailing.modes.full.breakStarts).toEqual([86])
  })

  it('freezes the local clock during CullEntityTimeScale windows', () => {
    const minamotoChiyoR = computeRotationTimelines(['104001'], 'r')
    expect(minamotoChiyoR.modes.full.timeStopWindows).toEqual([
      { startFrame: 0, endFrame: 95 },
      { startFrame: 146, endFrame: 203 },
    ])
    expect(minamotoChiyoR.modes.full.pausedFrames).toBe(152)
    expect(minamotoChiyoR.modes.full.gameFrames).toBe(144)

    const nonoR = computeRotationTimelines(['199003'], 'r')
    expect(nonoR.modes.full.pausedFrames).toBe(75)
    expect(nonoR.modes.full.gameFrames).toBe(179)
    const nonoX = computeRotationTimelines(['199003'], 'x')
    expect(nonoX.modes.full.pausedFrames).toBe(32)
    expect(nonoX.modes.full.gameFrames).toBe(86)

    const lurukaR = computeRotationTimelines(['108002'], 'r')
    expect(lurukaR.modes.full.pausedFrames).toBe(162)
    expect(lurukaR.modes.full.gameFrames).toBe(71)
    const minamotoChiyoX = computeRotationTimelines(['104001'], 'x')
    expect(minamotoChiyoX.modes.full.pausedFrames).toBe(60)
    expect(minamotoChiyoX.modes.full.gameFrames).toBe(99)

    const minamotoChiyoE = computeRotationTimelines(['104001'], 'e')
    expect(minamotoChiyoE.modes.full.pausedFrames).toBe(0)
    expect(minamotoChiyoE.modes.full.gameFrames).toBe(86)
  })

  it('covers every dataset character', () => {
    expect(ALL_IDS).toHaveLength(24)
    expect([...ROTATION_SUPPORTED_IDS].sort()).toEqual([...ALL_IDS].sort())
    for (const id of ALL_IDS) {
      expect(() => normalizeRotation([id], 'aerxzs')).not.toThrow()
    }
  })

  it('normalizes and lays out a basic action sequence for every character', () => {
    for (const id of ALL_IDS) {
      const normalized = normalizeRotation([id], 'aerxzs')
      expect(normalized.actions.map((action) => action.kind)).toEqual([
        'a',
        'e',
        'r',
        'x',
        'z',
        's',
      ])
      for (const action of normalized.actions) {
        expect(action.duration).toBeGreaterThanOrEqual(0)
        expect(action.ready).toBeGreaterThanOrEqual(0)
        expect(action.ready).toBeLessThanOrEqual(action.duration)
        expect(action.lastHit).toBeGreaterThanOrEqual(0)
        expect(action.lastHit).toBeLessThanOrEqual(action.duration)
        expect(action.control).not.toBe('')
      }
      const timeline = computeRotationTimelines([id], 'aerxzs')
      for (const mode of ['full', 'interrupt', 'dodge'] as const) {
        expect(timeline.modes[mode].actions).toHaveLength(6)
        expect(timeline.modes[mode].totalFrames).toBeGreaterThan(0)
        expect(timeline.modes[mode].gameFrames).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('prepares actual per-stage normal combos for every character', () => {
    for (const id of ALL_IDS) {
      const character = dataset.characters.find((entry) => entry.id === id)!
      const combos = rotationDamageCombos(character)
      expect(combos.normal.length).toBeGreaterThanOrEqual(1)
      const hasHeavyCombo = (character.combos ?? []).some(
        (combo) =>
          combo.id === `${id}-heavy` || combo.id.startsWith(`${id}-heavy-`),
      )
      if (hasHeavyCombo) {
        expect(combos.heavy.length).toBeGreaterThanOrEqual(1)
      } else {
        // 103002 ships no heavy combo in the public dataset.
        expect(combos.heavy).toEqual([])
      }
      if (id !== '104001' && id !== '199003' && id !== '108002') {
        // Non-original characters ship one combined `id-normal` row, but the
        // rotation-specific action data supplies actual per-stage multipliers
        // (from the audited hit breakdown, never an even split).
        const combined = character.combos?.find((combo) => combo.id === `${id}-normal`)
        expect(combined).toBeDefined()
        expect(combos.normal.length).toBeGreaterThan(1)
        const represented = combos.normal.reduce(
          (sum, combo) => sum + (combo.multipliers.at(-1) ?? 0),
          0,
        )
        expect(represented).toBeCloseTo(
          combined?.multipliers.at(-1) ?? 0,
          8,
        )
        for (let stage = 0; stage < combos.normal.length; stage += 1) {
          expect(combos.normal[stage].id).toBe(`${id}-normal-${stage + 1}`)
        }
      }
    }
  })

  it('yields positive full-mode damage for a basic loop for every character', () => {
    for (const id of ALL_IDS) {
      const solved = solveTeam(dataset, [request(id)])
      const result = computeRotationCombat(
        dataset,
        solved.solutions[0].members,
        'aerxzs',
      )
      expect(result.normalized).toBe('a1 e r x z s')
      expect(result.modes.full.actions).toHaveLength(6)
      expect(result.modes.full.totalDamage).toBeGreaterThan(0)
      for (const action of result.modes.full.actions) {
        expect(Number.isFinite(action.damage)).toBe(true)
        expect(action.damage).toBeGreaterThanOrEqual(0)
      }
    }
  }, 120_000)

  it('auto-selects modelable derived heavy forms from the action sequence', () => {
    // 101008 佩佩: e / r grant 阴阳聚气 for 15 s (900 game frames). The next
    // z becomes the aggregated four-stage enhanced heavy and keeps the normal
    // attack stage counter.
    const pepe = normalizeRotation(['101008'], 'e z')
    expect(pepe.normalized).toBe('e z')
    expect(pepe.actions[1]).toMatchObject({
      kind: 'z',
      stage: 1,
      form: '101008-heavy-enhanced',
      control: '10100843#P0-P3',
      duration: 556,
      lastHit: 317,
      ready: 321,
      switchSafe: true,
    })
    expect(pepe.notes.join('\n')).toContain('强化重击')

    const pepeChain = normalizeRotation(['101008'], 'e a1 a2 z a3')
    expect(
      pepeChain.actions.map((action) => [action.kind, action.stage, action.form]),
    ).toEqual([
      ['e', undefined, undefined],
      ['a', 1, undefined],
      ['a', 2, undefined],
      ['z', 1, '101008-heavy-enhanced'],
      ['a', 3, undefined],
    ])

    // 24 bare normals advance the game clock from e.ready (100) past the
    // 15 s window; the next z falls back to the base heavy.
    const pepeExpired = normalizeRotation(['101008'], `e ${'a '.repeat(24)}z`)
    expect(pepeExpired.actions.at(-1)).toMatchObject({
      kind: 'z',
      control: '10100810',
      duration: 203,
      lastHit: 47,
      ready: 60,
    })
    expect(pepeExpired.actions.at(-1)?.form).toBeUndefined()
    // Without 阴阳聚气 the same z is the base heavy as well.
    expect(normalizeRotation(['101008'], 'a1 z').actions[1].form).toBeUndefined()

    // 107003 阿比: a2 / e immediately followed by z -> 重击·第二型.
    const abiAfterA2 = normalizeRotation(['107003'], 'a1 a2 z')
    expect(abiAfterA2.notes.join('\n')).toContain('重击·第二型')
    expect(abiAfterA2.actions[2]).toMatchObject({
      form: '107003-heavy-第二型',
      control: '10700310#P1',
      duration: 237,
      lastHit: 44,
      ready: 67,
    })
    expect(normalizeRotation(['107003'], 'e z').actions[1].form).toBe(
      '107003-heavy-第二型',
    )
    // Only the action right after the trigger derives; a second z is base.
    const abiTwice = normalizeRotation(['107003'], 'a1 a2 z z')
    expect(abiTwice.actions[2].form).toBe('107003-heavy-第二型')
    expect(abiTwice.actions[3]).toMatchObject({
      control: '10700310',
      duration: 160,
      lastHit: 42,
      ready: 73,
    })
    expect(abiTwice.actions[3].form).toBeUndefined()
    expect(normalizeRotation(['107003'], 'a1 a2 a3 z').actions[3].form).toBe(
      '107003-heavy-第三型',
    )
    expect(normalizeRotation(['107003'], 'a1 a2 e z').actions[3].form).toBe(
      '107003-heavy-第二型',
    )

    // 109002 夏儿: 勇毅 (8 s = 480 game frames) from e / r; z becomes 重击·第二型,
    // consumes 勇毅, and a bare a right after it starts at a5.
    const shalle = normalizeRotation(['109002'], 'e z a')
    expect(shalle.normalized).toBe('e z a5')
    expect(shalle.notes.join('\n')).toContain('重击·第二型')
    expect(shalle.actions[1]).toMatchObject({
      form: '109002-heavy-second',
      control: '10900241#P1',
      duration: 251,
      lastHit: 70,
      ready: 103,
    })
    expect(shalle.actions[2]).toMatchObject({
      kind: 'a',
      stage: 5,
      display: 'a5',
      control: '10900204',
    })
    // 投枪 consumed 勇毅, so another z in the same 8 s window is base heavy.
    const shalleConsumed = normalizeRotation(['109002'], 'e z z')
    expect(shalleConsumed.actions[2]).toMatchObject({
      control: '10900210',
      duration: 156,
      lastHit: 90,
      ready: 156,
    })
    expect(shalleConsumed.actions[2].form).toBeUndefined()
    // The shortcut only changes one normal: a5 is followed by the sixth stage.
    expect(normalizeRotation(['109002'], 'e z a a').actions[3]).toMatchObject({
      kind: 'a',
      stage: 6,
    })
    expect(() => normalizeRotation(['109002'], 'e z a1')).toThrow(/只能直接接 a5/)
    // Three normal cycles (516 game frames) pass the 8 s window after e (91).
    const shalleExpired = normalizeRotation(['109002'], `e ${'a '.repeat(12)}z`)
    expect(shalleExpired.actions.at(-1)).toMatchObject({ control: '10900210' })
    expect(shalleExpired.actions.at(-1)?.form).toBeUndefined()
    expect(normalizeRotation(['109002'], 'r z a').actions[1].form).toBe(
      '109002-heavy-second',
    )
    expect(normalizeRotation(['109002'], 'z').actions[0]).toMatchObject({
      control: '10900210',
    })
    expect(normalizeRotation(['109002'], 'z a').actions[1]).toMatchObject({ stage: 1 })

    // 107003 阿比: a3/a4 followed by z enters 重击·第三型.  The control's P2 has
    // no damage events, so lastHit falls back to the all-actions-allowed frame.
    const abiThird = normalizeRotation(['107003'], 'a1 a2 a3 z')
    expect(abiThird.notes.join('\n')).toContain('重击·第三型')
    expect(abiThird.actions[3]).toMatchObject({
      form: '107003-heavy-第三型',
      control: '10700310#P2',
      stage: 1,
      duration: 416,
      lastHit: 255,
      ready: 255,
      switchSafe: true,
    })
    expect(normalizeRotation(['107003'], 'a1 a2 a3 a4 z').actions[4]).toMatchObject({
      form: '107003-heavy-第三型',
    })
    expect(normalizeRotation(['107003'], 'a1 z').actions[1].form).toBeUndefined()
    // 107003 阿比: x also opens the special third-type window (P4).
    const abiSpecial = normalizeRotation(['107003'], 'x z').actions[1]
    expect(abiSpecial).toMatchObject({
      form: '107003-heavy-special-type3',
      control: '10700310#P4',
      duration: 313,
      lastHit: 141,
      ready: 141,
    })
    // 111001 法兰塔: e/x opens a three-stage chase chain on consecutive `a`s.
    const frantaChase = normalizeRotation(['111001'], 'e a a a').actions
    expect(frantaChase[1]).toMatchObject({
      form: '111001-chase-1',
      control: '11100105#P0',
      duration: 171,
      lastHit: 36,
      ready: 69,
    })
    expect(frantaChase[2]).toMatchObject({
      form: '111001-chase-2',
      control: '11100105#P1',
      duration: 200,
      lastHit: 96,
      ready: 144,
    })
    expect(frantaChase[3]).toMatchObject({
      form: '111001-chase-3',
      control: '11100105#P2',
      duration: 137,
      lastHit: 46,
      ready: 63,
      switchSafe: true,
    })
    expect(normalizeRotation(['111001'], 'x a').actions[1].form).toBe('111001-chase-1')
    // a2 remains 第二型: last trigger wins.
    expect(normalizeRotation(['107003'], 'a1 a2 a3 e z').actions[4]).toMatchObject({
      form: '107003-heavy-第二型',
    })

    // 101007 芃芃: a4 followed by z enters the derived heavy (10100705).
    const pengpeng = normalizeRotation(['101007'], 'a1 a2 a3 a4 z')
    expect(pengpeng.actions[4]).toMatchObject({
      form: '101007-heavy-derived',
      control: '10100705',
      stage: 1,
      duration: 346,
      lastHit: 54,
      ready: 86,
    })
    expect(normalizeRotation(['101007'], 'a1 z').actions[1].form).toBeUndefined()

    // 101003 寒悠悠: 重击连段. A bare z only casts z1; consecutive z inputs
    // chain z1 → z2 and then restart at z1. Explicit digits must match the
    // next stage in the chain, so z2 cannot be cast from neutral.
    const hanYouyouZ1 = normalizeRotation(['101003'], 'z1').actions[0]
    const hanYouyouDefault = normalizeRotation(['101003'], 'z').actions[0]
    expect(hanYouyouZ1).toMatchObject({ kind: 'z', stage: 1, control: '10100310' })
    expect(hanYouyouDefault).toMatchObject({ kind: 'z', stage: 1, control: '10100310' })
    const hanYouyouDouble = normalizeRotation(['101003'], 'zz')
    expect(hanYouyouDouble.actions.map((action) => action.stage)).toEqual([1, 2])
    expect(hanYouyouDouble.actions[1]).toMatchObject({
      kind: 'z',
      stage: 2,
      control: '10100310',
      duration: 248,
      lastHit: 65,
      ready: 65,
    })
    expect(hanYouyouDouble.actions[1].display).toBe('z')
    expect(hanYouyouDouble.notes).toContain('2. 寒悠悠 z：重击连段')
    expect(normalizeRotation(['101003'], 'zzz').actions.map((action) => action.stage)).toEqual([1, 2, 1])
    expect(normalizeRotation(['101003'], 'zz e z').actions.map((action) => action.stage)).toEqual([
      1, 2, undefined, 1,
    ])
    expect(() => normalizeRotation(['101003'], 'z2')).toThrow(/当前只能打出 z1/)
    expect(() => normalizeRotation(['101003'], 'z1 z1')).toThrow(/当前只能打出 z2/)
    expect(() => normalizeRotation(['101003'], 'z1 z2')).not.toThrow()

    // 108001 忒拉拉: while 炽腾 is active, z becomes the derived heavy
    // (10800110 P1); using it consumes the state.
    const terlala = normalizeRotation(['108001'], 'e z')
    expect(terlala.actions[1]).toMatchObject({
      form: '108001-heavy-derived',
      control: '10800110#P1',
      duration: 317,
      lastHit: 168,
      ready: 187,
    })
    expect(normalizeRotation(['108001'], 'z').actions[0].form).toBeUndefined()
    expect(normalizeRotation(['108001'], 'e z z').actions[2].form).toBeUndefined()

    // 101010 涂山小玉: a5/e → special heavy; while 与君结缘 (r) is active
    // those become the enhanced special, while a plain z becomes enhanced
    // heavy. The special forms force the next bare a to a3.
    const tushanXiaoyuSpecial = normalizeRotation(['101010'], 'e z')
    expect(tushanXiaoyuSpecial.actions[1]).toMatchObject({
      form: '101010-heavy-special',
      control: '10101042#P0',
      duration: 280,
      lastHit: 120,
      ready: 120,
    })
    expect(normalizeRotation(['101010'], 'z').actions[0].form).toBeUndefined()
    expect(normalizeRotation(['101010'], 'r z').actions[1]).toMatchObject({
      form: '101010-heavy-special-enhanced',
      control: '10101042#P1',
      duration: 205,
      lastHit: 61,
      ready: 61,
    })
    expect(normalizeRotation(['101010'], 'r z z').actions[2]).toMatchObject({
      form: '101010-heavy-enhanced',
      control: '10101010#P2',
      duration: 250,
      lastHit: 46,
      ready: 250,
    })
    expect(normalizeRotation(['101010'], 'e z a').actions[2]).toMatchObject({
      kind: 'a',
      stage: 3,
    })

    // 112001 姬瑟贝露: after a2/a3/e/x → heavy type2; after a4/a5/r →
    // heavy type3 (P1 / P3 timing approximations).
    const jise = normalizeRotation(['112001'], 'e z')
    expect(jise.actions[1]).toMatchObject({
      form: '112001-heavy-type2',
      control: '11200141#P1',
      duration: 265,
      lastHit: 58,
      ready: 76,
      switchSafe: true,
    })
    expect(normalizeRotation(['112001'], 'r z').actions[1]).toMatchObject({
      form: '112001-heavy-type3',
      control: '11200141#P3',
      duration: 258,
      lastHit: 47,
      ready: 74,
    })
    expect(normalizeRotation(['112001'], 'a1 a2 a3 a4 z').actions[4]).toMatchObject({
      form: '112001-heavy-type3',
    })
    expect(normalizeRotation(['112001'], 'z').actions[0].form).toBeUndefined()

    // 199001 / 199002 星临者: a4/a5 后 z becomes the 265% derived heavy.
    for (const [id, control, duration, lastHit, ready] of [
      ['199001', '19900110#P1', 220, 73, 73],
      ['199002', '19900210#P1', 213, 72, 72],
    ] as const) {
      const derived = normalizeRotation([id], 'a1 a2 a3 a4 z').actions[4]
      expect(derived, id).toMatchObject({
        form: `${id}-heavy-derived`,
        control,
        duration,
        lastHit,
        ready,
      })
      expect(normalizeRotation([id], 'z').actions[0].form).toBeUndefined()

      // A bare a after the derived heavy is the 32% thrust; after thrust the
      // next bare a is forced to a3.
      const thrust = normalizeRotation([id], 'a1 a2 a3 a4 z a').actions[5]
      expect(thrust, id).toMatchObject({
        kind: 'a',
        form: `${id}-thrust`,
        control: `${id}21`,
        duration: 78,
        lastHit: 11,
        ready: 24,
      })
      expect(
        normalizeRotation([id], 'a1 a2 a3 a4 z a a').actions[6],
        id,
      ).toMatchObject({ kind: 'a', stage: 3 })
    }

    // 109001 末音: after x a bare a is the 265% chase, and the next bare a
    // is forced to a4. The e-window chase is not modelled.
    const mo = normalizeRotation(['109001'], 'x a')
    expect(mo.actions[1]).toMatchObject({
      kind: 'a',
      form: '109001-chase',
      control: '10900143',
      duration: 230,
      lastHit: 24,
      ready: 55,
    })
    expect(normalizeRotation(['109001'], 'x a a').actions[2]).toMatchObject({
      kind: 'a',
      stage: 4,
    })

    // 112002 艾妮丝: a3 → z uses heavy type2 (11200249 P0).
    const anise = normalizeRotation(['112002'], 'a1 a2 a3 z').actions[3]
    expect(anise).toMatchObject({
      form: '112002-heavy-type2',
      control: '11200210#P1',
      duration: 242,
      lastHit: 158,
      ready: 158,
    })
    expect(normalizeRotation(['112002'], 'z').actions[0].form).toBeUndefined()
  })

  it('allows the six audited normal-attack cancellations into a next normal stage', () => {
    const cases = [
      ['101008', 'z a1', 55, 60],
      ['103002', 'x a1', 82, 93],
      ['108005', 'z a1', 120, 150],
      ['199001', 'z a1', 55, 60],
      ['199002', 'e a1', 65, 83],
      ['199002', 'z a1', 55, 60],
    ] as const
    for (const [id, notation, interruptStart, fullStart] of cases) {
      const result = computeRotationTimelines([id], notation)
      expect(result.modes.full.actions[1].startFrame, `${id} full`).toBe(fullStart)
      expect(result.modes.interrupt.actions[1], `${id} interrupt`).toMatchObject({
        startFrame: interruptStart,
        cancelled: true,
      })
      expect(result.modes.dodge.actions[1].startFrame, `${id} dodge`).toBe(
        interruptStart,
      )
      expect(result.modes.interrupt.actions[1].savedFrames).toBe(
        fullStart - interruptStart,
      )
    }
  })

  it('tracks the accelerated heavy state on every z stage after e / r / a5 / a3', () => {
    // 璐璐卡: e or a3 opens the accelerated state for z2 as well as z3.
    const lurukaZ2 = normalizeRotation(['108002'], 'z2').actions[0]
    expect(lurukaZ2).toMatchObject({ control: '10800210#2', stage: 2 })
    expect(lurukaZ2.fastHeavy).toBeUndefined()
    const lurukaEZ2 = normalizeRotation(['108002'], 'e z2').actions[1]
    expect(lurukaEZ2).toMatchObject({
      control: '10800210#2',
      stage: 2,
      fastHeavy: true,
      notes: ['快速蓄力重击'],
    })
    const lurukaA3Z2 = normalizeRotation(['108002'], 'a1 a2 a3 z2').actions[3]
    expect(lurukaA3Z2).toMatchObject({ fastHeavy: true, control: '10800210#2' })
    const lurukaEZ3 = normalizeRotation(['108002'], 'e z3').actions[1]
    expect(lurukaEZ3).toMatchObject({
      control: '10800210#4',
      stage: 3,
      fastHeavy: true,
    })
    expect(normalizeRotation(['108002'], 'z3').actions[0].fastHeavy).toBeUndefined()
    // dodge keeps the state; the next z consumes it.
    const lurukaESZ2 = normalizeRotation(['108002'], 'e s z2').actions[2]
    expect(lurukaESZ2).toMatchObject({ fastHeavy: true, control: '10800210#2' })
    const lurukaEZ3Z2 = normalizeRotation(['108002'], 'e z3 z2').actions[2]
    expect(lurukaEZ3Z2.fastHeavy).toBeUndefined()

    // 源千代: acceleration applies to all stages; z1's fast entry has the
    // same control/timing as its normal entry.
    const minamotoChiyoZ1 = normalizeRotation(['104001'], 'e z1').actions[1]
    expect(minamotoChiyoZ1).toMatchObject({ control: '104001101', fastHeavy: true })
    expect(normalizeRotation(['104001'], 'z1').actions[0].fastHeavy).toBeUndefined()
    const minamotoChiyoFastZ2 = normalizeRotation(['104001'], 'e z2').actions[1]
    expect(minamotoChiyoFastZ2).toMatchObject({ control: '104001103', fastHeavy: true })
    expect(normalizeRotation(['104001'], 'z2').actions[0].control).toBe('10400110')
  })

  it('turns Ruby normal attacks into the 12-stage enhanced chain and preserves G1 stage-7 entry', () => {
    const ruby = (notation: string, grade = 0) =>
      computeRotationTimelines(['103002'], notation, [grade]).modes.full.actions
    // No ammo / no trigger: ordinary a1 a2 a3 then back to a1.
    expect(ruby('a a a a').map((action) => action.stage)).toEqual([1, 2, 3, 1])
    expect(ruby('a a a a').every((action) => action.form === undefined)).toBe(true)

    const afterE = ruby('e a')
    expect(afterE[1]).toMatchObject({
      form: '103002-normal-enhanced-1',
      control: '10300201#P1',
      duration: 210,
      lastHitFrame: 97,
      endFrame: 97,
    })
    expect(afterE[1].startFrame).toBe(70)
    const afterZ = ruby('z a')
    expect(afterZ[1].form).toBe('103002-normal-enhanced-1')
    expect(afterZ[1].control).toBe('10300201#P1')
    expect(afterZ[1].startFrame).toBe(39)
    expect(ruby('r a')[1].form).toBe('103002-normal-enhanced-1')
    expect(ruby('x a')[1].form).toBe('103002-normal-enhanced-1')

    const chain = ruby('e ' + 'a '.repeat(13))
    expect(chain.slice(1, 13).map((action) => action.form)).toEqual(
      Array.from({ length: 12 }, (_, i) => `103002-normal-enhanced-${i + 1}`),
    )
    // The 12-hit stage ends on 10300204#P2 with its longer recovery (ready 57),
    // then a plain a1 comes back.
    expect(chain[12].control).toBe('10300204#P2')
    expect(chain[12].endFrame - chain[12].startFrame).toBe(57)
    expect(chain[13].form).toBeUndefined()
    expect(chain[13].stage).toBe(1)
    expect(chain[13].control).toBe('10300201')

    // Grade 1: after x / e / r, the enhanced chain starts at stage 7.
    const g1 = ruby('e ' + 'a '.repeat(7), 1)
    expect(g1[1].form).toBe('103002-g1-normal-enhanced-7')
    expect(g1[1].control).toBe('10300203#P1')
    expect(g1.slice(1, 7).map((action) => action.form)).toEqual([
      '103002-g1-normal-enhanced-7',
      '103002-g1-normal-enhanced-8',
      '103002-g1-normal-enhanced-9',
      '103002-g1-normal-enhanced-10',
      '103002-g1-normal-enhanced-11',
      '103002-g1-normal-enhanced-12',
    ])
    expect(g1[7].form).toBeUndefined()
    expect(g1[7].stage).toBe(1)
    // The G1 state survives a switch away and back; the next a still opens at 7.
    const switched = computeRotationTimelines(['103002', '104001'], 'x |2 |1 a', [1, 0])
      .modes.full.actions
    expect(switched.at(-1)).toMatchObject({
      slotIndex: 0,
      form: '103002-g1-normal-enhanced-7',
    })
  })
})
