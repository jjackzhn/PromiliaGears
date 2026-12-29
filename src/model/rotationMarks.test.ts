import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset, OptimizeRequest } from './types'
import { solveTeam } from './team'
import {
  computeRotationCombat,
  rotationActionResources,
  type RotationActionResources,
} from './rotationCombat'
import {
  computeRotationTimelines,
  type RotationTimedAction,
} from './rotationTimeline'
import {
  ROTATION_MARK_AUDIT_EVENTS,
  ROTATION_MARK_ELEMENTS,
  ROTATION_MARK_RULES,
  applyRotationMarkRules,
  createRotationMarkState,
  type RotationMarkOverload,
  type RotationMarkState,
} from './rotationMarkRules'
import { buildCustomRotationCharacters } from './rotationScoring'

const dataset = datasetJson as unknown as Dataset

/** Mark-event counts from the marks-resources audit (all 105 rows, 24 characters). */
const AUDIT_EVENT_COUNTS: Record<string, number> = {
  '101003': 5,
  '101007': 5,
  '101008': 5,
  '101010': 10,
  '101014': 5,
  '102001': 3,
  '103002': 4,
  '104001': 4,
  '107001': 8,
  '107002': 3,
  '107003': 3,
  '108001': 6,
  '108002': 5,
  '108003': 4,
  '108005': 3,
  '109001': 6,
  '109002': 3,
  '111001': 3,
  '112001': 4,
  '112002': 2,
  '199001': 3,
  '199002': 3,
  '199003': 4,
  '199008': 4,
}

const ORIGINAL_IDS = ['104001', '199003', '108002']

function request(characterId: string, grade = 6): OptimizeRequest {
  return {
    characterId,
    grade,
    soulId: null,
    level: 100,
    mode: 'max',
    includeConditionalBuffs: false,
    fullCoverageBuffKeys: [],
  }
}

function character(id: string) {
  const found = dataset.characters.find((entry) => entry.id === id)
  if (!found) throw new Error(`未找到角色 ${id}`)
  return found
}

function mark(resource: RotationActionResources, element: string) {
  const entry = resource.marks.find((candidate) => candidate.element === element)
  expect(entry, `缺少 ${element} 印记列`).toBeDefined()
  return entry!
}

function resourcesFor(id: string, notation: string, grade = 6) {
  const actions = computeRotationTimelines([id], notation).modes.full.actions
  return rotationActionResources(actions, [character(id)], [grade])
}

function partyResources(
  ids: string[],
  notation: string,
  grades: number[],
  options?: { sharedMarks?: boolean },
) {
  const actions = computeRotationTimelines(ids, notation).modes.full.actions
  return {
    actions,
    resources: rotationActionResources(actions, ids.map(character), grades, options),
  }
}

function actionOnSlot(
  actions: RotationTimedAction[],
  resources: RotationActionResources[],
  slotIndex: number,
  predicate: (action: RotationTimedAction) => boolean = () => true,
) {
  const index = actions.findIndex(
    (action) => action.slotIndex === slotIndex && predicate(action),
  )
  expect(index, `slot ${slotIndex} 上没有匹配动作`).toBeGreaterThanOrEqual(0)
  return { action: actions[index], resource: resources[index], index }
}

function applyDirect(id: string, action: RotationTimedAction, state: RotationMarkState, time: number) {
  const overloads = new Map<string, RotationMarkOverload>()
  applyRotationMarkRules({
    characterId: id,
    grade: 0,
    action,
    time,
    hits: 1,
    state,
    team: {},
    overloads,
  })
  return overloads
}

describe('rotation mark rules — coverage ledger', () => {
  it('accounts for all 105 audited mark events of the 24 characters', () => {
    const ids = Object.keys(ROTATION_MARK_AUDIT_EVENTS).sort()
    expect(ids).toEqual(Object.keys(AUDIT_EVENT_COUNTS).sort())
    const seen = new Set<string>()
    const totals: Record<string, number> = { modelled: 0, partial: 0, unmodelled: 0, bespoke: 0 }
    let count = 0
    for (const [characterId, events] of Object.entries(ROTATION_MARK_AUDIT_EVENTS)) {
      expect(events).toHaveLength(AUDIT_EVENT_COUNTS[characterId])
      for (const event of events) {
        expect(event.id.startsWith(`${characterId}-`)).toBe(true)
        expect(seen.has(event.id)).toBe(false)
        seen.add(event.id)
        expect(['gain', 'spend', 'condition']).toContain(event.op)
        expect(totals[event.status], event.status).toBeDefined()
        totals[event.status] += 1
        if (event.status === 'partial' || event.status === 'unmodelled') {
          expect(event.reason, `${event.id} 缺少未覆盖原因`).toBeTruthy()
        }
        if (event.status === 'bespoke') expect(ORIGINAL_IDS).toContain(characterId)
        count += 1
      }
    }
    expect(count).toBe(105)
    expect(seen.size).toBe(105)
    expect(totals).toEqual({ modelled: 84, partial: 8, unmodelled: 2, bespoke: 11 })
    expect(
      ROTATION_MARK_AUDIT_EVENTS['108002'].filter((event) => event.status === 'unmodelled'),
    ).toEqual([])
  })

  it('defines rules and tracked elements for exactly the 21 generic characters', () => {
    const generic = Object.keys(AUDIT_EVENT_COUNTS)
      .filter((id) => !ORIGINAL_IDS.includes(id))
      .sort()
    expect(Object.keys(ROTATION_MARK_RULES).sort()).toEqual(generic)
    expect(Object.keys(ROTATION_MARK_ELEMENTS).sort()).toEqual(generic)
    for (const id of generic) {
      expect(ROTATION_MARK_RULES[id].length, id).toBeGreaterThan(0)
    }
    expect(ROTATION_MARK_ELEMENTS['199001']).toEqual([])
    expect(ROTATION_MARK_ELEMENTS['199002']).toEqual([])
  })

  it('keeps overload and mark summaries internally consistent for every basic loop', () => {
    for (const id of dataset.characters.map((entry) => entry.id)) {
      const resources = resourcesFor(id, 'a e r x z s', 6)
      for (const resource of resources) {
        const total = resource.overloads.reduce((sum, entry) => sum + entry.count, 0)
        expect(total, id).toBe(resource.overloadCount)
        if (resource.overloadCount > 0) {
          expect(resource.overloads.length, id).toBeGreaterThan(0)
          expect(resource.overloadElement, id).toBe(resource.overloads[0].element)
          for (const entry of resource.overloads) {
            expect(entry.count).toBeGreaterThan(0)
            expect(entry.marks).toBeGreaterThan(0)
          }
        } else {
          expect(resource.overloadElement, id).toBeUndefined()
        }
        for (const entry of resource.marks) {
          expect(entry.delta).toBe(entry.after - entry.before)
          expect(entry.after).toBeGreaterThanOrEqual(0)
        }
        if (resource.states) {
          for (const [name, value] of Object.entries(resource.states)) {
            expect(Number.isFinite(value), `${id}:${name}`).toBe(true)
            if (name !== '护盾') expect(value, `${id}:${name}`).toBeGreaterThanOrEqual(-1)
          }
        }
      }
    }
  })
})

