import type { Character, Dataset, Equipment, OptimizeMode, Soul } from './types'
import { addEffects, addRawMap, newStats, N_TOTAL } from './stats'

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

/**
 * Main stats only.  Affix ("词条") levels are shared across the whole loadout:
 * each piece keeps one final level per affix id, and levels from different pieces
 * are summed before looking up {@link entryLevelStats}.
 */
export function equipmentMainStats(item: Equipment): Float64Array {
  const stats = newStats()
  for (const main of item.main) addRawMap(stats, { [main.stat]: main.value })
  return stats
}

/** Precomputed stats for every level of every affix table, indexed by `level - 1`. */
export function entryLevelStats(dataset: Dataset, mode: OptimizeMode): Float64Array[][] {
  return dataset.entryTables.map((table) =>
    table.levels.map((level) => {
      const stats = newStats()
      addRawMap(stats, level.attrs)
      addEffects(stats, level.effects, mode)
      return stats
    }),
  )
}

export function sumEntryStats(levelStats: Float64Array[][], levels: Uint8Array): Float64Array {
  const stats = newStats()
  for (let index = 0; index < levels.length; index += 1) {
    const level = levels[index]
    if (!level) continue
    const part = levelStats[index]?.[level - 1]
    if (!part) continue
    for (let i = 0; i < N_TOTAL; i += 1) stats[i] += part[i]
  }
  return stats
}

/** Sum final affix levels from all equipped pieces, capped by each table's max level. */
export function combinedEntryLevels(
  dataset: Dataset,
  items: Equipment[],
): { levels: Uint8Array; entries: { id: string; name: string; level: number; maxLevel: number }[] } {
  const levels = new Uint8Array(dataset.entryTables.length)
  const indexOf = new Map(dataset.entryTables.map((table, index) => [table.id, index]))
  for (const item of items) {
    for (const entry of item.entries) {
      const index = indexOf.get(entry.id)
      if (index === undefined) continue
      levels[index] += entry.level
    }
  }
  const entries = []
  for (let index = 0; index < levels.length; index += 1) {
    const table = dataset.entryTables[index]
    if (levels[index] > table.maxLevel) levels[index] = table.maxLevel
    if (levels[index] > 0) {
      entries.push({
        id: table.id,
        name: table.name,
        level: levels[index],
        maxLevel: table.maxLevel,
      })
    }
  }
  return { levels, entries }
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
