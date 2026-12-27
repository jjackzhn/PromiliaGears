import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset, OptimizeRequest } from './types'
import { buildCustomRotationCharacters } from './rotationScoring'
import { rotationDamageCombos } from './rotationCombat'
import { comboSkillLevel, skillLevelsAtRank } from './loadout'
import { solveTeam } from './team'

const dataset = datasetJson as unknown as Dataset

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

describe('custom rotation scoring', () => {
  it('gives every normal stage row a positive multiplier for all characters', () => {
    for (const character of dataset.characters) {
      const combos = rotationDamageCombos(character)
      expect(combos.normal.length, character.id).toBeGreaterThan(0)
      for (const combo of combos.normal) {
        expect(combo.multipliers.at(-1), `${character.id}:${combo.id}`).toBeGreaterThan(0)
      }
      if (character.id === '109002') {
        // Actual audited stages: five playable stages summing to the
        // combined 926.1% row (not an even 6-way split).
        expect(combos.normal).toHaveLength(5)
        expect(combos.normal[0].multipliers.at(-1)).toBeCloseTo(52.5, 8)
      }
    }
  })

  it('derives the regular component weights from the loop', () => {
    const characters = buildCustomRotationCharacters(dataset, [request('104001')], 'e z')
    const rotation = characters[0].rotation

    expect(rotation.components.map((component) => component.category)).toEqual([
      '重击',
      '星鸣技',
    ])
    expect(rotation.components.reduce((sum, component) => sum + component.share, 0)).toBeCloseTo(1, 10)
    const yuan = dataset.characters.find((character) => character.id === '104001')!
    const eCombo = yuan.combos?.find((combo) => combo.category === '星鸣技')!
    const level = comboSkillLevel(skillLevelsAtRank(yuan, 100, 12), '星鸣技')
    const gradeZero = buildCustomRotationCharacters(dataset, [request('104001', 0)], 'e')[0].rotation
    expect(gradeZero.nominal).toBeCloseTo(eCombo.multipliers[level - 1], 8)
    expect(gradeZero.nominal).not.toBe(3000)
    for (const component of rotation.components) {
      expect(component.elements).toEqual([['暗', 1]])
      expect(component.share).toBeGreaterThan(0)
    }
    expect(rotation.components.some((component) => component.category === '超限')).toBe(false)
    // The legacy category-level grade factor must not be applied a second time.
    expect(characters[0].combos).toEqual([])
  })

  it('feeds simulated marks into overload weights', () => {
    const characters = buildCustomRotationCharacters(dataset, [request('199003')], 'e e r')
    const rotation = characters[0].rotation
    const overload = rotation.components.find((component) => component.category === '超限')

    expect(overload?.overloadMarks).toBe(2)
    expect(rotation.marks).toBe(2)
    expect(overload?.elements).toEqual([['地', 1]])
  })

  it('uses loop-specific components while solving with a custom rotation', () => {
    const solved = solveTeam(dataset, [request('107001')], undefined, 'e')
    const solution = solved.solutions[0]
    const member = solution.members[0]

    expect(solution.damage).toBeGreaterThan(0)
    expect(solution.damage).toBeCloseTo(member.buffedDamage, 8)
    expect(member.candidate.components.length).toBeGreaterThan(0)
    expect(new Set(member.candidate.components.map((component) => component.category))).toEqual(
      new Set(['星鸣技']),
    )
    expect(solved.teamDamage).toBeCloseTo(solution.damage, 8)
  }, 120_000)

  it('supports a mixed party with derived character timing', () => {
    const solved = solveTeam(
      dataset,
      [request('104001'), request('101007')],
      undefined,
      'e|2e',
    )
    const solution = solved.solutions[0]
    expect(solution.damage).toBeGreaterThan(0)
    for (const member of solution.members) {
      expect(member.candidate.components.length).toBeGreaterThan(0)
      expect(
        member.candidate.components.every((component) => component.category === '星鸣技'),
      ).toBe(true)
    }
  }, 120_000)

  it('reports an invalid custom loop instead of silently falling back', () => {
    expect(() => solveTeam(dataset, [request('107001')], undefined, 'q')).toThrow(/奇波/)
  })
})
