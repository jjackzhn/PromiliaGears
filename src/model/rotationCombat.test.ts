import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset, OptimizeRequest } from './types'
import { solveTeam } from './team'
import {
  comboForAction,
  computeRotationCombat,
  marksMeetCondition,
  rotationActionResources,
  rotationDamageCombos,
} from './rotationCombat'
import { computeRotationTimelines } from './rotationTimeline'

const dataset = datasetJson as unknown as Dataset
const SAMPLE = 'e|3ez|2eara|1raaaeszaaa'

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

describe('rotation combat', () => {
  it('tracks simple mark gains for non-original characters and keeps held marks visible', () => {
    const resourcesFor = (id: string, notation: string) => {
      const character = dataset.characters.find((entry) => entry.id === id)!
      const actions = computeRotationTimelines([id], notation).modes.full.actions
      return rotationActionResources(actions, [character], [6])
    }

    const hanYouyou = resourcesFor('101003', 'e s ' + 'a '.repeat(30) + 'e')
    expect(hanYouyou[0].marks).toEqual([{ element: '火', before: 0, after: 1, delta: 1 }])
    expect(hanYouyou[1].marks).toEqual([{ element: '火', before: 1, after: 1, delta: 0 }])
    expect(hanYouyou.at(-1)!.marks).toEqual([{ element: '火', before: 1, after: 2, delta: 1 }])

    const cathbelle = resourcesFor('112001', 'e')
    expect(cathbelle[0].marks).toEqual([
      { element: '雷', before: 0, after: 1, delta: 1 },
      { element: '暗', before: 0, after: 1, delta: 1 },
    ])

    const tushanXiaoyuXiaoyu = resourcesFor('101010', 'a1 a2 a3 a4 a5')
    expect(tushanXiaoyuXiaoyu[4].marks).toContainEqual({
      element: '风',
      before: 0,
      after: 1,
      delta: 1,
    })

    const ruby = resourcesFor('103002', 'z e')
    expect(ruby[0].marks).toContainEqual({ element: '火', before: 0, after: 1, delta: 1 })
    expect(ruby[1].marks).toContainEqual({ element: '火', before: 1, after: 0, delta: -1 })
    expect(ruby[1]).toMatchObject({ overloadCount: 1, overloadElement: '火' })

    const metsa = resourcesFor('107002', 'r')
    expect(metsa[0].marks).toContainEqual({ element: '木', before: 0, after: 0, delta: 0 })
    expect(metsa[0].marks).toContainEqual({ element: '风', before: 0, after: 1, delta: 1 })
    expect(metsa[0]).toMatchObject({ overloadCount: 1, overloadElement: '木' })

    const anis = resourcesFor('112002', 'e r')
    expect(anis[0].marks).toContainEqual({ element: '光', before: 0, after: 1, delta: 1 })
    expect(anis[1].marks).toContainEqual({ element: '光', before: 1, after: 0, delta: -1 })
    expect(anis[1].overloadCount).toBe(0)
  })

  it('treats multi-element mark conditions as per-element OR conditions', () => {
    const combo = dataset.characters
      .find((entry) => entry.id === '109002')!
      .combos?.find((entry) => entry.id === '109002-heavy-second')!
    const mark = (element: string, before: number) => ({
      element,
      before,
      after: before,
      delta: 0,
    })
    expect(
      marksMeetCondition(combo, [mark('水', 1), mark('光', 1)]),
    ).toBe(false)
    expect(marksMeetCondition(combo, [mark('水', 2), mark('光', 1)])).toBe(true)
    expect(marksMeetCondition(combo, [mark('水', 0), mark('光', 2)])).toBe(true)
  })

  it('computes per-action damage and totals for the chosen builds', () => {
    const solved = solveTeam(dataset, ['104001', '199003', '108002'].map(request))
    const solution = solved.solutions[0]
    const result = computeRotationCombat(dataset, solution.members, SAMPLE)

    expect(result.normalized).toBe(
      'e |3 e z x |2 x e z r z |1 x r a3 a4 a5 e s z a3 a4 a5',
    )
    expect(result.breaks).toEqual([])
    expect(result.modes.full.actions).toHaveLength(20)
    expect(result.modes.full.totalFrames).toBe(2062)
    expect(result.modes.interrupt.totalFrames).toBe(1991)
    expect(result.modes.dodge.totalFrames).toBe(1928)
    expect(result.modes.full.pausedFrames).toBe(319)
    expect(result.modes.full.gameFrames).toBe(1743)
    expect(result.modes.full.actions.every((action) => action.breakCoverage === 0)).toBe(true)

    for (const key of ['full', 'interrupt', 'dodge'] as const) {
      const mode = result.modes[key]
      const actionTotal = mode.actions.reduce((sum, action) => sum + action.damage, 0)
      expect(mode.totalDamage).toBeCloseTo(actionTotal, 8)
      expect(mode.actions.every((action) => Number.isFinite(action.damage))).toBe(true)
      expect(mode.totalDamage).toBeGreaterThan(0)
    }

    // Dynamic buff coverage makes the timed result depend on the action order
    // rather than assuming the full-coverage optimizer panel at every hit.
    expect(Math.round(result.modes.full.totalDamage)).toBe(1828169)
    expect(Math.round(result.modes.interrupt.totalDamage)).toBe(1904389)
    expect(Math.round(result.modes.dodge.totalDamage)).toBe(1976914)

    const actions = result.modes.full.actions
    expect(actions[0].marks).toContainEqual({ element: '暗', before: 0, after: 1, delta: 1 })
    expect(actions[2].marks).toContainEqual({ element: '水', before: 0, after: 1, delta: 1 })
    expect(actions[2].marks).toContainEqual({ element: '冰', before: 0, after: 0, delta: 0 })
    expect(actions[4].marks).toContainEqual({ element: '地', before: 0, after: 2, delta: 2 })
    expect(actions[6]).toMatchObject({
      overloadCount: 1,
      overloadElement: '地',
    })
    expect(actions[7]).toMatchObject({
      overloadCount: 1,
      overloadElement: '地',
    })
    expect(actions[7].overloads).toEqual([{ element: '地', count: 1, marks: 2 }])
    expect(actions[7].marks).toContainEqual({ element: '地', before: 2, after: 0, delta: -2 })
    expect(actions[10]).toMatchObject({
      emberBefore: 6,
      emberAfter: 6,
      emberSpent: 6,
    })
    expect(actions[10].marks).toContainEqual({ element: '暗', before: 1, after: 3, delta: 2 })
    expect(actions[11]).toMatchObject({
      ghostCount: 4,
      emberBefore: 6,
      emberAfter: 2,
      emberSpent: 4,
    })
    expect(actions[11].ghostDamage).toBeGreaterThan(0)
    expect(actions[11].notes).toContain('鬼手协同 ×4，消耗业火 4 层')
    expect(actions[17]).toMatchObject({ ghostCount: 4, emberSpent: 4 })
    expect(actions[17].ghostDamage).toBeGreaterThan(0)
    expect(actions[19]).toMatchObject({ ghostCount: 1, emberSpent: 1 })
    expect(actions[19].ghostDamage).toBeGreaterThan(0)
  }, 120_000)

  it('applies an 11-second break window when ^ is present and nothing when absent', () => {
    const solved = solveTeam(dataset, ['104001', '199003', '108002'].map(request))
    const members = solved.solutions[0].members
    const plain = computeRotationCombat(dataset, members, SAMPLE)
    const withBreak = computeRotationCombat(dataset, members, 'e|3ez^|2eara|1raaaeszaaa')

    expect(withBreak.normalized).toBe(
      'e |3 e z ^ x |2 x e z r z |1 x r a3 a4 a5 e s z a3 a4 a5',
    )
    expect(withBreak.breaks).toEqual([3])
    expect(withBreak.modes.full.breakWindows).toEqual([
      { startFrame: 195, endFrame: 1022 },
    ])
    expect(withBreak.modes.full.actions[3].breakCoverage).toBe(0)
    expect(withBreak.modes.full.actions[4].breakCoverage).toBe(1)
    expect(withBreak.modes.full.actions[8].breakCoverage).toBe(1)
    // Minamoto Chiyo's auto x has nine segments with multipliers [40, 20×8]; the break
    // window covers the first three (80 of 200), i.e. 40% by multiplier. The
    // old action-level window share was 0.5849.
    expect(withBreak.modes.full.actions[9].breakCoverage).toBeCloseTo(0.4, 8)
    expect(withBreak.modes.full.actions[9].damageSegments.map((segment) => segment.covered)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ])
    expect(withBreak.modes.full.actions[10].breakCoverage).toBe(0)
    expect(withBreak.modes.full.totalDamage).toBeGreaterThan(plain.modes.full.totalDamage)
    expect(Math.round(withBreak.modes.full.totalDamage)).toBe(1962799)
    expect(Math.round(withBreak.modes.interrupt.totalDamage)).toBe(2051359)
  }, 120_000)

  it('applies the party-shared 趁胜追击 debuff only from real mark spending during break', () => {
    const solved = solveTeam(dataset, ['104001', '199003', '108002'].map(request))
    const members = solved.solutions[0].members
    const plain = computeRotationCombat(dataset, members, 'e |2 e z |3 e')
    const broken = computeRotationCombat(dataset, members, 'e |2 e z ^ |3 e')

    expect(broken.normalized).toBe('e |2 x e z ^ |3 e')
    expect(plain.modes.full.breakWindows).toEqual([])
    expect(broken.modes.full.breakWindows).toEqual([{ startFrame: 373, endFrame: 1033 }])

    // Nono's z3 consumes one 地印, adding one shared 趁胜追击 stack after its
    // own damage; the immediately following e inside break gets +10%.
    const consuming = broken.modes.full.actions[3]
    expect(consuming).toMatchObject({
      slotIndex: 1,
      kind: 'z',
      pursuitStacks: 0,
      pursuitGained: 1,
      pursuitBonus: 0,
    })
    expect(consuming.notes).toContain('趁胜追击 +1 层（消耗 1 枚印记，现 1 层）')
    const receiver = broken.modes.full.actions[4]
    expect(receiver).toMatchObject({ slotIndex: 2, kind: 'e', pursuitStacks: 1 })
    expect(receiver.pursuitBonus).toBeGreaterThan(0)
    expect(receiver.notes).toContain('趁胜追击 ×1：非超限伤害 +10%（破坏期间）')
    expect(plain.modes.full.actions[3].pursuitGained).toBe(1)
    expect(plain.modes.full.actions[4].pursuitBonus).toBe(0)
    expect(broken.modes.full.totalDamage).toBeGreaterThan(plain.modes.full.totalDamage)

    // Stacks last until the stagger gauge recovers (end of the break window).
    const afterRecovery = computeRotationCombat(
      dataset,
      members,
      'e |2 e z ^ z z z z z z z z',
    )
    const after = afterRecovery.modes.full.actions.find(
      (action) => action.startFrame >= 1033,
    )
    expect(after).toBeDefined()
    expect(after!.pursuitStacks).toBe(0)
    expect(after!.pursuitGained + after!.pursuitBonus).toBe(0)

    // The stack pool is shared across party slots: Nono's z3 adds a stack and
    // the next slot's auto x / e inside the same break window receive it.
    const cross = computeRotationCombat(dataset, members, 'e |2 e z ^ |1 a a a a e')
    expect(cross.normalized).toBe('e |2 x e z ^ |1 x a1 a2 a3 a4 e')
    const crossReceiver = cross.modes.full.actions
      .filter((action) => action.slotIndex === 0 && action.kind === 'e')
      .at(-1)
    expect(crossReceiver).toMatchObject({ pursuitStacks: 1 })
    expect(crossReceiver!.pursuitBonus).toBeGreaterThan(0)
  }, 120_000)

  it('gives the other 趁胜追击 characters the same shared stack pool from their real mark spends', () => {
    const cases = [
      ['107003', 'e r ^ a', 2],
      ['111001', 'e a a a ^ a', 2],
      ['112001', 'e z ^ a', 1],
    ] as const
    for (const [id, notation, totalGained] of cases) {
      const solved = solveTeam(dataset, [request(id)])
      const result = computeRotationCombat(dataset, solved.solutions[0].members, notation)
      const actions = result.modes.full.actions
      expect(actions.reduce((sum, action) => sum + action.pursuitGained, 0)).toBe(totalGained)
      const last = actions.at(-1)!
      expect(last.pursuitStacks).toBe(totalGained)
      expect(last.pursuitBonus).toBeGreaterThan(0)
    }
  }, 120_000)

  it('tracks Minamoto Chiyo embers and partial ghost-hand copies', () => {
    const solved = solveTeam(dataset, ['104001', '199003', '108002'].map(request))
    const members = solved.solutions[0].members
    const result = computeRotationCombat(dataset, members, 'eaaaa')
    expect(result.normalized).toBe('e a3 a4 a5 a1')
    const actions = result.modes.full.actions
    expect(actions[0]).toMatchObject({ emberBefore: 0, emberAfter: 3 })
    expect(actions[1]).toMatchObject({
      display: 'a3',
      ghostCount: 3,
      emberBefore: 3,
      emberAfter: 0,
      emberSpent: 3,
    })
    expect(actions[1].ghostDamage).toBeGreaterThan(0)
    expect(actions[1].notes).toContain('鬼手协同 ×3，消耗业火 3 层')
    expect(actions[2]).toMatchObject({ display: 'a4', ghostCount: 0, emberSpent: 0 })
    expect(actions[2].ghostDamage).toBe(0)
    expect(actions[3]).toMatchObject({ display: 'a5', ghostCount: 0, emberSpent: 0 })
    expect(actions[4]).toMatchObject({ display: 'a1', ghostCount: 0, emberSpent: 0 })
  }, 120_000)

  it('tracks Luruka water/ice marks and overload choices', () => {
    const solved = solveTeam(dataset, ['104001', '199003', '108002'].map(request))
    const members = solved.solutions[0].members
    const result = computeRotationCombat(dataset, members, '|3z3 r')
    const actions = result.modes.full.actions
    expect(actions[0].marks).toContainEqual({ element: '水', before: 0, after: 1, delta: 1 })
    expect(actions[0].marks).toContainEqual({ element: '冰', before: 0, after: 0, delta: 0 })
    expect(actions[1]).toMatchObject({ overloadCount: 1, overloadElement: '水' })
    expect(actions[1].overloadDamage).toBeGreaterThan(0)
    expect(actions[1].marks).toContainEqual({ element: '水', before: 1, after: 0, delta: -1 })
    expect(actions[1].marks).toContainEqual({ element: '冰', before: 0, after: 1, delta: 1 })

    const iceOnly = computeRotationCombat(dataset, members, '|3r r')
    expect(iceOnly.modes.full.actions[0]).toMatchObject({ overloadCount: 0 })
    expect(iceOnly.modes.full.actions[0].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 0,
      delta: 0,
    })
    expect(iceOnly.modes.full.actions[0].marks).toContainEqual({
      element: '冰',
      before: 0,
      after: 1,
      delta: 1,
    })
    expect(iceOnly.modes.full.actions[1]).toMatchObject({
      overloadCount: 1,
      overloadElement: '冰',
    })

    // 普通蓄力仅 z3；加速蓄力二段及以上（z2 / z3）各给恰好一枚水印记。
    const z3 = computeRotationCombat(dataset, members, '|3z3')
    expect(z3.modes.full.actions[0].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    expect(z3.modes.full.actions[0].marks).toContainEqual({
      element: '冰',
      before: 0,
      after: 0,
      delta: 0,
    })
    const ez3 = computeRotationCombat(dataset, members, '|3e z3')
    expect(ez3.modes.full.actions[1].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    expect(ez3.modes.full.actions[1].marks).toContainEqual({
      element: '冰',
      before: 0,
      after: 0,
      delta: 0,
    })
    // A dodge does not clear the fast-heavy state: e s z2 is still the
    // accelerated z2 and gets its single water mark.
    const esz3 = computeRotationCombat(dataset, members, '|3e s z3')
    expect(esz3.modes.full.actions[2].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    expect(esz3.modes.full.actions[2].marks).toContainEqual({
      element: '冰',
      before: 0,
      after: 0,
      delta: 0,
    })

    const ez2 = computeRotationCombat(dataset, members, '|3e z2')
    expect(ez2.modes.full.actions[1].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    const esz2 = computeRotationCombat(dataset, members, '|3e s z2')
    expect(esz2.modes.full.actions[2].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    const a3z2 = computeRotationCombat(dataset, members, '|3a1 a2 a3 z2')
    expect(a3z2.modes.full.actions[3].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    const a3z3 = computeRotationCombat(dataset, members, '|3a1 a2 a3 z3')
    expect(a3z3.modes.full.actions[3].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    const z2Plain = computeRotationCombat(dataset, members, '|3z2')
    expect(z2Plain.modes.full.actions[0].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 0,
      delta: 0,
    })
    // The accelerated state is consumed by the next z; both z3 uses still
    // grant one water mark each.
    const ezz = computeRotationCombat(dataset, members, '|3e z3 z3')
    expect(ezz.modes.full.actions[1].marks).toContainEqual({
      element: '水',
      before: 0,
      after: 1,
      delta: 1,
    })
    expect(ezz.modes.full.actions[2].marks).toContainEqual({
      element: '水',
      before: 1,
      after: 2,
      delta: 1,
    })

    // 流水之灵: non-accelerated z3 and accelerated z2/z3 apply the defense
    // reduction.  A plain z2 must not.  Compare the same a1 follow-up so only
    // the preceding 流水之灵 coverage differs.
    const solo = solveTeam(dataset, [request('108002')]).solutions[0].members
    const a1After = (notation: string, index: number) =>
      computeRotationCombat(dataset, solo, notation).modes.full.actions[index].damage
    const baselineA1 = a1After('a1', 0)
    const plainZ2A1 = a1After('z2 a1', 1)
    const plainZ3A1 = a1After('z3 a1', 1)
    const afterE = a1After('e a1', 1)
    const fastZ2A1 = a1After('e z2 a1', 2)
    const fastZ3A1 = a1After('e z3 a1', 2)
    expect(plainZ2A1).toBeLessThan(baselineA1 * 1.05)
    expect(plainZ3A1).toBeGreaterThan(baselineA1 * 1.1)
    expect(fastZ2A1).toBeGreaterThan(afterE * 1.1)
    expect(fastZ3A1).toBeGreaterThan(afterE * 1.1)
    expect(fastZ2A1).toBeCloseTo(fastZ3A1, 6)
  }, 120_000)

  it('gives Nono a single overload when her star skill spends several marks', () => {
    const solved = solveTeam(dataset, ['199003'].map(request))
    const members = solved.solutions[0].members
    const resources = rotationActionResources(
      computeRotationTimelines(['199003'], 'x r').modes.full.actions,
      [dataset.characters.find((character) => character.id === '199003')!],
      [6],
    )
    expect(resources[1].marks).toEqual([
      { element: '地', before: 2, after: 0, delta: -2 },
    ])
    expect(resources[1].overloadCount).toBe(1)
    expect(resources[1].overloads).toEqual([{ element: '地', count: 1, marks: 2 }])

    const result = computeRotationCombat(dataset, members, 'x r')
    expect(result.modes.full.actions[1].overloadCount).toBe(1)
    expect(result.modes.full.actions[1].notes).toContain('超限：地 ×1（消耗 2 枚）')
  }, 120_000)

  it('keeps Minamoto Chiyo heavy damage when dodging after the independent-skill window', () => {
    const solved = solveTeam(dataset, ['104001', '199003', '108002'].map(request))
    const members = solved.solutions[0].members

    // 10400110 (z2): the independent copy starts at frame 135 and delivers the
    // final six hits even though the main skill was dodged at that frame.
    const z2 = computeRotationCombat(dataset, members, 'z s')
    expect(z2.normalized).toBe('z s')
    expect(z2.modes.full.totalFrames).toBe(246)
    expect(z2.modes.interrupt.totalFrames).toBe(246)
    expect(z2.modes.dodge.totalFrames).toBe(216)
    expect(z2.modes.dodge.actions[1]).toMatchObject({
      kind: 's',
      startFrame: 135,
      endFrame: 165,
      cancelled: true,
      savedFrames: 81,
    })
    expect(Math.round(z2.modes.full.totalDamage)).toBe(53962)
    expect(z2.modes.dodge.actions[0].damage).toBeCloseTo(
      z2.modes.full.actions[0].damage,
      6,
    )
    expect(z2.modes.dodge.totalDamage).toBeCloseTo(z2.modes.full.totalDamage, 6)

    // 104001103 (fast z2 after e): the independent copy starts at 78.
    const fast = computeRotationCombat(dataset, members, 'e z s')
    expect(fast.modes.full.totalFrames).toBe(286)
    expect(fast.modes.interrupt.totalFrames).toBe(286)
    expect(fast.modes.dodge.totalFrames).toBe(256)
    expect(fast.modes.dodge.actions[2]).toMatchObject({
      kind: 's',
      startFrame: 164,
      endFrame: 194,
      cancelled: true,
      savedFrames: 92,
    })
    expect(Math.round(fast.modes.full.totalDamage)).toBe(94879)
    expect(fast.modes.dodge.actions[1].damage).toBeCloseTo(
      fast.modes.full.actions[1].damage,
      6,
    )
    expect(fast.modes.dodge.totalDamage).toBeCloseTo(fast.modes.full.totalDamage, 6)
  }, 120_000)

  it('replays the auto-selected derived heavy combos with their own timings', () => {
    const membersOf = (id: string) =>
      solveTeam(dataset, [request(id)]).solutions[0].members
    const comboOf = (id: string, action: Parameters<typeof comboForAction>[0]) =>
      comboForAction(
        action,
        rotationDamageCombos(dataset.characters.find((entry) => entry.id === id)!),
      )?.id

    // 101008 佩佩: e grants 阴阳聚气, so z replays the four-stage enhanced heavy.
    const pepe = computeRotationCombat(dataset, membersOf('101008'), 'e z')
    const pepeZ = pepe.modes.full.actions[1]
    expect(pepeZ).toMatchObject({
      form: '101008-heavy-enhanced',
      startFrame: 100,
      endFrame: 421,
    })
    expect(comboOf('101008', pepeZ)).toBe('101008-heavy-enhanced')
    const pepeBase = computeRotationCombat(dataset, membersOf('101008'), 'a1 z')
      .modes.full.actions[1]
    expect(pepeBase.form).toBeUndefined()
    expect(comboOf('101008', pepeBase)).toBe('101008-heavy')
    expect(pepeZ.damage).toBeGreaterThan(pepeBase.damage)

    // 107003 阿比: a2 -> 重击·第二型 (237 frames, last hit 44, ready 67).
    const abi = computeRotationCombat(dataset, membersOf('107003'), 'a1 a2 z')
    const abiZ = abi.modes.full.actions[2]
    expect(abiZ).toMatchObject({
      form: '107003-heavy-第二型',
      startFrame: 98,
      endFrame: 165,
    })
    expect(comboOf('107003', abiZ)).toBe('107003-heavy-第二型')
    const abiBase = computeRotationCombat(dataset, membersOf('107003'), 'a1 z')
      .modes.full.actions[1]
    expect(comboOf('107003', abiBase)).toBe('107003-heavy-基础')
    expect(abiZ.damage).toBeGreaterThan(abiBase.damage)

    // 107003 阿比: a3/a4 -> z uses 重击·第三型 and spends 2 水/木 for one overload.
    const abiThird = computeRotationCombat(dataset, membersOf('107003'), 'e a1 a2 a3 z')
    const abiThirdZ = abiThird.modes.full.actions.at(-1)!
    expect(abiThirdZ).toMatchObject({
      form: '107003-heavy-第三型',
      control: '10700310#P2',
      duration: 416,
      lastHit: 255,
      ready: 255,
    })
    expect(comboOf('107003', abiThirdZ)).toBe('107003-heavy-第三型')
    expect(abiThirdZ.overloadCount).toBe(1)
    expect(abiThirdZ.overloads).toEqual([{ element: '水', count: 1, marks: 2 }])
    expect(abiThirdZ.marks).toEqual([
      { element: '水', before: 2, after: 0, delta: -2 },
      { element: '木', before: 0, after: 0, delta: 0 },
    ])

    // 101007 芃芃: a4 → z uses the derived heavy 10100705 and the synthetic
    // 357% combo scaled from the base heavy at every level.
    const pengpeng = computeRotationCombat(dataset, membersOf('101007'), 'a1 a2 a3 a4 z')
    const pengpengZ = pengpeng.modes.full.actions.at(-1)!
    expect(pengpengZ).toMatchObject({
      form: '101007-heavy-derived',
      control: '10100705',
      duration: 346,
      lastHit: 54,
      ready: 86,
    })
    expect(comboOf('101007', pengpengZ)).toBe('101007-heavy-derived')
    const pengpengBase = computeRotationCombat(dataset, membersOf('101007'), 'a1 z')
      .modes.full.actions[1]
    expect(comboOf('101007', pengpengBase)).toBe('101007-heavy')
    expect(pengpengZ.damage).toBeGreaterThan(pengpengBase.damage)

    // 101003 寒悠悠: both charge stages share the 10100310 timing, but the
    // actual multiplier audit gives 126% (4 hit) / 189% (6 hit).
    const hanYouyou = computeRotationCombat(dataset, membersOf('101003'), 'z1 z2')
    const [hanYouyouZ1, hanYouyouZ2] = hanYouyou.modes.full.actions
    expect(hanYouyouZ1).toMatchObject({ stage: 1, control: '10100310', duration: 248 })
    expect(hanYouyouZ2).toMatchObject({ stage: 2, control: '10100310', duration: 248 })
    expect(comboOf('101003', hanYouyouZ1)).toBe('101003-heavy-1')
    expect(comboOf('101003', hanYouyouZ2)).toBe('101003-heavy-2')
    expect(hanYouyouZ2.damage).toBeGreaterThan(hanYouyouZ1.damage * 1.4)
    // 101003 e applies 焰火 for 10 s; the next z also detonates it for 5×32%.
    const hanYouyouPlain = computeRotationCombat(dataset, membersOf('101003'), 'z1')
      .modes.full.actions[0]
    const hanYouyouFire = computeRotationCombat(dataset, membersOf('101003'), 'e z1')
      .modes.full.actions
    expect(hanYouyouPlain.stateDamage).toBe(0)
    expect(hanYouyouFire[0].states?.['焰火']).toBeGreaterThan(0)
    expect(hanYouyouFire[1].stateDamage).toBeGreaterThan(0)
    expect(hanYouyouFire[1].damage).toBeGreaterThan(hanYouyouPlain.damage)
    expect(hanYouyouFire[1].notes).toContain('焰火引爆（5 段火伤）')

    // 108001 忒拉拉: e opens 炽腾 and z becomes the P1 derived heavy with a
    // synthetic 756% combo scaled from 108001-heavy.
    const terlala = computeRotationCombat(dataset, membersOf('108001'), 'e z')
    const terlalaZ = terlala.modes.full.actions[1]
    expect(terlalaZ).toMatchObject({
      form: '108001-heavy-derived',
      control: '10800110#P1',
      duration: 317,
      lastHit: 168,
      ready: 187,
    })
    expect(comboOf('108001', terlalaZ)).toBe('108001-heavy-derived')
    const terlalaBase = computeRotationCombat(dataset, membersOf('108001'), 'z')
      .modes.full.actions[0]
    expect(comboOf('108001', terlalaBase)).toBe('108001-heavy')
    expect(terlalaZ.damage).toBeGreaterThan(terlalaBase.damage * 1.5)

    // 101010 涂山小玉: special heavy remains a scaled 336% approximation;
    // its enhanced special / enhanced forms use exact client multipliers.
    const tushanXiaoyuSpecial = computeRotationCombat(dataset, membersOf('101010'), 'e z')
      .modes.full.actions[1]
    expect(tushanXiaoyuSpecial).toMatchObject({
      form: '101010-heavy-special',
      control: '10101042#P0',
      duration: 280,
    })
    expect(comboOf('101010', tushanXiaoyuSpecial)).toBe('101010-heavy-special')
    const tushanXiaoyuEnhanced = computeRotationCombat(dataset, membersOf('101010'), 'r z')
      .modes.full.actions[1]
    expect(tushanXiaoyuEnhanced).toMatchObject({
      form: '101010-heavy-special-enhanced',
      control: '10101042#P1',
      duration: 205,
      lastHit: 61,
      ready: 61,
    })
    expect(comboOf('101010', tushanXiaoyuEnhanced)).toBe('101010-heavy-special-enhanced')
    const tushanXiaoyuBase = computeRotationCombat(dataset, membersOf('101010'), 'z')
      .modes.full.actions[0]
    expect(comboOf('101010', tushanXiaoyuBase)).toBe('101010-heavy')
    expect(tushanXiaoyuSpecial.damage).toBeGreaterThan(tushanXiaoyuBase.damage)
    expect(tushanXiaoyuEnhanced.damage).toBeGreaterThan(tushanXiaoyuSpecial.damage)

    // 112001 姬瑟贝露: e → z uses heavy type2 (410% scaled), r → z uses
    // type3 (609% scaled), both from the 128.1% base heavy.
    const jiseType2 = computeRotationCombat(dataset, membersOf('112001'), 'e z')
      .modes.full.actions[1]
    expect(jiseType2).toMatchObject({
      form: '112001-heavy-type2',
      control: '11200141#P1',
      duration: 265,
    })
    expect(comboOf('112001', jiseType2)).toBe('112001-heavy-type2')
    const jiseType3 = computeRotationCombat(dataset, membersOf('112001'), 'r z')
      .modes.full.actions[1]
    expect(jiseType3).toMatchObject({
      form: '112001-heavy-type3',
      control: '11200141#P3',
      duration: 258,
    })
    expect(comboOf('112001', jiseType3)).toBe('112001-heavy-type3')
    const jiseBase = computeRotationCombat(dataset, membersOf('112001'), 'z')
      .modes.full.actions[0]
    expect(jiseType2.damage).toBeGreaterThan(jiseBase.damage)
    // type2 here also includes the overload from e's marks; compare the
    // type3 hit against the much smaller base heavy instead.
    expect(jiseType3.damage).toBeGreaterThan(jiseBase.damage * 3)

    // 199001 / 199002 星临者: a4 → z is the derived heavy (264.6% exact,
    // 9 hit events); its damage is in the 19900110 / 19900210 P1 control.
    for (const [id, ready] of [
      ['199001', 73],
      ['199002', 72],
    ] as const) {
      const derived = computeRotationCombat(dataset, membersOf(id), 'a1 a2 a3 a4 z')
        .modes.full.actions[4]
      expect(derived, id).toMatchObject({
        form: `${id}-heavy-derived`,
        control: `${id}10#P1`,
        ready,
      })
      expect(comboOf(id, derived)).toBe(`${id}-heavy-derived`)
      const base = computeRotationCombat(dataset, membersOf(id), 'z').modes.full
        .actions[0]
      expect(derived.damage).toBeGreaterThan(base.damage * 1.5)

      const thrust = computeRotationCombat(dataset, membersOf(id), 'a1 a2 a3 a4 z a')
        .modes.full.actions[5]
      expect(thrust, id).toMatchObject({
        kind: 'a',
        form: `${id}-thrust`,
        control: `${id}21`,
        duration: 78,
      })
      expect(comboOf(id, thrust)).toBe(`${id}-thrust`)
      expect(thrust.damage).toBeGreaterThan(0)
    }

    // 109001 末音: x → a is the synthetic 265% chase (scaled from the
    // 1188.6% normal combo) with 230/24/55 timing.
    const moChase = computeRotationCombat(dataset, membersOf('109001'), 'x a')
      .modes.full.actions[1]
    expect(moChase).toMatchObject({
      kind: 'a',
      form: '109001-chase',
      control: '10900143',
      duration: 230,
      lastHit: 24,
      ready: 55,
    })
    expect(comboOf('109001', moChase)).toBe('109001-chase')
    expect(moChase.damage).toBeGreaterThan(0)

    // 112002 艾妮丝: a3 → z is heavy type2 (470.4% exact, 14 bullet hits).
    const aniseZ = computeRotationCombat(dataset, membersOf('112002'), 'a1 a2 a3 z')
      .modes.full.actions[3]
    expect(aniseZ).toMatchObject({
      form: '112002-heavy-type2',
      control: '11200210#P1',
      duration: 242,
      lastHit: 158,
      ready: 158,
    })
    expect(comboOf('112002', aniseZ)).toBe('112002-heavy-type2')
    const aniseBase = computeRotationCombat(dataset, membersOf('112002'), 'z')
      .modes.full.actions[0]
    expect(aniseZ.damage).toBeGreaterThan(aniseBase.damage * 1.5)

    // 107003 阿比: x opens a special third-type heavy using P4.
    const abiSpecial = computeRotationCombat(dataset, membersOf('107003'), 'x z')
      .modes.full.actions[1]
    expect(abiSpecial).toMatchObject({
      form: '107003-heavy-special-type3',
      control: '10700310#P4',
      duration: 313,
      lastHit: 141,
      ready: 141,
    })
    expect(comboOf('107003', abiSpecial)).toBe('107003-heavy-第三型')
    const abiSpecialBase = computeRotationCombat(dataset, membersOf('107003'), 'z')
      .modes.full.actions[0]
    expect(abiSpecial.damage).toBeGreaterThan(abiSpecialBase.damage * 2)

    // 111001 法兰塔: a chase chain e→a→a→a maps to chase-1/2/3.
    const frantaChase = computeRotationCombat(dataset, membersOf('111001'), 'e a a a')
      .modes.full.actions
    expect(frantaChase[1]).toMatchObject({ form: '111001-chase-1', control: '11100105#P0' })
    expect(frantaChase[2]).toMatchObject({ form: '111001-chase-2', control: '11100105#P1' })
    expect(frantaChase[3]).toMatchObject({ form: '111001-chase-3', control: '11100105#P2' })
    expect(comboOf('111001', frantaChase[1])).toBe('111001-chase-1')
    expect(comboOf('111001', frantaChase[2])).toBe('111001-chase-2')
    expect(comboOf('111001', frantaChase[3])).toBe('111001-chase-3')
    expect(frantaChase[1].damage).toBeGreaterThan(0)
    expect(frantaChase[2].damage).toBeGreaterThan(frantaChase[1].damage)
    expect(frantaChase[3].damage).toBeGreaterThan(frantaChase[2].damage)

    // 101014 兰香子: r without a live coffin adds 315% ice damage; after e the
    // coffin already exists so r only upgrades it and adds no ice hit.
    const lanR = computeRotationCombat(dataset, membersOf('101014'), 'r')
      .modes.full.actions[0]
    expect(lanR.stateDamage).toBeGreaterThan(0)
    expect(lanR.states?.['木棺']).toBeGreaterThan(0)
    expect(lanR.notes).toContain('无木棺·星决追加冰伤')
    const lanER = computeRotationCombat(dataset, membersOf('101014'), 'e r')
      .modes.full.actions[1]
    expect(lanER.stateDamage).toBe(0)

    // 108003 米蒂: z2 / z3 detonate the lightning ball for 6 / 12 × 16.8%.
    const meetiZ = computeRotationCombat(dataset, membersOf('108003'), 'z1 z2 z3')
      .modes.full.actions
    expect(meetiZ[0].stateDamage).toBe(0)
    expect(meetiZ[1].stateDamage).toBeGreaterThan(0)
    expect(meetiZ[2].stateDamage).toBeGreaterThan(meetiZ[1].stateDamage)
    expect(meetiZ[1].notes).toContain('闪电球（额外雷伤）')
    expect(meetiZ[2].notes).toContain('闪电球（额外雷伤）')
    const meetiXudian = computeRotationCombat(dataset, membersOf('108003'), 'e z3')
      .modes.full.actions[1]
    const meetiPlainZ3 = computeRotationCombat(dataset, membersOf('108003'), 'z3')
      .modes.full.actions[0]
    expect(meetiXudian.stateDamage).toBeGreaterThan(meetiPlainZ3.stateDamage)
    expect(meetiXudian.notes).toContain('蓄电·额外两箭')
    expect(meetiPlainZ3.notes).not.toContain('蓄电·额外两箭')

    // 107001 西芙莉雅: the heavy that clears the 4th 绽放 stack adds 168% wood.
    const symphoria = computeRotationCombat(
      dataset,
      membersOf('107001'),
      'a1 a2 a3 a1 a2 a3 z z z',
    ).modes.full.actions
    // Every heavy also carries Lumi's 53% response (stateDamage > 0); the
    // extra 168% bloom note only appears when the 4th stack is cleared.
    expect(symphoria[6].notes).not.toContain('绽放爆发（额外木伤）')
    expect(symphoria[7].notes).not.toContain('绽放爆发（额外木伤）')
    expect(symphoria[8].stateDamage).toBeGreaterThan(0)
    expect(symphoria[8].notes).toContain('绽放爆发（额外木伤）')
    expect(symphoria[8].notes).toContain('露米·重击响应')
    expect(symphoria[8].stateDamage).toBeGreaterThan(symphoria[7].stateDamage)
    const symphoriaE = computeRotationCombat(dataset, membersOf('107001'), 'e')
      .modes.full.actions[0]
    expect(symphoriaE.stateDamage).toBeGreaterThan(0)
    expect(symphoriaE.notes).toContain('露米·星鸣技响应')

    // 199008 枫糖: r creates a 10 s array (10 × 20% light) counted as one
    // synthetic state damage bundle on the r action.
    const fengtangR = computeRotationCombat(dataset, membersOf('199008'), 'r')
      .modes.full.actions[0]
    expect(fengtangR.stateDamage).toBeGreaterThan(0)
    expect(fengtangR.notes).toContain('法阵（额外光伤）')

    // 109002 夏儿: e grants 勇毅 -> z is 重击·第二型; the next a is a5.
    const shalle = computeRotationCombat(dataset, membersOf('109002'), 'e z a')
    const shalleZ = shalle.modes.full.actions[1]
    expect(shalle.modes.full.actions[2]).toMatchObject({
      kind: 'a',
      stage: 5,
      control: '10900204',
    })
    expect(shalleZ).toMatchObject({
      form: '109002-heavy-second',
      startFrame: 91,
      endFrame: 194,
    })
    expect(comboOf('109002', shalleZ)).toBe('109002-heavy-second')
    const shalleBase = computeRotationCombat(dataset, membersOf('109002'), 'z')
      .modes.full.actions[0]
    expect(comboOf('109002', shalleBase)).toBe('109002-heavy')
    expect(shalleZ.damage).toBeGreaterThan(shalleBase.damage)
    // The form does not invent marks or overload: e grants no mark and the
    // 投枪 has no spend rule, so its resource state equals the base heavy's.
    expect(shalleZ.marks).toEqual(shalleBase.marks)
    expect(shalleZ.overloadCount).toBe(shalleBase.overloadCount)
  }, 120_000)

  it('replays 寒悠悠 灼灼 and 星决·沐星雨 as timed overload strength', () => {
    const members = (ids: string[]) => solveTeam(dataset, ids.map(request)).solutions[0].members
    const hanyouyouOverloadBuffs = (notation: string) => {
      const actions = computeRotationCombat(dataset, members(['101003', '108002']), notation)
        .modes.full.actions
      return actions.filter((action) => action.slotIndex === 1 && action.kind === 'r').pop()!
    }
    const base = hanyouyouOverloadBuffs('|2 x e z2 r')
    const oneStack = hanyouyouOverloadBuffs('e z z |2 x e z2 r')
    const withStar = hanyouyouOverloadBuffs('r |2 x e z2 r')
    expect(base.overloadDamage).toBeCloseTo(3246.249, 3)
    expect(oneStack.overloadDamage).toBeCloseTo(3429.024, 3)
    expect(withStar.overloadDamage).toBeCloseTo(3977.347, 3)
    expect(oneStack.overloadDamage).toBeGreaterThan(base.overloadDamage)
    expect(withStar.overloadDamage).toBeGreaterThan(oneStack.overloadDamage)
  })
})

describe('exact extra state-damage forms', () => {
  const character = (id: string) => dataset.characters.find((entry) => entry.id === id)!
  const form = (characterId: string, formId: string) =>
    rotationDamageCombos(character(characterId)).forms?.[formId]

  it('uses client element multipliers for the extra state-damage forms', () => {
    expect(form('101003', '101003-firework-detonation')?.multipliers.at(-1)).toBe(157.5)
    expect(form('101003', '101003-firework-detonation')?.hitCount).toBe(5)
    expect(form('101014', '101014-r-second-ice')?.multipliers.at(-1)).toBe(315)
    expect(form('101014', '101014-r-second-ice')?.hitParts?.map((part) => part.count)).toEqual([1, 3])
    expect(form('101014', '101014-r-second-ice')?.hitParts?.map((part) => part.multipliers.at(-1))).toEqual([
      157.5, 52.5,
    ])
    expect(form('108003', '108003-lightning-ball-2')?.multipliers.at(-1)).toBe(100.8)
    expect(form('108003', '108003-lightning-ball-3')?.multipliers.at(-1)).toBe(201.6)
    expect(form('107001', '107001-bloom-burst')?.multipliers.at(-1)).toBe(168)
    expect(form('107001', '107001-lumi-heavy')?.multipliers.at(-1)).toBe(52.5)
    expect(form('107001', '107001-lumi-e')?.multipliers.at(-1)).toBe(252)
    expect(form('199008', '199008-r-array')?.multipliers.at(-1)).toBe(200)
  })

  it('keeps the undocumented xudian arrow bundle as the only scaled state extra', () => {
    expect(form('108003', '108003-xudian-arrows')?.hitParts).toBeUndefined()
    expect(form('108003', '108003-xudian-arrows')?.multipliers.at(-1)).toBe(403.2)
  })
})


describe('103002 — 弹药、红温与强化普攻', () => {
  const ruby = dataset.characters.find((entry) => entry.id === '103002')!
  const resources = (notation: string, grade = 0) => {
    const actions = computeRotationTimelines(['103002'], notation, [grade]).modes.full.actions
    return rotationActionResources(actions, [ruby], [grade])
  }

  it('gains ammo/red-warm from z, consumes fire on e and ammo on enhanced normal stages', () => {
    const result = resources('z e a a')
    expect(result[0]).toMatchObject({
      ammoBefore: 0,
      ammoAfter: 1,
      redWarmBefore: 0,
      redWarmAfter: 1,
    })
    expect(result[0].marks).toContainEqual({ element: '火', before: 0, after: 1, delta: 1 })
    expect(result[1]).toMatchObject({
      ammoBefore: 1,
      ammoAfter: 12,
      redWarmBefore: 1,
      redWarmAfter: 1,
      overloadCount: 1,
      overloadElement: '火',
    })
    expect(result[1].marks).toContainEqual({ element: '火', before: 1, after: 0, delta: -1 })
    expect(result[2]).toMatchObject({
      ammoBefore: 12,
      ammoAfter: 11,
      redWarmBefore: 1,
      redWarmAfter: 2,
    })
    expect(result[3]).toMatchObject({
      ammoBefore: 11,
      ammoAfter: 10,
      redWarmBefore: 2,
      redWarmAfter: 3,
    })
    // A plain a without ammo/trigger does not consume ammo or add red-warm.
    const plain = resources('a a a')
    expect(plain.every((entry) => (entry.ammoBefore ?? 0) === 0 && (entry.ammoAfter ?? 0) === 0)).toBe(true)
    expect(plain.every((entry) => (entry.redWarmAfter ?? 0) === 0)).toBe(true)
  })

  it('opens 无限弹药 from r marks, applies G2 duration and G4 red-warm cap, and skips ammo use', () => {
    const base = resources('z r')
    expect(base[0]).toMatchObject({ ammoAfter: 1, redWarmAfter: 1 })
    expect(base[1]).toMatchObject({
      ammoBefore: 1,
      ammoAfter: 12,
      redWarmBefore: 1,
      redWarmAfter: 6,
      overloadCount: 1,
      overloadElement: '火',
    })
    expect(base[1].infiniteAmmoSeconds).toBeCloseTo(5, 6)
    const g2 = resources('z r', 2)
    expect(g2[1].infiniteAmmoSeconds).toBeCloseTo(7, 6)
    const g4 = resources('z r', 4)
    expect(g4[1].redWarmAfter).toBe(9)
    const afterR = resources('z r a')
    expect(afterR[2]).toMatchObject({
      ammoBefore: 12,
      ammoAfter: 12,
      redWarmBefore: 6,
      redWarmAfter: 6,
    })
  })

  it('scales the G6 enhanced-normal grade bonus across the 12 stages exactly once', () => {
    const combos = rotationDamageCombos(ruby)
    const stage1 = combos.forms?.['103002-normal-enhanced-1']
    const stage12 = combos.forms?.['103002-normal-enhanced-12']
    const g1Stage7 = combos.forms?.['103002-g1-normal-enhanced-7']
    expect(stage1).toMatchObject({ hitCount: 3, multipliers: expect.any(Array) })
    expect(stage1?.multipliers.at(-1)).toBe(126)
    expect(stage12?.multipliers.at(-1)).toBe(336)
    expect(stage12?.hitCount).toBe(4)
    expect(stage12?.hitParts?.[0]).toMatchObject({ count: 4 })
    expect(stage12?.hitParts?.[0].multipliers.at(-1)).toBe(84)
    expect(stage12?.gradeBonuses?.[0].value).toBeCloseTo(50.4, 6)
    expect(stage1?.gradeBonuses?.[0].value).toBeCloseTo(18.9, 6)
    expect(stage12?.gradeBonuses?.[0].multiplierValues?.at(-1)).toBeCloseTo(50.4, 6)
    expect(g1Stage7?.multipliers.at(-1)).toBe(168)
  })

  it('surfaces ammo/red-warm notes in the combat result and uses enhanced form damage', () => {
    const solved = solveTeam(dataset, [{ ...request('103002'), grade: 0 }])
    const result = computeRotationCombat(dataset, solved.solutions[0].members, 'z e a a')
    const actions = result.modes.full.actions
    expect(result.normalized).toBe('z e a a')
    expect(actions[2]).toMatchObject({ form: '103002-normal-enhanced-1' })
    expect(actions[1].notes.some((note) => note.startsWith('超限：火'))).toBe(true)
    expect(actions[2].notes).toContain('弹药 12→11，红温 1→2 层')
    expect(actions[3].notes).toContain('弹药 11→10，红温 2→3 层')
    expect(actions[2].damage).toBeGreaterThan(0)
  })
})
