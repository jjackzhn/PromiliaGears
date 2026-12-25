import type {
  ActiveBuff,
  Candidate,
  Character,
  Dataset,
  Effect,
  Equipment,
  OptimizeMode,
  OptimizeRequest,
  OptimizeResponse,
  SkillLevels,
  SlotItem,
  Soul,
} from './types'
import {
  ALWAYS_TAG,
  breakWindowCoverage,
  classifyEffectTags,
  hasDefaultNonFullCoverageTag,
} from './buffTags'
import { conditionalPolicyFromRequest, effectBuffKey } from './conditionalBuffs'
import {
  characterElements,
  comboSkillLevel,
  combinedEntryLevels,
  compatibleSouls,
  entryLevelStats,
  equipmentBySlot,
  equipmentMainStats,
  fixedStats,
  skillEffectsAtLevel,
  skillLevelsAtRank,
  sumEntryStats,
} from './loadout'
import {
  addBreakCoverageDelta,
  addEffects,
  addOutOfCombatMap,
  comboDamage,
  damageOf,
  ELEMENT_NAMES,
  newStats,
  N_TOTAL,
  RATIO_STATS,
  scoreFast,
} from './stats'

const TOP_KEEP = 100
const SLOT_NAMES: Record<number, string> = { 1: '武器', 2: '上装', 3: '下装', 4: '头饰', 5: '手饰' }

interface ArmorCombo {
  items: [Equipment, Equipment, Equipment]
  main: Float64Array
  levels: Uint8Array
  counts: Uint8Array
}

interface AccessoryCombo {
  items: [Equipment, Equipment]
  main: Float64Array
  levels: Uint8Array
  counts: Uint8Array
}

function bump(counts: Uint8Array, setIndex: Map<string, number>, item: Equipment): void {
  if (!item.setId) return
  const index = setIndex.get(item.setId)
  if (index === undefined) return
  counts[index] += 1
}

function addInto(target: Float64Array, a: Float64Array, b?: Float64Array, c?: Float64Array): void {
  if (b && c) {
    for (let i = 0; i < N_TOTAL; i += 1) target[i] = a[i] + b[i] + c[i]
  } else if (b) {
    for (let i = 0; i < N_TOTAL; i += 1) target[i] = a[i] + b[i]
  } else {
    target.set(a)
  }
}

const FLAT_STAT_IDS = new Set(['107', '230', '2001', '2003', '2005', '2229'])

function skillCooldown(text: string, character: Character): number {
  const category = ['星鸣技', '星决技', '星携技', '普攻', '重击'].find((entry) =>
    text.includes(entry),
  )
  return category ? (character.cooldowns?.[category] ?? 0) : 0
}

function effectIsPermanent(effect: Effect, character: Character): boolean {
  if (!effect.triggered) return true
  const duration = effect.text?.match(/持续(\d+(?:\.\d+)?)秒/)?.[1]
  if (!duration) {
    return !/每次|当|触发|命中|施放|引爆|消耗|受到|处于|击破|闪避|格挡|拾取|切换/.test(
      effect.text ?? '',
    )
  }
  const cd = skillCooldown(effect.text ?? '', character)
  if (cd > 0) return Number(duration) >= cd
  // CD 0 (energy skills / basic attacks) or a repeatable non-skill trigger:
  // the reference calculator treats these as "fixed permanent" by default.
  const text = effect.text ?? ''
  return (
    /星决技|普攻|重击/.test(text) ||
    /引爆|命中|施放|召唤|拾取|攻击|切换|离场/.test(text)
  )
}

