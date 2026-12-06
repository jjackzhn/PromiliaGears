import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Character, Dataset, Soul } from './types'
import { finalStats, IDX } from './stats'
import { characterStats, equipmentStats, soulStats } from './loadout'
import { optimize } from './optimize'

const dataset = datasetJson as unknown as Dataset

function character(id: string): Character {
  const found = dataset.characters.find((item) => item.id === id)
  if (!found) throw new Error(`missing character ${id}`)
  return found
}

function soul(id: string): Soul {
  const found = dataset.souls.find((item) => item.id === id)
  if (!found) throw new Error(`missing soul ${id}`)
  return found
}

describe('character panel', () => {
  it('reproduces 寒悠悠 Lv100 rank 12 grade 0', () => {
    const stats = finalStats(characterStats(character('101003'), 0, 100, 'max'))
    expect(stats.atk).toBeCloseTo(979.03, 1)
    expect(stats.hp).toBeCloseTo(5324.84, 1)
    expect(stats.overload).toBeCloseTo(682, 1)
  })

  it('applies soul flat stats and grade-0 skill', () => {
    const stats = finalStats(soulStats(soul('10149'), 100, 'max'))
    expect(stats.atk).toBeCloseTo(492, 1)
    expect(stats.hp).toBeCloseTo(2592, 1)
    expect(stats.overload).toBeCloseTo(205, 1)
  })

  it('does not double count grade attributes already present in attrs', () => {
    const stats = finalStats(characterStats(character('101003'), 5, 100, 'max'))
    expect(stats.hp).toBeCloseTo(5924.84, 1)
  })

  it('excludes triggered passives in stable mode', () => {
    const max = finalStats(characterStats(character('101003'), 0, 100, 'max'))
    const stable = finalStats(characterStats(character('101003'), 0, 100, 'stable'))
    expect(max.elements['火']).toBeCloseTo(0.1, 3)
    expect(stable.elements['火']).toBeCloseTo(0, 3)
  })
})

describe('dataset scope', () => {
  it('only ships 4/5-star souls and 5-star equipment', () => {
    expect(dataset.souls).toHaveLength(54)
    expect(dataset.souls.every((entry) => entry.rarity >= 4)).toBe(true)
    expect(dataset.equipment.every((entry) => entry.rarity === 5)).toBe(true)
  })
})

describe('equipment stats', () => {
  it('reads both legendary main stats', () => {
    const item = dataset.equipment.find((entry) => entry.id === '1460311')!
    const stats = equipmentStats(item, 'max')
    expect(stats[IDX['1001']]).toBeCloseTo(30, 5) // 1001 attack %
    expect(stats[IDX['58']]).toBeCloseTo(36, 5) // 58 lightning damage
  })
})

describe('optimizer', () => {
  it('returns five distinct set signatures for a full run', () => {
    const result = optimize(dataset, {
      characterId: '101003',
      grade: 0,
      soulId: '10149',
      level: 100,
      mode: 'max',
    })
    expect(result.combos).toBe(1_440_000)
    expect(result.candidates).toHaveLength(5)
    expect(result.candidates[0].items).toHaveLength(5)
    expect(result.candidates[0].score).toBeGreaterThan(0)
    expect(result.candidates[0].score).toBeGreaterThanOrEqual(result.candidates[1].score)
    expect(result.candidates[0].signature).not.toBe(result.candidates[1].signature)
  }, 60_000)
})