describe('101003 — e arms one z2 grant; r and x are plain gains', () => {
  it('does not consume the pending grant on z1 and grants it on the next z2', () => {
    // After e, a bare z only casts z1 and keeps the pending z2 grant armed.
    const one = resourcesFor('101003', 'e z', 6)
    expect(mark(one[0], '火')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(mark(one[1], '火')).toMatchObject({ before: 1, after: 1, delta: 0 })
    expect(one.every((resource) => resource.overloadCount === 0)).toBe(true)

    // The second consecutive heavy is z2 and consumes the pending grant once.
    const chain = resourcesFor('101003', 'e z z', 6)
    expect(mark(chain[2], '火')).toMatchObject({ before: 1, after: 2, delta: 1 })
    const fullChain = resourcesFor('101003', 'e z z z z', 6)
    expect(mark(fullChain[2], '火')).toMatchObject({ before: 1, after: 2, delta: 1 })
    expect(mark(fullChain[4], '火')).toMatchObject({ before: 2, after: 2, delta: 0 })

    // Waiting past the e cooldown with zz loops still allows the next e; its
    // following zz chain is what grants the next z2 fire mark.
    const afterCooldown = resourcesFor('101003', 'e ' + 'z z '.repeat(20) + 'e z z', 6)
    expect(mark(afterCooldown.at(-1)!, '火').delta).toBe(1)
  })

  it('grants 3 fire on r (upper bound assumption) and 1 on x', () => {
    const burst = resourcesFor('101003', 'r x', 0)
    expect(mark(burst[0], '火')).toMatchObject({ before: 0, after: 3, delta: 3 })
    expect(mark(burst[1], '火')).toMatchObject({ before: 3, after: 4, delta: 1 })
  })
})

describe('101010 — 缘结值 gauge, 与君结缘 state and multi-element r', () => {
  it('adds gauge per heavy hit and triggers 与君结缘 on the hit that fills 100', () => {
    const g6 = resourcesFor('101010', 'z z', 6)
    expect(g6[0].states?.['缘结值']).toBe(56)
    expect(mark(g6[0], '风')).toMatchObject({ before: 0, after: 0 })
    expect(g6[1].states?.['与君结缘']).toBe(600)
    expect(g6[1].states?.['缘结值']).toBeUndefined()
    expect(mark(g6[1], '风')).toMatchObject({ before: 0, after: 2, delta: 2 })

    const g0 = resourcesFor('101010', 'z z z', 0)
    expect(g0[0].states?.['缘结值']).toBe(35)
    expect(g0[1].states?.['缘结值']).toBe(70)
    expect(mark(g0[1], '风')).toMatchObject({ before: 0, after: 0 })
    expect(g0[2].states?.['与君结缘']).toBe(600)
    expect(mark(g0[2], '风')).toMatchObject({ before: 0, after: 2, delta: 2 })

    const a5 = resourcesFor('101010', 'a1 a2 a3 a4 a5', 0)
    expect(mark(a5[4], '风')).toMatchObject({ before: 0, after: 1, delta: 1 })
  })

  it('spends up to 3 风 and 3 光 on r with one overload per mark, G4 light gained first', () => {
    const g6 = resourcesFor('101010', 'z z r', 6)
    const r = g6[2]
    expect(r.overloadCount).toBe(3)
    expect(r.overloadElement).toBe('风')
    expect(r.overloads).toEqual([
      { element: '风', count: 2, marks: 2 },
      { element: '光', count: 1, marks: 1 },
    ])
    expect(mark(r, '风')).toMatchObject({ before: 2, after: 0, delta: -2 })
    // G4's +1 光 happens before the same-cast spend: net zero, one overload.
    expect(mark(r, '光')).toMatchObject({ before: 0, after: 0, delta: 0 })
    expect(r.states?.['与君结缘']).toBe(600)

    const g0 = resourcesFor('101010', 'z z z r', 0)
    const r0 = g0[3]
    expect(r0.overloadCount).toBe(2)
    expect(r0.overloads).toEqual([{ element: '风', count: 2, marks: 2 }])
  })

  it('x gains 风 only at G2 and then spends one for a per-mark overload', () => {
    const g6 = resourcesFor('101010', 'x', 6)
    expect(g6[0].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])
    expect(mark(g6[0], '风')).toMatchObject({ before: 0, after: 0, delta: 0 })

    const g0 = resourcesFor('101010', 'x', 0)
    expect(g0[0].overloadCount).toBe(0)
    expect(mark(g0[0], '风')).toMatchObject({ before: 0, after: 0, delta: 0 })
  })

  it('shares marks across the input party by default and can isolate pools explicitly', () => {
    const shared = partyResources(['112002', '101010'], 'e |2 e', [0, 0])
    const sharedE = actionOnSlot(
      shared.actions,
      shared.resources,
      1,
      (action) => action.kind === 'e',
    )
    expect(sharedE.resource.overloads).toEqual([{ element: '光', count: 1, marks: 1 }])
    expect(mark(sharedE.resource, '光')).toMatchObject({ before: 1, after: 0, delta: -1 })

    const privatePool = partyResources(['112002', '101010'], 'e |2 e', [0, 0], {
      sharedMarks: false,
    })
    const privateE = actionOnSlot(
      privatePool.actions,
      privatePool.resources,
      1,
      (action) => action.kind === 'e',
    )
    expect(privateE.resource.overloadCount).toBe(0)
  })
})

