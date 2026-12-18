import type { Character, Dataset, Equipment, OptimizeMode, Soul } from './types'
import { addEffects, addOutOfCombatMap, addRawMap, newStats, N_TOTAL } from './stats'

/** Elements the character can actually deal, used to gate element-triggered buffs. */
export function characterElements(character: Character): Set<string> {
  const elements = new Set<string>()
  if (character.mainElement) elements.add(character.mainElement)
  if (character.subElement) elements.add(character.subElement)
  for (const component of character.rotation.components) {
    for (const [element] of component.elements) elements.add(element)
  }
  return elements
}

export function characterStats(
  character: Character,
  grade: number,
  level: number,
  mode: OptimizeMode,
  rankLimit = 12,
  breakBurst = false,
): Float64Array {
  const stats = newStats()
  const clamped = Math.max(1, Math.min(100, Math.round(level)))
  const allowedElements = characterElements(character)
  addRawMap(stats, character.base[clamped - 1])

  for (const rank of character.ranks) {
    if (rank.levelLimit > clamped || rank.rank > rankLimit) break
    addRawMap(stats, rank.attrs)
    for (const rune of rank.runes) addRawMap(stats, rune.attrs)
  }

  for (const item of character.grades) {
    if (item.grade > grade) break
    addRawMap(stats, item.attrs)
    addEffects(stats, item.effects, mode, allowedElements, breakBurst)
  }

  for (const passive of character.passives) {
    addEffects(stats, passive.effects, mode, allowedElements, breakBurst)
  }
  return stats
}

export function soulStats(
  soul: Soul | null,
  level: number,
  mode: OptimizeMode,
  character?: Character,
  star?: number,
  breakBurst = false,
): Float64Array {
  const stats = newStats()
  if (!soul) return stats
  const allowedElements = character ? characterElements(character) : undefined

  for (const [stat, values] of Object.entries(soul.attrs)) {
    const index = Math.max(0, Math.min(values.length - 1, Math.round(level) - 1))
    addOutOfCombatMap(stats, { [stat]: values[index] })
  }

  for (const rank of soul.ranks) {
    if (rank.levelLimit > level) break
    addRawMap(stats, rank.bonus)
  }

  const fallback = soul.rarity >= 5 ? 0 : 4
  const wanted = Math.max(0, Math.min(4, Math.round(star ?? fallback)))
  for (const grade of soul.grades) {
    if (grade.grade !== wanted) continue
    addRawMap(stats, grade.attrs)
    addEffects(stats, grade.effects, mode, allowedElements, breakBurst)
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
  for (const main of item.main) addOutOfCombatMap(stats, { [main.stat]: main.value })
  return stats
}

/** Precomputed stats for every level of every affix table, indexed by `level - 1`. */
export function entryLevelStats(
  dataset: Dataset,
  mode: OptimizeMode,
  character?: Character,
  breakBurst = false,
): Float64Array[][] {
  const allowedElements = character ? characterElements(character) : undefined
  return dataset.entryTables.map((table) =>
    table.levels.map((level) => {
      const stats = newStats()
      addOutOfCombatMap(stats, level.attrs)
      addEffects(stats, level.effects, mode, allowedElements, breakBurst)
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
): {
  levels: Uint8Array
  entries: {
    id: string
    name: string
    level: number
    maxLevel: number
    hasLv10Passive: boolean
  }[]
} {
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
        hasLv10Passive: table.hasLv10Passive,
      })
    }
  }
  return { levels, entries }
}

/**
 * Whether the soul's active-grade buffs can be triggered by this character.
 * Used to pick a sensible default; a manually selected soul is still scored
 * with its incompatible effects excluded.
 */
export function soulElementCompatible(soul: Soul, character: Character): boolean {
  const wanted = soul.rarity >= 5 ? 0 : 4
  const grade = soul.grades.find((entry) => entry.grade === wanted)
  if (!grade) return true
  const elements = characterElements(character)
  return grade.effects.every(
    (effect) =>
      !effect.requiredElements?.length ||
      effect.requiredElements.some((element) => elements.has(element)),
  )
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
  soulStar?: number,
  rankLimit = 12,
  breakBurst = false,
): Float64Array {
  const stats = characterStats(character, grade, level, mode, rankLimit, breakBurst)
  const soulPart = soulStats(soul, level, mode, character, soulStar, breakBurst)
  for (let index = 0; index < stats.length; index += 1) stats[index] += soulPart[index]
  return stats
}
