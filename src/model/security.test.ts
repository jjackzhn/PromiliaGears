import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { OptimizeRequest } from './types'
import { DatasetValidationError, validateDataset } from './datasetValidation'
import {
  RequestValidationError,
  validateOptimizeRequest,
  validateSolveMessage,
} from './requestValidation'

function clone(): Record<string, any> {
  return JSON.parse(JSON.stringify(datasetJson)) as Record<string, any>
}

describe('runtime dataset validation', () => {
  it('accepts the production dataset without changing it', () => {
    const value = clone()
    expect(validateDataset(value)).toBe(value)
  })

  it('allows harmless unknown fields for forward compatibility', () => {
    const value = clone()
    value.futureRootField = { ok: true }
    value.characters[0].futureCharacterField = 'kept'
    expect(() => validateDataset(value)).not.toThrow()
  })

  it('rejects missing required fields and wrong types with an actionable path', () => {
    const value = clone()
    delete value.meta.version
    expect(() => validateDataset(value)).toThrow(/meta\.version/)
    const wrongType = clone()
    wrongType.characters[0].base[0] = []
    expect(() => validateDataset(wrongType)).toThrow(DatasetValidationError)
  })

  it('rejects duplicate entity ids', () => {
    const value = clone()
    value.characters[1].id = value.characters[0].id
    expect(() => validateDataset(value)).toThrow(/duplicate character id/)
    const items = clone()
    items.souls[1].id = items.souls[0].id
    expect(() => validateDataset(items)).toThrow(/duplicate soul id/)
  })

  it('rejects unknown stats and non-finite numbers', () => {
    const badStat = clone()
    badStat.characters[0].base[0]['99999'] = 1
    expect(() => validateDataset(badStat)).toThrow(/unknown stat id/)
    const nan = clone()
    nan.characters[0].base[0]['1'] = Number.NaN
    expect(() => validateDataset(nan)).toThrow(/finite number/)
    const infinity = clone()
    infinity.entryTables[0].levels[0].effects = [
      {
        kind: 'allElement',
        value: Number.POSITIVE_INFINITY,
        condition: 'self',
        stacks: 1,
        triggered: false,
      },
    ]
    expect(() => validateDataset(infinity)).toThrow(/finite number/)
  })

  it('rejects broken reference integrity', () => {
    const badSet = clone()
    badSet.equipment[0].setId = 'not-a-set'
    expect(() => validateDataset(badSet)).toThrow(/unknown set reference/)
    const badSoul = clone()
    badSoul.characters[0].signatureSoulId = 'not-a-soul'
    expect(() => validateDataset(badSoul)).toThrow(/unknown soul reference/)
    const badEntry = clone()
    badEntry.equipment[0].entries[0].id = 'not-an-entry'
    expect(() => validateDataset(badEntry)).toThrow(/unknown entry table/)
  })

  it('rejects over-limit collections and strings', () => {
    const manySkills = clone()
    const skill = manySkills.characters[0].skills[0]
    manySkills.characters[0].skills = Array.from({ length: 31 }, () => ({ ...skill }))
    expect(() => validateDataset(manySkills)).toThrow(/array length/)
    const longText = clone()
    longText.characters[0].skills[0].text = 'x'.repeat(20_001)
    expect(() => validateDataset(longText)).toThrow(/string length/)
  })

  it('rejects malformed effects and combos', () => {
    const value = clone()
    value.characters[0].grades[0].effects[0].condition = 'always'
    expect(() => validateDataset(value)).toThrow(/condition/)
    const combo = clone()
    combo.characters[0].combos[0].multipliers = [1, 2, 3]
    // A shorter multiplier table is structurally valid (1-24 entries); the
    // solver falls back to its last entry.  Reject the actual bad shape instead.
    expect(() => validateDataset(combo)).not.toThrow()
    combo.characters[0].combos[0].basis = 'MANA'
    expect(() => validateDataset(combo)).toThrow(/basis/)
  })
})