describe('103002 — 10s fire cooldown and independent 雷/火 r costs', () => {
  it('gains 火 from z only when the 10s 火印冷却 has elapsed', () => {
    const blocked = resourcesFor('103002', 'z e z', 6)
    expect(mark(blocked[0], '火')).toMatchObject({ before: 0, after: 1 })
    expect(blocked[0].states?.['火印冷却']).toBe(600)
    expect(blocked[1].overloads).toEqual([{ element: '火', count: 1, marks: 1 }])
    expect(mark(blocked[2], '火')).toMatchObject({ before: 0, after: 0, delta: 0 })
    expect(blocked[2].overloadCount).toBe(0)
    expect(blocked[2].states?.['火印冷却']).toBeGreaterThan(0)

    // The first z hit is at game frame 18; this z hit is at frame 639.
    const ready = resourcesFor('103002', 'z e r r ' + 'a '.repeat(8) + 'e z', 6)
    expect(mark(ready[13], '火')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(ready[13].overloadCount).toBe(0)
    expect(ready[13].states?.['火印冷却']).toBe(600)
  })

  it('spends one 火 on r when only fire is held', () => {
    const r = resourcesFor('103002', 'z r', 6)[1]
    expect(r.overloads).toEqual([{ element: '火', count: 1, marks: 1 }])
    expect(r.overloadCount).toBe(1)
  })

  it('spends 1 雷 and 1 火 on r when a shared pool provides 雷', () => {
    const { actions, resources } = partyResources(['108003', '103002'], 'e |2 z r', [0, 0], {
      sharedMarks: true,
    })
    const r = actionOnSlot(actions, resources, 1, (action) => action.kind === 'r')
    expect(r.resource.overloads).toEqual([
      { element: '雷', count: 1, marks: 1 },
      { element: '火', count: 1, marks: 1 },
    ])
    expect(r.resource.overloadCount).toBe(2)
    expect(r.resource.overloadElement).toBe('雷')
  })
})

describe('108005 — shield-gated e spend and e gain after the spend', () => {
  it('does not spend on e without a shield, and shows both e gains stack', () => {
    const r = resourcesFor('108005', 'e ' + 'a '.repeat(24) + 'e', 0)
    expect(mark(r[0], '地')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(mark(r.at(-1)!, '地')).toMatchObject({ before: 1, after: 2, delta: 1 })
    expect(r.at(-1)!.overloadCount).toBe(0)
  })

  it('spends 地 on e only while 护盾 from z or r is active', () => {
    const fromZ = resourcesFor('108005', 'z e ' + 'z '.repeat(9) + 'e', 0)
    expect(fromZ[0].states?.['护盾']).toBe(1440)
    expect(fromZ[1].overloadCount).toBe(0)
    expect(mark(fromZ[1], '地')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(fromZ[11].overloads).toEqual([{ element: '地', count: 1, marks: 1 }])
    // Spend happens before the +1 地 gain: 1 − 1 + 1 = 1.
    expect(mark(fromZ[11], '地')).toMatchObject({ before: 1, after: 1, delta: 0 })

    const fromR = resourcesFor('108005', 'r e', 0)
    expect(fromR[0].states?.['护盾']).toBe(1440)
    expect(mark(fromR[0], '地')).toMatchObject({ before: 0, after: 1 })
    expect(fromR[1].overloads).toEqual([{ element: '地', count: 1, marks: 1 }])
    expect(mark(fromR[1], '地')).toMatchObject({ before: 1, after: 1, delta: 0 })
  })

  it('keeps a permanent shield at G1', () => {
    const r = resourcesFor('108005', 'z', 1)
    expect(r[0].states?.['护盾']).toBe(-1)
    expect(r[0].overloadCount).toBe(0)
  })
})

describe('109001 — 璀璨 gate, e cost and per-element r', () => {
  it('spends 雷 on e, then on a4 only while 璀璨 is active', () => {
    const r = resourcesFor(
      '109001',
      'a1 a2 a3 a4 a5 a1 a2 a3 a4 a5 e a1 a2 a3 a4',
      0,
    )
    expect(mark(r[4], '雷')).toMatchObject({ before: 0, after: 1 })
    expect(mark(r[9], '雷')).toMatchObject({ before: 1, after: 2 })
    expect(r[10].overloads).toEqual([{ element: '雷', count: 1, marks: 1 }])
    expect(mark(r[10], '雷')).toMatchObject({ before: 2, after: 1 })
    expect(r[10].states?.['璀璨']).toBe(480)
    expect(r[14].overloads).toEqual([{ element: '雷', count: 1, marks: 1 }])
    expect(mark(r[14], '雷')).toMatchObject({ before: 1, after: 0 })
    expect(r[14].states?.['璀璨']).toBeGreaterThan(0)
  })

  it('stops the a4 spend after 璀璨 expires even though 雷 is still held', () => {
    const r = resourcesFor(
      '109001',
      'a1 a2 a3 a4 a5 e a1 a2 a3 a4 a5 a1 a2 a3 a4',
      0,
    )
    expect(r[5].overloads).toEqual([{ element: '雷', count: 1, marks: 1 }])
    expect(r[5].states?.['璀璨']).toBe(480)
    // a5 at game frame 842 still sees 璀璨; a4 at frame 1093 is 661 frames later.
    expect(mark(r[10], '雷')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(mark(r[14], '雷')).toMatchObject({ before: 1, after: 1, delta: 0 })
    expect(r[14].overloadCount).toBe(0)
    expect(r[14].states?.['璀璨']).toBeUndefined()
  })

  it('x spends one 雷 only while 璀璨 is active', () => {
    const x = computeRotationTimelines(['109001'], 'e x').modes.full.actions[1]
    const state = createRotationMarkState()
    state.marks['雷'] = 1
    const inactive = applyDirect('109001', x, state, 0)
    expect(inactive.size).toBe(0)
    expect(state.marks['雷']).toBe(1)
    state.timers['璀璨'] = 60
    const active = applyDirect('109001', x, state, 0)
    expect(active.get('雷')).toEqual({ element: '雷', count: 1, marks: 1 })
    expect(state.marks['雷']).toBe(0)
  })

  it('r consumes up to 2 雷 and 2 风, one overload per element with all its marks', () => {
    const { actions, resources } = partyResources(
      ['111001', '109001'],
      // After the switch 109001's auto x would turn a bare a into chase;
      // put a z first so the following a1..a5 stay the normal chain.
      'e |2 z a1 a2 a3 a4 a5 r',
      [6, 0],
      { sharedMarks: true },
    )
    const r = actionOnSlot(actions, resources, 1, (action) => action.kind === 'r')
    expect(r.resource.overloads).toEqual([
      { element: '雷', count: 1, marks: 1 },
      { element: '风', count: 1, marks: 2 },
    ])
    expect(r.resource.overloadCount).toBe(2)
    expect(mark(r.resource, '雷')).toMatchObject({ before: 1, after: 0 })
    expect(mark(r.resource, '风')).toMatchObject({ before: 2, after: 0 })

    const partial = resourcesFor('109001', 'a1 a2 a3 a4 a5 r', 0)[5]
    expect(partial.overloads).toEqual([{ element: '雷', count: 1, marks: 1 }])
  })

  it('the x → a chase grants 璀璨 for 8 seconds', () => {
    const r = resourcesFor('109001', 'x a', 0)
    expect(r[0].overloads).toEqual([])
    expect(r[1].states?.['璀璨']).toBe(480)
    expect(r[1].overloads).toEqual([])
  })
})

describe('112001 — single-element choices and per-mark overloads', () => {
  it('r spends only one element and only as many as held (1 or 2 per mark)', () => {
    const one = resourcesFor('112001', 'e r r', 6)
    expect(mark(one[0], '雷')).toMatchObject({ before: 0, after: 1 })
    expect(mark(one[0], '暗')).toMatchObject({ before: 0, after: 1 })
    expect(one[1].overloads).toEqual([{ element: '雷', count: 1, marks: 1 }])
    expect(mark(one[1], '雷')).toMatchObject({ before: 1, after: 0 })
    expect(mark(one[1], '暗')).toMatchObject({ before: 1, after: 1 })
    expect(one[2].overloads).toEqual([{ element: '暗', count: 1, marks: 1 }])
    expect(mark(one[2], '暗')).toMatchObject({ before: 1, after: 0 })

    const two = resourcesFor('112001', 'e ' + 'a '.repeat(24) + 'e r', 6)
    expect(two[26].overloads).toEqual([{ element: '雷', count: 2, marks: 2 }])
    expect(two[26].overloadCount).toBe(2)
    expect(two[26].overloadElement).toBe('雷')
    expect(mark(two[26], '雷')).toMatchObject({ before: 2, after: 0 })
    expect(mark(two[26], '暗')).toMatchObject({ before: 2, after: 2 })
  })

  it('spends marks in the derived second and third heavy forms', () => {
    const z2 = resourcesFor('112001', 'e z', 6)
    expect(z2[1].overloads).toEqual([{ element: '雷', count: 1, marks: 1 }])
    expect(mark(z2[1], '雷')).toMatchObject({ before: 1, after: 0 })
    expect(mark(z2[1], '暗')).toMatchObject({ before: 1, after: 1 })

    // A delayed second e raises 雷 and 暗 to 2 each; r spends the 2 雷,
    // leaving 2 暗, and r → z is the third form consuming both 暗 marks.
    const z3 = resourcesFor('112001', 'e ' + 'a '.repeat(24) + 'e r z', 6)
    expect(z3[26].overloads).toEqual([{ element: '雷', count: 2, marks: 2 }])
    expect(z3[27].overloads).toEqual([{ element: '暗', count: 2, marks: 2 }])
    expect(z3[27].overloadCount).toBe(2)
    expect(mark(z3[27], '暗')).toMatchObject({ before: 2, after: 0 })
  })
})

describe('199008 — 喵喵连击 state, e second stage timing and gains', () => {
  it('e gains 1 light, plus a second light inside 喵喵连击', () => {
    const plain = resourcesFor('199008', 'e', 0)
    expect(mark(plain[0], '光')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(plain[0].states).toBeUndefined()

    const combo = resourcesFor('199008', 'z e e', 0)
    expect(combo[0].states?.['喵喵连击']).toBe(600)
    expect(mark(combo[1], '光')).toMatchObject({ before: 0, after: 2, delta: 2 })
    expect(mark(combo[2], '光')).toMatchObject({ before: 2, after: 4, delta: 2 })
    expect(combo.every((resource) => resource.overloadCount === 0)).toBe(true)
  })

  it('r grants 2 光 + 1 木 and sets 喵喵连击; a following e is doubled', () => {
    const r = resourcesFor('199008', 'r e', 0)
    expect(r[0].states?.['喵喵连击']).toBe(600)
    expect(mark(r[0], '光')).toMatchObject({ before: 0, after: 2 })
    expect(mark(r[0], '木')).toMatchObject({ before: 0, after: 1 })
    expect(mark(r[1], '光')).toMatchObject({ before: 2, after: 4, delta: 2 })
  })

  it('x gains 1 光 without setting 喵喵连击', () => {
    const x = resourcesFor('199008', 'x', 0)[0]
    expect(mark(x, '光')).toMatchObject({ before: 0, after: 1 })
    expect(x.states?.['喵喵连击']).toBeUndefined()
  })
})

describe('199001 / 199002 — re-gain the party last mark', () => {
  for (const id of ['199001', '199002']) {
    it(`${id} gains the party's last obtained element on e, r and x`, () => {
      const { actions, resources } = partyResources(['101003', id], 'e |2 e r x', [6, 0])
      const e = actionOnSlot(actions, resources, 1, (action) => action.kind === 'e')
      const r = actionOnSlot(actions, resources, 1, (action) => action.kind === 'r')
      const x = actionOnSlot(actions, resources, 1, (action) => action.kind === 'x')
      // Default shared pool: 101003's 火印记 is still held by the party while
      // 199001/199002 re-gain the last obtained element on e, r and x.
      expect(mark(e.resource, '火').delta).toBe(1)
      expect(mark(r.resource, '火').delta).toBe(1)
      expect(mark(x.resource, '火').delta).toBe(1)
      expect(mark(e.resource, '火').before).toBeGreaterThanOrEqual(1)
      expect(e.resource.overloadCount + r.resource.overloadCount + x.resource.overloadCount).toBe(0)

      const alone = resourcesFor(id, 'e r x', 0)
      expect(alone.every((resource) => resource.marks.every((entry) => entry.after === 0))).toBe(
        true,
      )
      expect(alone.every((resource) => resource.overloadCount === 0)).toBe(true)
    })
  }
})

describe('107001 — 风语/风息/绽放 and per-element r', () => {
  it('builds 风语 per normal hit and triggers 风息 + 1 风 at 10 stacks', () => {
    const r = resourcesFor('107001', 'a1 a2 a3 a1 a2 a3 z z z', 0)
    expect(r[0].states?.['风语']).toBe(1)
    expect(r[1].states?.['风语']).toBe(3)
    expect(r[2].states?.['风语']).toBe(6)
    expect(r[4].states?.['风语']).toBe(9)
    expect(r[5].states?.['风息']).toBe(900)
    expect(r[5].states?.['风语']).toBeUndefined()
    expect(mark(r[5], '风')).toMatchObject({ before: 0, after: 1, delta: 1 })
  })

  it('stacks 绽放 only in 风息 and spends 1 风/木 on the bloom-triggering heavy', () => {
    const r = resourcesFor('107001', 'a1 a2 a3 a1 a2 a3 z z z', 0)
    expect(r[6].states?.['绽放']).toBe(2)
    expect(r[7].states?.['绽放']).toBe(4)
    expect(r[7].overloadCount).toBe(0)
    expect(mark(r[7], '风')).toMatchObject({ before: 1, after: 1 })
    expect(r[8].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])
    expect(mark(r[8], '风')).toMatchObject({ before: 1, after: 0 })
    expect(r[8].states?.['绽放']).toBe(1)

    const notYet = resourcesFor('107001', 'a1 a2 a3 a1 a2 a3 z z', 0)
    expect(notYet[7].states?.['绽放']).toBe(4)
    expect(notYet[7].overloadCount).toBe(0)
    expect(mark(notYet[7], '风')).toMatchObject({ before: 1, after: 1 })

    const noBreath = resourcesFor('107001', 'z z z', 0)
    expect(noBreath.every((resource) => resource.overloadCount === 0)).toBe(true)
    expect(noBreath.every((resource) => resource.states === undefined)).toBe(true)
  })

  it('r spends up to 2 of each element for ONE overload per element', () => {
    const onlyWood = resourcesFor('107001', 'x x r', 4)
    expect(mark(onlyWood[1], '木')).toMatchObject({ before: 1, after: 2 })
    expect(onlyWood[2].overloads).toEqual([{ element: '木', count: 1, marks: 2 }])
    expect(mark(onlyWood[2], '木')).toMatchObject({ before: 2, after: 0 })
    expect(onlyWood[2].overloadCount).toBe(1)
  })

  it('G4 gains 1 木 after spending 风 and can spend it for an extra overload', () => {
    const g4 = partyResources(['111001', '107001'], 'e |2 x r', [6, 4], { sharedMarks: true })
    const g4r = actionOnSlot(g4.actions, g4.resources, 1, (action) => action.kind === 'r')
    expect(g4r.resource.overloads).toEqual([
      { element: '风', count: 1, marks: 2 },
      { element: '木', count: 2, marks: 2 },
    ])
    expect(g4r.resource.overloadCount).toBe(3)
    expect(mark(g4r.resource, '木')).toMatchObject({ before: 1, after: 0 })
    expect(mark(g4r.resource, '风')).toMatchObject({ before: 2, after: 0 })

    const g0 = partyResources(['111001', '107001'], 'e |2 x r', [6, 0], { sharedMarks: true })
    const g0r = actionOnSlot(g0.actions, g0.resources, 1, (action) => action.kind === 'r')
    expect(g0r.resource.overloads).toEqual([
      { element: '风', count: 1, marks: 2 },
      { element: '木', count: 1, marks: 1 },
    ])
  })

  it('G1 e gains 风 and e can spend 木 after the gain', () => {
    const g1 = resourcesFor('107001', 'x e', 1)
    expect(mark(g1[1], '风')).toMatchObject({ before: 0, after: 1 })
    expect(g1[1].overloads).toEqual([{ element: '木', count: 1, marks: 1 }])
    expect(mark(g1[1], '木')).toMatchObject({ before: 1, after: 0 })
    const g0 = resourcesFor('107001', 'e', 0)
    expect(mark(g0[0], '风')).toMatchObject({ before: 0, after: 0 })
  })
})

describe('108003 — 蓄电 state gates only the z3 extra mark', () => {
  it('e sets 蓄电 24s and z3 gains 雷 once, then clears the state', () => {
    const r = resourcesFor('108003', 'e z z', 0)
    expect(r[0].states?.['蓄电']).toBe(1440)
    expect(mark(r[0], '雷')).toMatchObject({ before: 0, after: 1 })
    expect(mark(r[1], '雷')).toMatchObject({ before: 1, after: 2 })
    expect(r[1].states?.['蓄电']).toBeUndefined()
    expect(mark(r[2], '雷')).toMatchObject({ before: 2, after: 2 })
    expect(r.every((resource) => resource.overloadCount === 0)).toBe(true)

    const withoutState = resourcesFor('108003', 'z', 0)
    expect(mark(withoutState[0], '雷')).toMatchObject({ before: 0, after: 0 })
  })

  it('r gains 3 雷 and refreshes 蓄电', () => {
    const r = resourcesFor('108003', 'r', 6)[0]
    expect(mark(r, '雷')).toMatchObject({ before: 0, after: 3 })
    expect(r.states?.['蓄电']).toBe(1440)
    expect(r.overloadCount).toBe(0)
  })
})

describe('101014 — 木棺 levels and the third-form impact counter', () => {
  it('e/r/x upgrade the coffin and r summons a second-form coffin when none exists', () => {
    const e = resourcesFor('101014', 'e', 0)[0]
    expect(e.states?.['木棺等级']).toBe(1)
    expect(e.states?.['木棺']).toBe(1080)
    expect(e.overloadCount).toBe(0)

    const g4 = resourcesFor('101014', 'e', 4)[0]
    expect(g4.states?.['木棺等级']).toBe(2)
    expect(mark(g4, '冰')).toMatchObject({ before: 0, after: 2, delta: 2 })

    const r = resourcesFor('101014', 'r', 0)[0]
    expect(r.states?.['木棺等级']).toBe(2)
    expect(mark(r, '暗')).toMatchObject({ before: 0, after: 2 })
    const upgraded = resourcesFor('101014', 'e r', 0)[1]
    expect(upgraded.states?.['木棺等级']).toBe(3)

    const a4 = resourcesFor('101014', 'e a1 a2 a3 a4', 0)[4]
    expect(a4.states?.['木棺等级']).toBe(2)
    const x = resourcesFor('101014', 'e x', 0)[1]
    expect(x.states?.['木棺等级']).toBe(2)
    expect(mark(x, '冰')).toMatchObject({ before: 1, after: 2 })
  })

  it('third-form ticks: every second impact grants +1 冰 (game time, 3s interval)', () => {
    const r = resourcesFor('101014', 'e x x z z z z z z z z', 0)
    expect(r[2].states?.['木棺等级']).toBe(3)
    for (const index of [3, 4, 5, 6, 7]) {
      expect(mark(r[index], '冰')).toMatchObject({ before: 3, after: 3 })
    }
    // The first tick is on the sixth z; the second impact adds one 冰.
    expect(mark(r[8], '冰')).toMatchObject({ before: 3, after: 4, delta: 1 })
    expect(r.every((resource) => resource.overloadCount === 0)).toBe(true)
  })
})

describe('108001 — ember/fire spend on a5, derived heavy and r', () => {
  it('a5 spends 1 火 for one overload and 炽腾; x and e also set 炽腾', () => {
    const r = resourcesFor('108001', 'e a1 a2 a3 a4 a5 x z', 6)
    expect(mark(r[0], '火')).toMatchObject({ before: 0, after: 1 })
    expect(mark(r[0], '风')).toMatchObject({ before: 0, after: 1 })
    expect(r[0].states?.['炽腾']).toBe(900)
    expect(mark(r[5], '火')).toMatchObject({ before: 1, after: 0 })
    expect(r[5].overloads).toEqual([{ element: '火', count: 1, marks: 1 }])
    expect(r[5].states?.['炽腾']).toBe(900)
    expect(mark(r[6], '火')).toMatchObject({ before: 0, after: 1 })
    expect(r[6].states?.['炽腾']).toBe(900)
    // x grants 炽腾, so the following z is the derived heavy: it spends 1 火
    // for one overload and ends 炽腾.
    expect(r[7].overloads).toEqual([{ element: '火', count: 1, marks: 1 }])
    expect(mark(r[7], '火')).toMatchObject({ before: 1, after: 0 })
    expect(r[7].states?.['炽腾']).toBeUndefined()
  })

  it('the derived-heavy rule spends 1 火 while 炽腾 is active', () => {
    const r = resourcesFor('108001', 'e z', 6)
    expect(r[1].overloads).toEqual([{ element: '火', count: 1, marks: 1 }])
    expect(mark(r[1], '火')).toMatchObject({ before: 1, after: 0 })
    expect(r[1].states?.['炽腾']).toBeUndefined()
  })

  it('r spends up to 2 火 and 2 风 as one overload per element (all marks)', () => {
    const r = resourcesFor('108001', 'e ' + 'a a a a s '.repeat(3) + 'a a a a e r', 6)
    expect(mark(r[20], '火')).toMatchObject({ before: 1, after: 2 })
    expect(mark(r[20], '风')).toMatchObject({ before: 1, after: 2 })
    expect(r[21].overloads).toEqual([
      { element: '火', count: 1, marks: 2 },
      { element: '风', count: 1, marks: 2 },
    ])
    expect(r[21].overloadCount).toBe(2)
    expect(r[21].overloadElement).toBe('火')
    expect(mark(r[21], '火')).toMatchObject({ before: 2, after: 0 })
    expect(mark(r[21], '风')).toMatchObject({ before: 2, after: 0 })
  })

  it('G2 adds 风 to e', () => {
    expect(mark(resourcesFor('108001', 'e', 2)[0], '风')).toMatchObject({ before: 0, after: 1 })
    expect(mark(resourcesFor('108001', 'e', 1)[0], '风')).toMatchObject({ before: 0, after: 0 })
  })
})

describe('simple gain rules and remaining characters', () => {
  it('107002 r gains 木 + 风 before optionally spending one of them', () => {
    const r = resourcesFor('107002', 'r', 6)[0]
    expect(mark(r, '风')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(mark(r, '木')).toMatchObject({ before: 0, after: 0, delta: 0 })
    expect(r.overloads).toEqual([{ element: '木', count: 1, marks: 1 }])
    expect(mark(resourcesFor('107002', 'e', 0)[0], '风')).toMatchObject({
      before: 0,
      after: 1,
    })
  })

  it('107003 r spends the chosen element; 重击·第三型 spends 2 水/木 for one overload', () => {
    const r = resourcesFor('107003', 'e r', 6)
    expect(mark(r[0], '水')).toMatchObject({ before: 0, after: 2, delta: 2 })
    expect(r[1].overloads).toEqual([{ element: '水', count: 1, marks: 2 }])
    expect(r[1].overloadCount).toBe(1)
    expect(r[1].overloadElement).toBe('水')
    expect(mark(r[1], '水')).toMatchObject({ before: 2, after: 0, delta: -2 })
    expect(mark(r[1], '木')).toMatchObject({ before: 0, after: 0 })

    const third = resourcesFor('107003', 'e a1 a2 a3 z', 6)
    expect(third).toHaveLength(5)
    expect(third.at(-1)?.overloads).toEqual([{ element: '水', count: 1, marks: 2 }])
    expect(mark(third.at(-1)!, '水')).toMatchObject({ before: 2, after: 0 })
  })

  it('101007 derived heavy opens the enhanced e for 2 地印记', () => {
    const normal = resourcesFor('101007', 'e', 6)[0]
    expect(mark(normal, '地')).toMatchObject({ before: 0, after: 1 })

    const r = resourcesFor('101007', 'a1 a2 a3 a4 z e', 6)
    expect(r).toHaveLength(6)
    expect(mark(r[4], '地')).toMatchObject({ before: 0, after: 0 })
    expect(mark(r[5], '地')).toMatchObject({ before: 0, after: 2, delta: 2 })

    const withoutDerived = resourcesFor('101007', 'z e', 6)
    expect(mark(withoutDerived[1], '地')).toMatchObject({ before: 0, after: 1 })
  })

  it('101010 special / enhanced special heavy spend one 风 for one overload', () => {
    const special = resourcesFor('101010', 'a1 a2 a3 a4 a5 e z', 6)
    expect(special).toHaveLength(7)
    expect(mark(special[6], '风')).toMatchObject({ before: 1, after: 0, delta: -1 })
    expect(special[6].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])
    expect(special[6].overloadCount).toBe(1)

    const enhanced = resourcesFor('101010', 'r a1 a2 a3 a4 a5 z', 6)
    expect(enhanced).toHaveLength(7)
    expect(mark(enhanced[6], '风')).toMatchObject({ before: 1, after: 0, delta: -1 })
    expect(enhanced[6].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])

    // G6: with 2 wind marks held, special heavy spends both (2 overloads)
    // and refunds 1, for a net -1.
    const twoWinds = resourcesFor(
      '101010',
      'a1 a2 a3 a4 a5 a1 a2 a3 a4 a5 e z',
      6,
    )
    const g6z = twoWinds[twoWinds.length - 1]
    expect(mark(g6z, '风')).toMatchObject({ before: 2, after: 1, delta: -1 })
    expect(g6z.overloads).toEqual([{ element: '风', count: 2, marks: 2 }])
    expect(g6z.overloadCount).toBe(2)

    const g1z = resourcesFor(
      '101010',
      'a1 a2 a3 a4 a5 a1 a2 a3 a4 a5 e z',
      1,
    )
    expect(mark(g1z[g1z.length - 1], '风')).toMatchObject({ before: 2, after: 1, delta: -1 })
    expect(g1z[g1z.length - 1].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])
  })

  it('111001 r requires 2 风 or 2 雷 of a single element', () => {
    const r = resourcesFor('111001', 'e r', 6)
    expect(mark(r[0], '风')).toMatchObject({ before: 0, after: 2 })
    expect(r[1].overloads).toEqual([{ element: '风', count: 1, marks: 2 }])
    expect(r.every((resource) => resource.overloadCount <= 1)).toBe(true)
    expect(resourcesFor('111001', 'r', 6)[0].overloadCount).toBe(0)
  })

  it('111001 chase stages 2 and 3 each optionally spend one 风/雷 mark', () => {
    const r = resourcesFor('111001', 'e a a a', 6)
    expect(r[1].overloadCount).toBe(0)
    expect(r[2].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])
    expect(r[3].overloads).toEqual([{ element: '风', count: 1, marks: 1 }])
    expect(mark(r[3], '风')).toMatchObject({ before: 1, after: 0 })
  })

  it('112002 r consumes one 光 or 地 without overload damage', () => {
    const r = resourcesFor('112002', 'e r', 6)
    expect(mark(r[0], '光')).toMatchObject({ before: 0, after: 1 })
    expect(mark(r[1], '光')).toMatchObject({ before: 1, after: 0, delta: -1 })
    expect(r[1].overloadCount).toBe(0)
    expect(r[1].overloads).toEqual([])
    expect(r[1].overloadElement).toBeUndefined()
  })

  it('109002 r gains 光 and e/r set the 勇毅 window; the sixth normal stage grants 水 and 勇毅', () => {
    const r = resourcesFor('109002', 'r', 6)[0]
    expect(mark(r, '光')).toMatchObject({ before: 0, after: 1 })
    expect(r.states?.['勇毅']).toBe(480)
    expect(r.overloadCount).toBe(0)
    const e = resourcesFor('109002', 'e', 6)[0]
    expect(e.states?.['勇毅']).toBe(480)

    const a6 = resourcesFor('109002', 'a1 a2 a3 a4 a5 a6', 6)
    expect(a6).toHaveLength(6)
    expect(mark(a6[5], '水')).toMatchObject({ before: 0, after: 1, delta: 1 })
    expect(a6[5].states?.['勇毅']).toBe(480)
  })

  it('101007 G6 adds a fourth 地 on r; 101008 gains 地 on e/r/x; 102001 gains 风', () => {
    expect(mark(resourcesFor('101007', 'r', 0)[0], '地').after).toBe(3)
    expect(mark(resourcesFor('101007', 'r', 6)[0], '地').after).toBe(4)
    expect(mark(resourcesFor('101007', 'e', 6)[0], '地').after).toBe(1)

    const peipei = resourcesFor('101008', 'e r x', 6)
    expect(mark(peipei[0], '地').after).toBe(1)
    expect(mark(peipei[1], '地')).toMatchObject({ before: 1, after: 2 })
    expect(mark(peipei[2], '地')).toMatchObject({ before: 2, after: 3 })
    expect(peipei.every((resource) => resource.overloadCount === 0)).toBe(true)

    const lily = resourcesFor('102001', 'e r', 6)
    expect(mark(lily[0], '风').after).toBe(1)
    expect(mark(lily[1], '风')).toMatchObject({ before: 1, after: 4 })
    expect(lily.every((resource) => resource.overloadCount === 0)).toBe(true)
  })
})

describe('rotation mark caps — five held per element', () => {
  it('caps generic gains at five and reports the overflow only on the overflowing action', () => {
    const hanYouyou = resourcesFor('101003', 'r r', 6)
    expect(mark(hanYouyou[0], '火')).toMatchObject({ before: 0, after: 3, delta: 3 })
    expect(mark(hanYouyou[0], '火').overflow).toBeUndefined()
    expect(mark(hanYouyou[1], '火')).toMatchObject({
      before: 3,
      after: 5,
      delta: 2,
      overflow: 1,
    })
  })

  it('caps each element independently for a two-mark character', () => {
    const cathbelle = resourcesFor(
      '112001',
      ['e', ...Array.from({ length: 5 }, () => 'a '.repeat(24) + 'e')].join(' '),
      6,
    )
    expect(mark(cathbelle.at(-1)!, '雷')).toMatchObject({
      before: 5,
      after: 5,
      delta: 0,
      overflow: 1,
    })
    expect(mark(cathbelle.at(-1)!, '暗')).toMatchObject({
      before: 5,
      after: 5,
      delta: 0,
      overflow: 1,
    })
  })

  it('applies the same five-mark cap to the original three bespoke simulators', () => {
    const minamotoChiyo = resourcesFor('104001', 'r r r', 6)
    expect(mark(minamotoChiyo[1], '暗').after).toBe(4)
    expect(mark(minamotoChiyo[2], '暗')).toMatchObject({
      before: 4,
      after: 5,
      delta: 1,
      overflow: 1,
    })
    // The capped pool is what later spends see (one 地 is consumed by z3).
    const nono = resourcesFor('199003', 'x x x z3', 6)
    expect(mark(nono[2], '地')).toMatchObject({ before: 4, after: 5, overflow: 1 })
    expect(mark(nono[3], '地')).toMatchObject({ before: 5, after: 4, delta: -1 })
  })
})

describe('rotation combat and scoring read the richer overload data', () => {
  it('emits readable multi-element overload notes on combat actions', () => {
    const solved = solveTeam(dataset, [request('101010', 6)])
    const result = computeRotationCombat(dataset, solved.solutions[0].members, 'z z r')
    const actions = result.modes.full.actions
    expect(actions).toHaveLength(3)
    expect(actions[2].overloads).toEqual([
      { element: '风', count: 2, marks: 2 },
      { element: '光', count: 1, marks: 1 },
    ])
    expect(actions[2].overloadCount).toBe(3)
    expect(actions[2].notes).toContain('超限：风 ×2、光 ×1')
    expect(actions[2].overloadDamage).toBeGreaterThan(0)
  })

  it('splits scoring overload weight by element and by overload instance', () => {
    const [tushanXiaoyuXiaoyu] = buildCustomRotationCharacters(dataset, [request('101010', 6)], 'z z r')
    const overload = tushanXiaoyuXiaoyu.rotation.components.find((component) => component.category === '超限')
    expect(overload).toBeDefined()
    expect(overload!.overloadMarks).toBe(3)
    expect(overload!.elements).toHaveLength(2)
    expect(overload!.elements[0][0]).toBe('风')
    expect(overload!.elements[0][1]).toBeCloseTo(2 / 3, 10)
    expect(overload!.elements[1][0]).toBe('光')
    expect(overload!.elements[1][1]).toBeCloseTo(1 / 3, 10)
    expect(tushanXiaoyuXiaoyu.rotation.marks).toBe(3)

    const [cathbelle] = buildCustomRotationCharacters(dataset, [request('112001', 6)], 'e r r')
    const twin = cathbelle.rotation.components.find((component) => component.category === '超限')
    expect(twin).toBeDefined()
    expect(twin!.overloadMarks).toBe(2)
    expect(twin!.elements).toEqual([
      ['雷', 0.5],
      ['暗', 0.5],
    ])
  })

  it('counts per-element r overloads as one instant each in scoring', () => {
    const [symphoria] = buildCustomRotationCharacters(dataset, [request('107001', 4)], 'x x r')
    const overload = symphoria.rotation.components.find((component) => component.category === '超限')
    expect(overload).toBeDefined()
    // One 木 overload instance but two marks consumed: scoring counts instances.
    expect(overload!.overloadMarks).toBe(1)
    expect(overload!.elements).toEqual([['木', 1]])
  })
})
