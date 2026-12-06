import type { Character, Dataset, Equipment, OptimizeMode, Soul } from './types'
import { addEffects, addRawMap, newStats } from './stats'

export function characterStats(
  character: Character,
  grade: number,
  level: number,
  mode: OptimizeMode,
): Float64Array {
  const stats = newStats()
  const clamped = Math.max(1, Math.min(100, Math.round(level)))
  addRawMap(stats, character.base[clamped - 1])

  for (const rank of character.ranks) {
    if (rank.levelLimit > clamped) break
    addRawMap(stats, rank.attrs)
    for (const rune of rank.runes) addRawMap(stats, rune.attrs)
  }

  for (const item of character.grades) {
    if (item.grade > grade) break
    addRawMap(stats, item.attrs)
    addEffects(stats, item.effects, mode)
  }

  for (const passive of character.passives) addEffects(stats, passive.effects, mode)
  return stats
}

export function soulStats(soul: Soul | null, level: number, mode: OptimizeMode): Float64Array {
  const stats = newStats()
  if (!soul) return stats

  for (const [stat, values] of Object.entries(soul.attrs)) {
    const index = Math.max(0, Math.min(values.length - 1, Math.round(level) - 1))
    addRawMap(stats, { [stat]: values[index] })
  }

  for (const rank of soul.ranks) {
    if (rank.levelLimit > level) break
    addRawMap(stats, rank.bonus)
  }

  const wanted = soul.rarity >= 5 ? 0 : 4
  for (const grade of soul.grades) {
    if (grade.grade !== wanted) continue
    addRawMap(stats, grade.attrs)
    addEffects(stats, grade.effects, mode)
  }
  return stats
}

export function equipmentStats(item: Equipment, mode: OptimizeMode): Float64Array {
  const stats = newStats()
  for (const main of item.main) addRawMap(stats, { [main.stat]: main.value })
  for (const entry of item.entries) {
    addRawMap(stats, entry.attrs)
    addEffects(stats, entry.effects, mode)
  }
  return stats
}

export function compatibleSouls(dataset: Dataset, character: Character): Soul[] {
  return dataset.souls.filter(
    (soul) => soul.professionId === '0' || soul.professionId === character.professionId,
  )
}

export function equipmentBySlot(dataset: Dataset): Record<number, Equipment[]> {
  const slots: Record<number, Equipment[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] }
  for (const item of dataset.equipment) {
    if (!slots[item.slot]) slots[item.slot] = []
    slots[item.slot].push(item)
  }
  for (const list of Object.values(slots)) list.sort((a, b) => a.id.localeCompare(b.id))
  return slots
}

export function fixedStats(
  character: Character,
  soul: Soul | null,
  grade: number,
  level: number,
  mode: OptimizeMode,
): Float64Array {
  const stats = characterStats(character, grade, level, mode)
  const soulPart = soulStats(soul, level, mode)
  for (let index = 0; index < stats.length; index += 1) stats[index] += soulPart[index]
  return stats
}