describe('worker request validation', () => {
  const request: OptimizeRequest = {
    characterId: '101003',
    grade: 0,
    soulId: '10001',
    soulStar: 0,
    level: 100,
    rankLimit: 12,
    mode: 'max',
  }

  it('accepts valid single and team requests and drops unknown fields', () => {
    const single = validateOptimizeRequest({ ...request, extra: 'ignored' })
    expect(single).toEqual(request)
    const message = validateSolveMessage({ members: [request, request, request], seq: 7 })
    expect('members' in message && message.members).toHaveLength(3)
    expect(message.seq).toBe(7)
    const withRotation = validateSolveMessage({
      members: [request],
      customRotation: 'e|2e',
    })
    expect('members' in withRotation && withRotation.customRotation).toBe('e|2e')
    const longest = validateSolveMessage({
      members: [request],
      customRotation: 'e'.repeat(512),
    })
    expect('members' in longest && longest.customRotation).toHaveLength(512)
    expect(validateOptimizeRequest({ ...request, forceFourPiece: true }).forceFourPiece).toBe(true)
  })

  it('validates per-character conditional buff selections', () => {
    const valid = validateOptimizeRequest({
      ...request,
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: ['grade:102001:2|stat|53|||self|1|example'],
    })
    expect(valid.includeConditionalBuffs).toBe(true)
    expect(valid.fullCoverageBuffKeys).toEqual(['grade:102001:2|stat|53|||self|1|example'])
    expect(() =>
      validateOptimizeRequest({ ...request, includeConditionalBuffs: 'yes' }),
    ).toThrow(/includeConditionalBuffs/)
    expect(() =>
      validateOptimizeRequest({ ...request, fullCoverageBuffKeys: 'key' }),
    ).toThrow(/fullCoverageBuffKeys/)
    expect(() =>
      validateOptimizeRequest({ ...request, fullCoverageBuffKeys: [''] }),
    ).toThrow(/fullCoverageBuffKeys\[0\]/)
    expect(() =>
      validateOptimizeRequest({
        ...request,
        fullCoverageBuffKeys: Array.from({ length: 257 }, (_, index) => `k${index}`),
      }),
    ).toThrow(/fullCoverageBuffKeys/)
  })

  it('rejects malformed requests before they reach the solver', () => {
    expect(() => validateOptimizeRequest(null)).toThrow(RequestValidationError)
    expect(() => validateOptimizeRequest({ ...request, mode: 'fast' })).toThrow(/mode/)
    expect(() => validateOptimizeRequest({ ...request, grade: 7 })).toThrow(/grade/)
    expect(() => validateOptimizeRequest({ ...request, level: 1001 })).toThrow(/level/)
    expect(() => validateOptimizeRequest({ ...request, soulId: 'x'.repeat(65) })).toThrow(
      /soulId/,
    )
    expect(() =>
      validateOptimizeRequest({ ...request, forceFourPiece: 'yes' }),
    ).toThrow(/forceFourPiece/)
  })

  it('caps team size and rejects empty teams', () => {
    expect(() => validateSolveMessage({ members: [] })).toThrow(/1-3 members/)
    expect(() =>
      validateSolveMessage({ members: [request, request, request, request] }),
    ).toThrow(/1-3 members/)
    expect(() =>
      validateSolveMessage({ members: [request, { ...request, grade: -1 }, request] }),
    ).toThrow(/message\.members\[1\]/)
    expect(() =>
      validateSolveMessage({ members: [request], customRotation: '' }),
    ).toThrow(/customRotation/)
    expect(() =>
      validateSolveMessage({ members: [request], customRotation: 'e'.repeat(513) }),
    ).toThrow(/customRotation/)
    expect(() =>
      validateSolveMessage({ members: [request], customRotation: 1 }),
    ).toThrow(/customRotation/)
  })
})
