import type {
  Character,
  Dataset,
  Effect,
  Equipment,
  OptimizeMode,
  Skill,
  SkillLevels,
  Soul,
} from './types'
import type { ConditionalBuffPolicy } from './conditionalBuffs'
import { addEffects, addOutOfCombatMap, addRawMap, newStats, N_TOTAL } from './stats'

export const ACTIVE_SKILL_KINDS = ['普攻', '星鸣技', '星决技', '星携技'] as const
export type ActiveSkillKind = (typeof ACTIVE_SKILL_KINDS)[number]

const COMBO_SKILL_KIND: Record<string, ActiveSkillKind> = {
  普攻: '普攻',
  重击: '普攻',
  跃击: '普攻',
  星鸣技: '星鸣技',
  星决技: '星决技',
  星携技: '星携技',
}

/**
 * Active-skill levels unlocked by the selected level and rank limit.
 *
 * The game raises skill levels through cumulative talent-rank runes
 * (`talent_rank` -> `talent_rune.runeSkill`: 0=普攻, 1=星鸣技, 2=星决技,
 * 3=星携技), not by rankLimit itself. Every skill starts at Lv1 and the
 * highest reachable level is 11.
 */
export function skillLevelsAtRank(
  character: Character,
  level: number,
  rankLimit = 12,
): SkillLevels {
  const levels: SkillLevels = Object.fromEntries(
    ACTIVE_SKILL_KINDS.map((kind) => [kind, 1]),
  )
  const clamped = Math.max(1, Math.min(100, Math.round(level)))
  const hasPerRankLevels = character.ranks.some((rank) => rank.skillLevels !== undefined)
  const ranks = [...character.ranks].sort((left, right) => left.rank - right.rank)
  for (const rank of ranks) {
    if (rank.levelLimit > clamped || rank.rank > rankLimit) continue
    if (!rank.skillLevels) continue
    for (const kind of ACTIVE_SKILL_KINDS) {
      const value = Number(rank.skillLevels[kind])
      if (Number.isFinite(value)) levels[kind] = Math.max(1, Math.min(12, Math.round(value)))
    }
  }
  if (!hasPerRankLevels) {
    // Compatibility for datasets produced before per-rank skill levels existed.
    const legacy = Math.max(1, Math.min(12, Math.round(rankLimit)))
    for (const kind of ACTIVE_SKILL_KINDS) levels[kind] = legacy
  }
  return levels
}

/** 重击/跃击 use the 普攻 skill level (they live in the normal-attack skill row). */
export function comboSkillLevel(levels: SkillLevels | undefined, category: string): number {
  const kind = COMBO_SKILL_KIND[category] ?? '普攻'
  const value = Number(levels?.[kind] ?? 1)
  return Number.isFinite(value) ? Math.max(1, Math.min(12, Math.round(value))) : 1
}

/** Resolve skill-attached effect values (e.g. 姬瑟贝露's break attack buff) to the active skill level. */
export function skillEffectsAtLevel(
  skill: Skill,
  skillIndex: number,
  skillLevels?: SkillLevels,
): Effect[] {
  if (!skill.effects?.length) return []
  const kind = ACTIVE_SKILL_KINDS[skillIndex]
  const level = kind ? comboSkillLevel(skillLevels, kind) : 1
  return skill.effects.map((effect) => {
    const values = effect.valueByLevel
    if (!values?.length) return effect
    const value = values[Math.max(0, Math.min(values.length - 1, level - 1))]
    return Number.isFinite(value) ? { ...effect, value } : effect
  })
}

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
  policy?: ConditionalBuffPolicy,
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
    addEffects(stats, item.effects, mode, allowedElements, breakBurst, character, policy)
  }

  for (const passive of character.passives) {
    addEffects(stats, passive.effects, mode, allowedElements, breakBurst, character, policy)
  }
  const skillLevels = skillLevelsAtRank(character, clamped, rankLimit)
  for (let index = 0; index < character.skills.length; index += 1) {
    const skill = character.skills[index]
    if (skill.type !== 'active') continue
    addEffects(
      stats,
      skillEffectsAtLevel(skill, index, skillLevels),
      mode,
      allowedElements,
      breakBurst,
      character,
      policy,
    )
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
  policy?: ConditionalBuffPolicy,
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
    addEffects(stats, grade.effects, mode, allowedElements, breakBurst, character, policy)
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
  policy?: ConditionalBuffPolicy,
): Float64Array[][] {
  const allowedElements = character ? characterElements(character) : undefined
  return dataset.entryTables.map((table) =>
    table.levels.map((level) => {
      const stats = newStats()
      addOutOfCombatMap(stats, level.attrs)
      addEffects(stats, level.effects, mode, allowedElements, breakBurst, character, policy)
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
  policy?: ConditionalBuffPolicy,
): Float64Array {
  const stats = characterStats(character, grade, level, mode, rankLimit, breakBurst, policy)
  const soulPart = soulStats(soul, level, mode, character, soulStar, breakBurst, policy)
  for (let index = 0; index < stats.length; index += 1) stats[index] += soulPart[index]
  return stats
}