function effectBuffs(
  dataset: Dataset,
  effects: Effect[] | undefined,
  source: string,
  mode: OptimizeMode,
  allowedElements: Set<string>,
  character: Character,
  breakBurst: boolean,
  breakCoverage = true,
): ActiveBuff[] {
  if (!effects) return []
  const result: ActiveBuff[] = []
  for (const effect of effects) {
    const isBreak = effect.condition === 'break'
    if (isBreak) {
      if (!breakBurst) continue
    } else {
      if (effect.condition !== 'self') continue
      if (mode === 'stable' && effect.triggered) continue
    }
    if (
      effect.requiredElements?.length &&
      !effect.requiredElements.some((element) => allowedElements.has(element))
    ) {
      continue
    }
    const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
    const coverage = isBreak && breakCoverage ? breakWindowCoverage(effect) : 1
    const value = effect.value * stacks * coverage
    const permanent = effectIsPermanent(effect, character)
    const tags = classifyEffectTags(effect, character)

    if (effect.kind === 'stat' && effect.stat) {
      const name = dataset.stats[effect.stat] ?? effect.stat
      const flat = FLAT_STAT_IDS.has(effect.stat)
      result.push({
        label: name,
        value: `${Number(value.toFixed(2))}${flat ? '' : '%'}`,
        source,
        stat: effect.stat,
        kind: 'stat',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
      continue
    }
    if (effect.kind === 'mult' && effect.skill) {
      result.push({
        label: `${effect.skill}伤害倍率`,
        value: `${Number(value.toFixed(2))}%`,
        source,
        skill: effect.skill,
        kind: 'mult',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
      continue
    }
    if (effect.kind === 'allElement') {
      result.push({
        label: '全属性增伤',
        value: `${Number(value.toFixed(2))}%`,
        source,
        kind: 'allElement',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
      continue
    }
    if (effect.kind === 'overloadDmg') {
      result.push({
        label: '超限伤害',
        value: `${Number(value.toFixed(2))}%`,
        source,
        kind: 'overloadDmg',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
      continue
    }
    if (effect.kind === 'enemyDef') {
      result.push({
        label: '敌方防御降低',
        value: `${Number(value.toFixed(2))}%`,
        source,
        kind: 'enemyDef',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
      continue
    }
    if (effect.kind === 'vuln') {
      result.push({
        label: '易伤',
        value: `${Number(value.toFixed(2))}%`,
        source,
        kind: 'vuln',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
      continue
    }
    if (effect.kind === 'elementVuln' && effect.element) {
      result.push({
        label: `${effect.element}抗性降低`,
        value: `${Number(value.toFixed(2))}%`,
        source,
        element: effect.element,
        kind: 'elementVuln',
        permanent,
        tags,
        key: effectBuffKey(effect),
      })
    }
  }
  return result
}

function collectBuffs(
  dataset: Dataset,
  character: Character,
  soul: Soul | null,
  grade: number,
  soulStar: number | undefined,
  mode: OptimizeMode,
  allowedElements: Set<string>,
  items: SlotItem[],
  entries: Candidate['entries'],
  setBonuses: Candidate['setBonuses'],
  breakBurst: boolean,
  breakCoverage = true,
  skillLevels?: SkillLevels,
): ActiveBuff[] {
  const buffs: ActiveBuff[] = []
  for (const { item } of items) {
    for (const main of item.main) {
      const ratio = RATIO_STATS.has(main.stat)
      buffs.push({
        label: main.name,
        value: `${ratio ? Number((main.value / 100).toFixed(2)) : main.value}${ratio ? '%' : ''}`,
        source: `${item.slotName}·${item.name}`,
        stat: main.stat,
        kind: 'main',
      })
    }
  }

  for (const entry of entries) {
    const table = dataset.entryTables.find((item) => item.id === entry.id)
    const level = table?.levels[entry.level - 1]
    if (!table || !level) continue
    buffs.push(
      ...effectBuffs(
        dataset,
        level.effects,
        `词条·${table.name} Lv${entry.level}`,
        mode,
        allowedElements,
        character,
        breakBurst,
        breakCoverage,
      ),
    )
  }

  for (const gradeEntry of character.grades) {
    if (gradeEntry.grade > grade) break
    buffs.push(
      ...effectBuffs(
        dataset,
        gradeEntry.effects,
        `定弦·${gradeEntry.name}`,
        mode,
        allowedElements,
        character,
        breakBurst,
        breakCoverage,
      ),
    )
  }
  for (const combo of character.combos ?? []) {
    for (const bonus of combo.gradeBonuses ?? []) {
      if (bonus.grade > grade) continue
      const base = combo.multipliers.at(-1) ?? 0
      const valueAtMaxLevel = bonus.multiplierValues?.at(-1) ?? bonus.value
      const percent =
        bonus.factorPercent !== undefined
          ? bonus.factorPercent
          : bonus.display === 'flat'
            ? valueAtMaxLevel
            : base > 0
              ? (valueAtMaxLevel / base) * 100
              : 0
      const gradeEntry = character.grades.find((entry) => entry.grade === bonus.grade)
      buffs.push({
        label: bonus.label,
        value: `${Number(percent.toFixed(2))}%`,
        source: `定弦·${gradeEntry?.name ?? bonus.grade}`,
        kind: 'mult',
        comboIds: [combo.id],
        permanent: true,
        tags: [ALWAYS_TAG],
      })
    }
  }
  for (const passive of character.passives) {
    buffs.push(
      ...effectBuffs(
        dataset,
        passive.effects,
        `天赋·${passive.title}`,
        mode,
        allowedElements,
        character,
        breakBurst,
        breakCoverage,
      ),
    )
  }
  for (let index = 0; index < character.skills.length; index += 1) {
    const skill = character.skills[index]
    if (skill.type !== 'active') continue
    buffs.push(
      ...effectBuffs(
        dataset,
        skillEffectsAtLevel(skill, index, skillLevels),
        `技能·${skill.title}`,
        mode,
        allowedElements,
        character,
        breakBurst,
        breakCoverage,
      ),
    )
  }

  if (soul) {
    const wanted = Math.max(0, Math.min(4, Math.round(soulStar ?? (soul.rarity >= 5 ? 0 : 4))))
    const soulGrade = soul.grades.find((entry) => entry.grade === wanted)
    if (soulGrade) {
      buffs.push(
        ...effectBuffs(
          dataset,
          soulGrade.effects,
          `灵子·${soul.name} ★${wanted}`,
          mode,
          allowedElements,
          character,
          breakBurst,
          breakCoverage,
        ),
      )
    }
  }

  for (const bonus of setBonuses) {
    const set = dataset.sets.find((entry) => entry.id === bonus.setId)
    if (!set) continue
    for (const effect of set.effects) {
      if (effect.pieces > bonus.pieces) continue
      buffs.push(
        ...effectBuffs(
          dataset,
          effect.effects,
          `套装·${set.name} ${bonus.pieces}件`,
          mode,
          allowedElements,
          character,
          breakBurst,
          breakCoverage,
        ),
      )
    }
  }

  return buffs
}

/**
 * Buff views that can be listed before equipment is solved: character grades,
 * passives, active skills and the selected soul grade.  Equipment-dependent
 * buffs (affixes / set bonuses) join the list once a result exists.
 */
export function characterIntrinsicBuffs(
  dataset: Dataset,
  character: Character,
  soul: Soul | null,
  grade: number,
  soulStar: number | undefined,
  mode: OptimizeMode,
  breakBurst: boolean,
  skillLevels?: SkillLevels,
): ActiveBuff[] {
  return collectBuffs(
    dataset,
    character,
    soul,
    grade,
    soulStar,
    mode,
    characterElements(character),
    [],
    [],
    [],
    breakBurst,
    true,
    skillLevels,
  )
}

/**
 * Yellow-tagged buffs that can come from any equipment affix roll or set for
 * this character, independent of the current best candidate.  The per-buff
 * "计入条件buff" list must include these even when the gated solver stopped
 * choosing them; otherwise a weak-but-selected equipment buff could never be
 * re-enabled.  Entry/set sources mirror `collectBuffs` exactly so the keys
 * match candidate buffs.
 */
export function equipmentConditionalBuffs(
  dataset: Dataset,
  character: Character,
  breakBurst: boolean,
): ActiveBuff[] {
  const allowedElements = characterElements(character)
  const buffs: ActiveBuff[] = []
  const push = (effects: Effect[], source: string) => {
    const views = effectBuffs(
      dataset,
      effects,
      source,
      'max',
      allowedElements,
      character,
      breakBurst,
      true,
    )
    for (const view of views) {
      if (hasDefaultNonFullCoverageTag(view.tags ?? [])) buffs.push(view)
    }
  }
  for (const table of dataset.entryTables) {
    for (const level of table.levels) {
      push(level.effects, `词条·${table.name} Lv${level.level}`)
    }
  }
  for (const set of dataset.sets) {
    for (const pieces of [2, 3, 4, 5]) {
      const effects = set.effects
        .filter((effect) => effect.pieces <= pieces)
        .flatMap((effect) => effect.effects)
      if (effects.length) push(effects, `套装·${set.name} ${pieces}件`)
    }
  }
  return buffs
}

type ScoreStats = ((
  stats: Float64Array,
  setCounts: Uint8Array,
) => number) & {
  /** Actual team score for display when `score` is a lexicographic key. */
  display?: (stats: Float64Array, setCounts: Uint8Array) => number
}

interface ScanSeed {
  score: number
  stats: Float64Array
  armorIndex: number
  accessoryIndex: number
}

/**
 * Element damage on an equipment part may be a main stat or a structured
 * affix effect.  A part with no element damage is neutral and must stay
 * eligible; only parts that actually carry an off-element bonus are dropped.
 */
function itemHasAllowedElements(item: Equipment, allowed: Set<string>): boolean {
  for (const main of item.main) {
    const element = ELEMENT_NAMES[main.stat]
    if (element && main.value !== 0 && !allowed.has(element)) return false
  }
  for (const entry of item.entries) {
    for (const [stat, value] of Object.entries(entry.attrs ?? {})) {
      const element = ELEMENT_NAMES[stat]
      if (element && value !== 0 && !allowed.has(element)) return false
    }
    for (const effect of entry.effects ?? []) {
      if (effect.kind !== 'stat' || !effect.stat || effect.value === 0) continue
      const element = ELEMENT_NAMES[effect.stat]
      if (element && !allowed.has(element)) return false
    }
  }
  return true
}

export function optimize(
  dataset: Dataset,
  request: OptimizeRequest,
  onProgress?: (done: number, total: number) => void,
  scoreStats?: ScoreStats,
): OptimizeResponse {
  const started = performance.now()
  const character = dataset.characters.find((item) => item.id === request.characterId)
  if (!character) throw new Error(`未知角色：${request.characterId}`)
  const level = Math.max(1, Math.min(100, Math.round(request.level)))
  const targetLevel = Math.max(1, Math.round(request.targetLevel ?? level))
  const grade = Math.max(0, Math.min(6, Math.round(request.grade)))
  const soul =
    request.soulId === null
      ? null
      : compatibleSouls(dataset, character).find((item) => item.id === request.soulId) ?? null
  const mode: OptimizeMode = request.mode
  const breakBurst = Boolean(request.breakBurst)
  const forceFourPiece = Boolean(request.forceFourPiece)
  const conditionalPolicy = conditionalPolicyFromRequest(request)
  const skillLevels = skillLevelsAtRank(character, level, request.rankLimit ?? 12)

  const rawSlots = equipmentBySlot(dataset)
  const allowedEquipmentElements = new Set(
    [character.mainElement, character.subElement].filter(
      (element): element is string => Boolean(element),
    ),
  )
  const slots = Object.fromEntries(
    Object.entries(rawSlots).map(([slot, list]) => {
      const filtered = list.filter((item) =>
        itemHasAllowedElements(item, allowedEquipmentElements),
      )
      if (!filtered.length) {
        throw new Error(`角色「${character.name}」没有元素匹配的${slot}部位`)
      }
      return [slot, filtered]
    }),
  ) as Record<number, Equipment[]>
  const setIndex = new Map(dataset.sets.map((set, index) => [set.id, index]))
  const entryIndex = new Map(dataset.entryTables.map((table, index) => [table.id, index]))
  const maxLevels = Uint8Array.from(dataset.entryTables.map((table) => table.maxLevel))
  const allowedElements = characterElements(character)
  const levelStats = entryLevelStats(dataset, mode, character, breakBurst, conditionalPolicy)

  const mainCache = new Map<string, Float64Array>()
  const itemMain = (item: Equipment): Float64Array => {
    let stats = mainCache.get(item.id)
    if (!stats) {
      stats = equipmentMainStats(item)
      mainCache.set(item.id, stats)
    }
    return stats
  }
  const itemLevelCache = new Map<string, Uint8Array>()
  const itemLevels = (item: Equipment): Uint8Array => {
    let levels = itemLevelCache.get(item.id)
    if (!levels) {
      levels = new Uint8Array(dataset.entryTables.length)
      for (const entry of item.entries) {
        const index = entryIndex.get(entry.id)
        if (index === undefined) continue
        if (entry.level > levels[index]) levels[index] = entry.level
      }
      itemLevelCache.set(item.id, levels)
    }
    return levels
  }

  const fixed = fixedStats(
    character,
    soul,
    grade,
    level,
    mode,
    request.soulStar,
    request.rankLimit,
    breakBurst,
    conditionalPolicy,
  )

  // 16 weapons × 10 tops × 10 bottoms = 1600
  const armor: ArmorCombo[] = []
  for (const weapon of slots[1]) {
    for (const top of slots[2]) {
      for (const bottom of slots[3]) {
        const main = newStats()
        const levels = new Uint8Array(dataset.entryTables.length)
        const counts = new Uint8Array(dataset.sets.length)
        for (const item of [weapon, top, bottom]) {
          const part = itemMain(item)
          const partLevels = itemLevels(item)
          for (let i = 0; i < N_TOTAL; i += 1) main[i] += part[i]
          for (let i = 0; i < levels.length; i += 1) levels[i] += partLevels[i]
          bump(counts, setIndex, item)
        }
        armor.push({ items: [weapon, top, bottom], main, levels, counts })
      }
    }
  }

  // 30 rings × 30 earrings = 900
  const accessories: AccessoryCombo[] = []
  for (const ring of slots[4]) {
    for (const earring of slots[5]) {
      const main = newStats()
      const levels = new Uint8Array(dataset.entryTables.length)
      const counts = new Uint8Array(dataset.sets.length)
      for (const item of [ring, earring]) {
        const part = itemMain(item)
        const partLevels = itemLevels(item)
        for (let i = 0; i < N_TOTAL; i += 1) main[i] += part[i]
        for (let i = 0; i < levels.length; i += 1) levels[i] += partLevels[i]
        bump(counts, setIndex, item)
      }
      accessories.push({ items: [ring, earring], main, levels, counts })
    }
  }

  const setCache = new Map<number, Float64Array>()
  const staticOutPct = new Set(['1001', '1003', '1005'])
  const addSetBundle = (
    stats: Float64Array,
    effects: Effect[],
  ): void => {
    for (const effect of effects) {
      if (
        effect.kind === 'stat' &&
        effect.stat &&
        staticOutPct.has(effect.stat) &&
        effect.condition === 'self' &&
        !effect.triggered
      ) {
        const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
        addOutOfCombatMap(stats, { [effect.stat]: effect.value * stacks })
      } else {
        addEffects(
          stats,
          [effect],
          mode,
          allowedElements,
          breakBurst,
          character,
          conditionalPolicy,
        )
      }
    }
  }
  const setStatsFor = (counts: Uint8Array): Float64Array => {
    let key = 0
    for (let i = 0; i < counts.length; i += 1) key = key * 5 + Math.min(counts[i], 4)
    const cached = setCache.get(key)
    if (cached) return cached
    const stats = newStats()
    for (let i = 0; i < counts.length; i += 1) {
      if (counts[i] < 2) continue
      const set = dataset.sets[i]
      for (const effect of set.effects) {
        if (effect.pieces <= counts[i]) {
          addSetBundle(stats, effect.effects)
        }
      }
    }
    setCache.set(key, stats)
    return stats
  }

  // Affix levels are shared, so cache the summed affix stats by the combined level
  // vector.  With at most 24 affix tables the vector packs into two <2^48 keys.
  const split = Math.ceil(dataset.entryTables.length / 2)
  const entryCache = new Map<number, Map<number, Float64Array>>()
  const entryStatsFor = (levels: Uint8Array): Float64Array => {
    let low = 0
    let high = 0
    for (let i = 0; i < split; i += 1) low = low * 16 + levels[i]
    for (let i = split; i < levels.length; i += 1) high = high * 16 + levels[i]
    let bucket = entryCache.get(low)
    if (!bucket) {
      bucket = new Map()
      entryCache.set(low, bucket)
    }
    let stats = bucket.get(high)
    if (!stats) {
      stats = sumEntryStats(levelStats, levels)
      bucket.set(high, stats)
    }
    return stats
  }

  const total = armor.length * accessories.length
  const baseArmor = newStats()
  const combined = newStats()
  const combinedLevels = new Uint8Array(dataset.entryTables.length)
  const counts = new Uint8Array(dataset.sets.length)
  const topScores: number[] = []
  const topStats: Float64Array[] = []
  const topArmor: number[] = []
  const topAcc: number[] = []
  const bestFourPiece = new Map<string, ScanSeed>()

  let done = 0
  let lastReport = 0
  for (let ai = 0; ai < armor.length; ai += 1) {
    addInto(baseArmor, fixed, armor[ai].main)
    for (let bi = 0; bi < accessories.length; bi += 1) {
      let hasFourPiece = false
      for (let s = 0; s < counts.length; s += 1) {
        counts[s] = armor[ai].counts[s] + accessories[bi].counts[s]
        if (counts[s] >= 4) hasFourPiece = true
      }
      if (forceFourPiece && !hasFourPiece) {
        done += 1
        if (done - lastReport >= 20000) {
          lastReport = done
          onProgress?.(done, total)
        }
        continue
      }
      for (let i = 0; i < combinedLevels.length; i += 1) {
        const level = armor[ai].levels[i] + accessories[bi].levels[i]
        combinedLevels[i] = level > maxLevels[i] ? maxLevels[i] : level
      }
      const entryStats = entryStatsFor(combinedLevels)
      const setStats = setStatsFor(counts)
      const accessoryMain = accessories[bi].main
      for (let i = 0; i < N_TOTAL; i += 1) {
        combined[i] = baseArmor[i] + accessoryMain[i] + entryStats[i] + setStats[i]
      }
      const score = scoreStats
        ? scoreStats(combined, counts)
        : scoreFast(combined, character, level, targetLevel, breakBurst, grade)

      for (let s = 0; s < counts.length; s += 1) {
        if (counts[s] < 4) continue
        const setId = dataset.sets[s]?.id
        if (!setId) continue
        const previous = bestFourPiece.get(setId)
        if (!previous || score > previous.score) {
          bestFourPiece.set(setId, {
            score,
            stats: Float64Array.from(combined),
            armorIndex: ai,
            accessoryIndex: bi,
          })
        }
      }

      if (topScores.length < TOP_KEEP || score > topScores[topScores.length - 1]) {
        let position = topScores.length
        while (position > 0 && score > topScores[position - 1]) position -= 1
        if (position < TOP_KEEP) {
          topScores.splice(position, 0, score)
          topStats.splice(position, 0, Float64Array.from(combined))
          topArmor.splice(position, 0, ai)
          topAcc.splice(position, 0, bi)
          if (topScores.length > TOP_KEEP) {
            topScores.pop()
            topStats.pop()
            topArmor.pop()
            topAcc.pop()
          }
        }
      }

      done += 1
      if (done - lastReport >= 20000) {
        lastReport = done
        onProgress?.(done, total)
      }
    }
  }
  onProgress?.(total, total)

  const toCandidate = (seed: ScanSeed): Candidate => {
    const armorCombo = armor[seed.armorIndex]
    const accessoryCombo = accessories[seed.accessoryIndex]
    const equipped = [...armorCombo.items, ...accessoryCombo.items]
    const items: SlotItem[] = equipped.map((item) => ({
      slot: item.slot,
      slotName: SLOT_NAMES[item.slot] ?? item.slotName,
      item,
    }))
    const itemCounts = new Uint8Array(dataset.sets.length)
    for (const item of equipped) {
      if (!item.setId) continue
      const index = setIndex.get(item.setId)
      if (index !== undefined) itemCounts[index] += 1
    }
    const entries = combinedEntryLevels(dataset, equipped).entries
    const equippedSets = dataset.sets
      .map((set, index) => ({ setId: set.id, name: set.name, pieces: itemCounts[index] }))
      .filter((entry) => entry.pieces >= 1)
    const setBonuses = equippedSets.filter((entry) => entry.pieces >= 2)
    const signature = setBonuses
      .map((entry) => `${entry.setId}x${entry.pieces}`)
      .sort()
      .join('|')
    const stats = seed.stats
    const teamScore = scoreStats?.display?.(stats, itemCounts)
    const damage = damageOf(stats, character, level, targetLevel, breakBurst, grade)
    const buffs = collectBuffs(
      dataset,
      character,
      soul,
      grade,
      request.soulStar,
      mode,
      allowedElements,
      items,
      entries,
      setBonuses,
      breakBurst,
      true,
      skillLevels,
    )
    let comboStats = stats
    let comboBuffs = buffs
    if (breakBurst) {
      comboStats = Float64Array.from(stats)
      const addDelta = (effects: Effect[] | undefined) =>
        addBreakCoverageDelta(comboStats, effects, allowedElements, character, conditionalPolicy)
      for (const gradeEntry of character.grades) {
        if (gradeEntry.grade > grade) break
        addDelta(gradeEntry.effects)
      }
      for (let index = 0; index < character.skills.length; index += 1) {
        const skill = character.skills[index]
        if (skill.type === 'active') {
          addDelta(skillEffectsAtLevel(skill, index, skillLevels))
        }
      }
      for (const passive of character.passives) addDelta(passive.effects)
      if (soul) {
        const wanted = Math.max(
          0,
          Math.min(4, Math.round(request.soulStar ?? (soul.rarity >= 5 ? 0 : 4))),
        )
        const soulGrade = soul.grades.find((entry) => entry.grade === wanted)
        if (soulGrade) addDelta(soulGrade.effects)
      }
      for (const entry of entries) {
        const tableIndex = entryIndex.get(entry.id)
        const table = tableIndex === undefined ? undefined : dataset.entryTables[tableIndex]
        const levelEntry = table?.levels[entry.level - 1]
        if (levelEntry) addDelta(levelEntry.effects)
      }
      for (const bonus of setBonuses) {
        const set = dataset.sets.find((entry) => entry.id === bonus.setId)
        if (!set) continue
        for (const effect of set.effects) {
          if (effect.pieces > bonus.pieces) continue
          addDelta(effect.effects)
        }
      }
      comboBuffs = collectBuffs(
        dataset,
        character,
        soul,
        grade,
        request.soulStar,
        mode,
        allowedElements,
        items,
        entries,
        setBonuses,
        breakBurst,
        false,
        skillLevels,
      )
    }
    return {
      score: seed.score,
      teamScore,
      items,
      entries,
      stats: damage.stats,
      baseStats: damage.stats,
      rawStats: Array.from(stats),
      baseRawStats: Array.from(stats),
      ...(breakBurst
        ? { comboRawStats: Array.from(comboStats), comboBuffs }
        : {}),
      buffs,
      soulId: soul?.id ?? null,
      soulStar: request.soulStar,
      equippedSets,
      setBonuses,
      components: damage.components,
      combos: (character.combos ?? []).map((combo) =>
        comboDamage(
          comboStats,
          character,
          level,
          combo,
          comboSkillLevel(skillLevels, combo.category),
          comboBuffs,
          targetLevel,
          breakBurst,
          grade,
        ),
      ),
      skillLevels,
      signature,
    }
  }

  const ranked: Candidate[] = topScores.map((_, index) =>
    toCandidate({
      score: topScores[index],
      stats: topStats[index],
      armorIndex: topArmor[index],
      accessoryIndex: topAcc[index],
    }),
  )
  const seen = new Set<string>()
  const chosen: Candidate[] = []
  for (const candidate of ranked) {
    if (seen.has(candidate.signature)) continue
    seen.add(candidate.signature)
    chosen.push(candidate)
    if (chosen.length >= 5) break
  }
  if (chosen.length < 5) {
    for (const candidate of ranked) {
      if (chosen.includes(candidate)) continue
      chosen.push(candidate)
      if (chosen.length >= 5) break
    }
  }

  return {
    candidates: chosen,
    top: ranked.slice(0, 20),
    diverse: [...bestFourPiece.values()].map((seed) => toCandidate(seed)),
    combos: total,
    elapsedMs: performance.now() - started,
  }
}
