import type {
  ActiveBuff,
  Character,
  CharacterCombo,
  ComboBuffView,
  ComboConditional,
  ComboDamageResult,
  ComboElementDamage,
  ComboFactors,
  ComboMarkDamage,
  ComboMarkPart,
  DamageComponentResult,
  DamageResult,
  Effect,
  FinalStats,
  MultiplierZoneRow,
  OptimizeMode,
  RotationComponent,
} from './types'
import { breakWindowCoverage } from './buffTags'
import type { ConditionalBuffPolicy } from './conditionalBuffs'
import { effectCountsAtFullCoverage, effectMarkedFullCoverage } from './conditionalBuffs'

/**
 * Hide 「定弦N …」 clauses from a combo note while the selected grade is
 * below N. The data notes are shared by all grades, so this is where the
 * display adapts to the active grade.
 */
export function visibleComboNote(note: string, grade: number): string {
  if (!note) return ''
  return note
    .split('；')
    .filter((part) => {
      const match = /定弦\s*(\d+)/.exec(part)
      return !match || Number(match[1]) <= grade
    })
    .join('；')
}

/**
 * Aggregate per-combo grade multipliers for the rotation-level damage score.
 * Combo rows carry the exact additive bonus; the optimizer only knows a
 * category share, so weight the bonus by each combo's Lv12 multiplier.
 */
export function gradeMultiplierFactor(
  character: Character,
  grade: number,
  category: string,
): number {
  if (grade <= 0) return 1
  let base = 0
  let boosted = 0
  for (const combo of character.combos ?? []) {
    if (combo.category !== category) continue
    const weight = combo.multipliers.at(-1) ?? 0
    base += weight
    let additive = 0
    let factor = 1
    for (const entry of combo.gradeBonuses ?? []) {
      if (grade < entry.grade) continue
      if (entry.factorPercent !== undefined) {
        factor *= 1 + entry.factorPercent / 100
      } else {
        additive += entry.multiplierValues?.at(-1) ?? entry.value
      }
    }
    boosted += (weight + additive) * factor
  }
  return base > 0 ? boosted / base : 1
}

/** Target takes +50% damage while its stance is broken. */
export const BREAK_DAMAGE_MULTIPLIER = 1.5

/** Stat ids kept in the hot array. Order matters: the array is reused millions of times. */
export const STAT_KEYS = [
  '1', '3', '5',
  '7', '8', '21', '23', '29', '107',
  '51', '52', '53', '54', '55', '56', '57', '58', '59', '60',
  '105', '118',
  '125', '127', '129', '131', '133',
  '229', '230', '231',
  '1001', '1003', '1005', '1229',
  // 2229 is panel-fixed overload (equipment/soul/static grade stats);
  // 22291 is in-combat fixed overload, added after the in-combat percentage.
  '2001', '2003', '2005', '2229', '22291',
  // Out-of-combat (second-stage) percentages for ATK / DEF / HP.
  '11001', '11003', '11005',
] as const

export const N_STATS = STAT_KEYS.length

export const IDX: Record<string, number> = Object.fromEntries(
  STAT_KEYS.map((key, index) => [key, index]),
)

export const EXTRA = {
  overloadDmg: N_STATS,
  enemyDef: N_STATS + 1,
  vuln: N_STATS + 2,
  mult: N_STATS + 3,
} as const

export const MULT_CATEGORIES = ['普攻', '重击', '星鸣技', '星决技', '星携技'] as const
export type MultCategory = (typeof MULT_CATEGORIES)[number]

export const MULT_INDEX: Record<string, number> = Object.fromEntries(
  MULT_CATEGORIES.map((category, index) => [category, EXTRA.mult + index]),
)

/** Scalar sum of explicit all-element bonuses, kept for the panel split. */
export const ALL_ELEMENT_INDEX = EXTRA.mult + MULT_CATEGORIES.length

export const N_TOTAL = ALL_ELEMENT_INDEX + 1

export const ELEMENT_NAMES: Record<string, string> = {
  '51': '无',
  '52': '火',
  '53': '风',
  '54': '地',
  '55': '木',
  '56': '冰',
  '57': '水',
  '58': '雷',
  '59': '光',
  '60': '暗',
}

export const ELEMENT_IDS: Record<string, string> = Object.fromEntries(
  Object.entries(ELEMENT_NAMES).map(([id, name]) => [name, id]),
)

/**
 * Raw loadout values for these stats are basis points (1500 = 15%).
 * Text-effect values are already display units (15 = 15%) and must not be divided.
 */
export const RATIO_STATS = new Set([
  '7', '8', '21', '23', '29', '105', '118',
  '51', '52', '53', '54', '55', '56', '57', '58', '59', '60',
  '125', '127', '129', '131', '133', '231',
  '1001', '1003', '1005', '1229',
  '11001', '11003', '11005',
])

/**
 * Equipment affixes and main stats, plus soul sub-stats, put their ATK/DEF/HP
 * percentages into the out-of-combat (second-stage) pool.  Combat effects keep
 * using 1001/1003/1005.
 */
export function outOfCombatStat(stat: string): string {
  if (stat === '1001') return '11001'
  if (stat === '1003') return '11003'
  if (stat === '1005') return '11005'
  return stat
}

export function addOutOfCombatMap(
  stats: Float64Array,
  map: Record<string, number> | undefined | null,
): void {
  if (!map) return
  for (const [stat, raw] of Object.entries(map)) addRaw(stats, outOfCombatStat(stat), raw)
}

export function newStats(): Float64Array {
  return new Float64Array(N_TOTAL)
}

export function addRaw(stats: Float64Array, stat: string, raw: number): void {
  const index = IDX[stat]
  if (index === undefined || !Number.isFinite(raw)) return
  stats[index] += RATIO_STATS.has(stat) ? raw / 100 : raw
}

export function addRawMap(stats: Float64Array, map: Record<string, number> | undefined | null): void {
  if (!map) return
  for (const [stat, raw] of Object.entries(map)) addRaw(stats, stat, raw)
}

function addEffectValue(stats: Float64Array, effect: Effect, value: number): void {
  switch (effect.kind) {
    case 'stat': {
      const statKey = effectStatKey(effect)
      if (!statKey) return
      const index = IDX[statKey]
      if (index !== undefined) stats[index] += value
      break
    }
    case 'allElement': {
      // 全属性增伤覆盖无属性与九大元素共 10 个通道
      for (let id = 51; id <= 60; id += 1) stats[IDX[String(id)]] += value
      stats[ALL_ELEMENT_INDEX] += value
      break
    }
    case 'overloadDmg':
      stats[EXTRA.overloadDmg] += value
      break
    case 'enemyDef':
      stats[EXTRA.enemyDef] += value
      break
    case 'vuln':
      stats[EXTRA.vuln] += value
      break
    case 'elementVuln': {
      if (!effect.element) return
      const id = ELEMENT_IDS[effect.element]
      if (id) stats[IDX[id]] += value
      break
    }
    case 'mult': {
      if (!effect.skill) return
      const index = MULT_INDEX[effect.skill]
      if (index !== undefined) stats[index] += value
      break
    }
    default:
      break
  }
}

/**
 * Map an effect's stat id to its storage slot. Fixed overload from a static
 * character-grade passive is part of the out-of-combat panel (2229), while
 * triggered/proc fixed overload is an in-combat fixed bonus (22291) that is
 * added after the in-combat percentage.
 */
export function effectStatKey(effect: Effect): string | undefined {
  if (effect.kind !== 'stat' || !effect.stat) return undefined
  if (effect.stat !== '2229') return effect.stat
  const panelFixed = !effect.triggered && (effect.source ?? '').startsWith('grade:')
  return panelFixed ? '2229' : '22291'
}

export function addEffect(
  stats: Float64Array,
  effect: Effect,
  mode: OptimizeMode,
  allowedElements?: Set<string>,
  breakBurst = false,
  character?: Character,
  policy?: ConditionalBuffPolicy,
): void {
  const isBreak = effect.condition === 'break'
  if (isBreak) {
    if (!breakBurst) return
  } else {
    if (effect.condition !== 'self') return
    if (mode === 'stable' && effect.triggered) return
  }
  if (effect.requiredElements?.length) {
    if (!allowedElements) return
    if (!effect.requiredElements.some((element) => allowedElements.has(element))) return
  }
  // Yellow-tagged buffs are default non-full-coverage: only an explicit
  // per-buff "视为全覆盖" selection counts them at full value.
  if (character && policy && !effectCountsAtFullCoverage(effect, character, policy)) return
  const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
  const fullCoverage = effectMarkedFullCoverage(effect, policy)
  const coverage = isBreak ? (fullCoverage ? 1 : breakWindowCoverage(effect)) : 1
  const value = effect.value * stacks * coverage
  if (!Number.isFinite(value) || value === 0) return
  addEffectValue(stats, effect, value)
}

/**
 * Add the portion of break effects discounted by the coverage window.
 * Equipment calculations use the discounted values; skill details call this
 * on top of the discounted raw stats so break effects cover the whole skill.
 */
export function addBreakCoverageDelta(
  stats: Float64Array,
  effects: Effect[] | undefined,
  allowedElements?: Set<string>,
  character?: Character,
  policy?: ConditionalBuffPolicy,
): void {
  if (!effects) return
  for (const effect of effects) {
    if (effect.condition !== 'break') continue
    if (effect.requiredElements?.length) {
      if (!allowedElements) continue
      if (!effect.requiredElements.some((element) => allowedElements.has(element))) continue
    }
    // Excluded conditional buffs contribute nothing in skill details either;
    // a buff selected as full coverage already counts at 100% in the base.
    if (character && policy) {
      if (!effectCountsAtFullCoverage(effect, character, policy)) continue
      if (effectMarkedFullCoverage(effect, policy)) continue
    }
    const coverage = breakWindowCoverage(effect)
    if (coverage >= 1) continue
    const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
    const delta = effect.value * stacks * (1 - coverage)
    if (!Number.isFinite(delta) || delta === 0) continue
    addEffectValue(stats, effect, delta)
  }
}

export function addEffects(
  stats: Float64Array,
  effects: Effect[] | undefined,
  mode: OptimizeMode,
  allowedElements?: Set<string>,
  breakBurst = false,
  character?: Character,
  policy?: ConditionalBuffPolicy,
): void {
  if (!effects) return
  for (const effect of effects) {
    addEffect(stats, effect, mode, allowedElements, breakBurst, character, policy)
  }
}

function staged(raw: number, outPct: number, outFlat: number, inPct: number): number {
  return (raw * (1 + outPct / 100) + outFlat) * (1 + inPct / 100)
}

export function finalStats(stats: Float64Array): FinalStats {
  const atk = staged(
    stats[IDX['1']],
    stats[IDX['11001']],
    stats[IDX['2001']],
    stats[IDX['1001']],
  )
  const def = staged(
    stats[IDX['3']],
    stats[IDX['11003']],
    stats[IDX['2003']],
    stats[IDX['1003']],
  )
  const hp = staged(
    stats[IDX['5']],
    stats[IDX['11005']],
    stats[IDX['2005']],
    stats[IDX['1005']],
  )
  const overload =
    (stats[IDX['229']] + stats[IDX['2229']]) * (1 + stats[IDX['1229']] / 100) +
    stats[IDX['22291']]
  const elements: Record<string, number> = {}
  for (let id = 51; id <= 60; id += 1) {
    const name = ELEMENT_NAMES[String(id)]
    elements[name] = stats[IDX[String(id)]] / 100
  }
  return {
    atk,
    def,
    hp,
    critRate: Math.min(1, Math.max(0, stats[IDX['7']] / 100)),
    critDmg: Math.max(1, stats[IDX['8']] / 100),
    overload,
    overloadCrit: Math.min(1, Math.max(0, stats[IDX['231']] / 100)),
    pen: Math.max(0, stats[IDX['29']] / 100),
    flatPen: Math.max(0, stats[IDX['107']]),
    damageBonus: stats[IDX['21']] / 100,
    energyRecharge: stats[IDX['105']] / 100,
    cooldownReduction: stats[IDX['118']] / 100,
    elements,
    allElement: Math.max(0, stats[ALL_ELEMENT_INDEX] / 100),
    overloadDmg: stats[EXTRA.overloadDmg] / 100,
    enemyDefReduction: Math.max(0, stats[EXTRA.enemyDef] / 100),
    vulnerability: stats[EXTRA.vuln] / 100,
  }
}

const CATEGORY_STAT: Record<string, string> = {
  普攻: '125',
  重击: '127',
  星鸣技: '129',
  星决技: '133',
  跃击: '131',
}

/**
 * Additive bonus totals for each damage multiplier zone, split between the
 * build itself and teammate buffs. Values stay in display units (percent
 * points for `percent` rows, raw points for `number` rows).
 */
export function multiplierZoneRows(
  character: Character,
  selfRaw: ArrayLike<number>,
  totalRaw: ArrayLike<number>,
): MultiplierZoneRow[] {
  const rows: MultiplierZoneRow[] = []
  const at = (raw: ArrayLike<number>, index: number): number => raw[index] ?? 0
  const add = (
    key: string,
    label: string,
    index: number,
    format: MultiplierZoneRow['format'] = 'percent',
  ) => {
    const self = at(selfRaw, index)
    const total = at(totalRaw, index)
    rows.push({ key, label, self, team: total - self, total, format })
  }
  const addIndex = (key: string, label: string, id: string, format: 'percent' | 'number' = 'percent') =>
    add(key, label, IDX[id], format)

  addIndex('out-of-combat-atk', '局外攻击', '11001')
  addIndex('in-combat-atk', '局内攻击', '1001')
  const bases = new Set((character.combos ?? []).map((combo) => combo.basis))
  if (bases.has('DEF')) addIndex('in-combat-def', '局内防御', '1003')
  if (bases.has('HP')) addIndex('in-combat-hp', '局内生命', '1005')
  addIndex('crit-rate', '暴击率', '7')
  addIndex('crit-dmg', '爆伤', '8')
  add('enemy-def', '减防', EXTRA.enemyDef)
  addIndex('pen', '穿透', '29')
  addIndex('flat-pen', '固定穿透', '107', 'number')
  // These sources all add into the same general damage factor.
  const generalZone = (raw: ArrayLike<number>): number => {
    let total = at(raw, IDX['21']) + at(raw, EXTRA.overloadDmg) + at(raw, EXTRA.vuln)
    for (const stat of Object.values(CATEGORY_STAT)) total += at(raw, IDX[stat])
    return total
  }
  const generalSelf = generalZone(selfRaw)
  const generalTotal = generalZone(totalRaw)
  rows.push({
    key: 'general-dmg',
    label: '通用增伤',
    self: generalSelf,
    team: generalTotal - generalSelf,
    total: generalTotal,
    format: 'percent',
  })

  // Collapse 全属性增伤 and every single-element part into one overview row.
  const elementZone = (raw: ArrayLike<number>): number => {
    const all = at(raw, ALL_ELEMENT_INDEX)
    let total = all
    for (const id of Object.values(ELEMENT_IDS)) total += at(raw, IDX[id]) - all
    return total
  }
  const elementSelf = elementZone(selfRaw)
  const elementTotal = elementZone(totalRaw)
  rows.push({
    key: 'element-dmg',
    label: '属性增伤',
    self: elementSelf,
    team: elementTotal - elementSelf,
    total: elementTotal,
    format: 'percent',
  })

  const overload = (raw: ArrayLike<number>): number =>
    (at(raw, IDX['229']) + at(raw, IDX['2229'])) * (1 + at(raw, IDX['1229']) / 100) +
    at(raw, IDX['22291'])
  const selfOverload = overload(selfRaw)
  const totalOverload = overload(totalRaw)
  rows.push({
    key: 'overload',
    label: '超限强度',
    self: selfOverload,
    team: totalOverload - selfOverload,
    total: totalOverload,
    format: 'number',
  })
  addIndex('overload-crit', '超限会心', '231')
  return rows.filter((row) => Math.abs(row.total) > 1e-9)
}

function elementFactor(stats: Float64Array, elements: [string, number][]): number {
  if (!elements.length) return 1
  let factor = 0
  let weight = 0
  for (const [name, share] of elements) {
    const id = ELEMENT_IDS[name] ?? '51'
    factor += share * Math.max(0, 1 + stats[IDX[id]] / 100)
    weight += share
  }
  return weight > 0 ? factor / weight : 1
}

export function targetDefense(level: number): number {
  return 500 + 5 * level
}

export function levelSuppression(attackerLevel: number, targetLevel: number): number {
  return 0.96 ** Math.max(0, targetLevel - attackerLevel)
}

function defenseFactor(
  stats: Float64Array,
  attackerLevel: number,
  targetLevel = attackerLevel,
): number {
  const scale = targetDefense(attackerLevel)
  const enemyDef = targetDefense(targetLevel)
  const enemyDefReduction = Math.max(0, stats[EXTRA.enemyDef] / 100)
  const flatPen = Math.max(0, stats[IDX['107']])
  const pen = Math.max(0, stats[IDX['29']] / 100)
  const effective = Math.max(0, enemyDef * (1 - enemyDefReduction) - flatPen) * (1 - pen)
  return scale / (scale + effective)
}

function evaluateComponent(
  stats: Float64Array,
  final: FinalStats,
  defFactor: number,
  levelFactor: number,
  rawRatio: number,
  category: string,
  basisType: 'ATK' | 'DEF' | 'HP',
  elements: [string, number][],
  overload: boolean,
  share: number,
  breakFactor = 1,
): DamageComponentResult {
  let ratio = rawRatio
  const multIndex = MULT_INDEX[category]
  if (multIndex !== undefined) ratio *= 1 + stats[multIndex] / 100

  const basis = basisType === 'DEF' ? final.def : basisType === 'HP' ? final.hp : final.atk
  const base = (basis * ratio) / 100
  const elemFactor = elementFactor(stats, elements)
  const categoryStat = overload ? null : CATEGORY_STAT[category]
  const categoryBonus = categoryStat ? stats[IDX[categoryStat]] / 100 : 0
  const generalFactor = Math.max(
    0,
    1 +
      final.damageBonus +
      categoryBonus +
      (overload ? final.overloadDmg : 0) +
      final.vulnerability,
  )
  const strengthFactor = overload
    ? Math.max(1, 1 + final.overload / 100)
    : 1 + final.overload / 4000
  const critRate = overload ? final.overloadCrit : final.critRate
  const critMult = overload ? 2 : final.critDmg
  const critFactor = 1 + critRate * (critMult - 1)
  const damage =
    base *
    defFactor *
    levelFactor *
    elemFactor *
    generalFactor *
    strengthFactor *
    critFactor *
    breakFactor

  return {
    category,
    share,
    ratio,
    basis: basisType,
    damage,
    defFactor,
    levelFactor,
    elementFactor: elemFactor,
    generalFactor,
    strengthFactor,
    critFactor,
    breakFactor,
    critRate,
    critMult,
  }
}

export function damageOf(
  stats: Float64Array,
  character: Character,
  level: number,
  targetLevel = level,
  breakBurst = false,
  grade = 0,
): DamageResult {
  const final = finalStats(stats)
  const rotation = character.rotation
  const defFactor = defenseFactor(stats, level, targetLevel)
  const levelFactor = levelSuppression(level, targetLevel)
  const breakFactor = breakBurst ? BREAK_DAMAGE_MULTIPLIER : 1
  const components: DamageComponentResult[] = []

  for (const component of rotation.components as RotationComponent[]) {
    const overload = component.category === '超限'
    const marks = component.overloadMarks ?? 0
    const ratio = overload
      ? 40 * marks
      : rotation.nominal * component.share * gradeMultiplierFactor(character, grade, component.category)
    if (ratio <= 0) continue

    components.push(
      evaluateComponent(
        stats,
        final,
        defFactor,
        levelFactor,
        ratio,
        component.category,
        component.basis,
        component.elements,
        overload,
        component.share,
        breakFactor,
      ),
    )
  }

  const total = components.reduce((sum, component) => sum + component.damage, 0)
  return { total, components, stats: final, setBonuses: [] }
}

/**
 * Relative shares of one character's own damage components.  This is always
 * based on the components' own total; team mode must not divide them by the
 * whole-party damage shown on the result card.
 */
export function componentShares(components: DamageComponentResult[]): number[] {
  const total = components.reduce((sum, component) => sum + component.damage, 0)
  return components.map((component) => (total > 0 ? component.damage / total : 0))
}

const STAT_CATEGORY: Record<string, string> = Object.fromEntries(
  Object.entries(CATEGORY_STAT).map(([category, stat]) => [stat, category]),
)

function normalizeElements(
  elements: [string, number][] | undefined,
  fallback: [string, number][],
): [string, number][] {
  if (!elements?.length) return fallback
  const total = elements.reduce((sum, [, share]) => sum + Math.max(0, share), 0)
  if (total <= 0) return fallback
  return elements.map(([element, share]) => [element, Math.max(0, share) / total])
}

function buffApplies(buff: ActiveBuff, combo: CharacterCombo, full: boolean): boolean {
  if (buff.kind === 'overloadDmg') {
    return (
      full &&
      combo.markDealsDamage !== false &&
      (combo.markMax > 0 || combo.markCost > 0)
    )
  }
  if (buff.kind === 'mult') {
    if (buff.comboIds?.length) return buff.comboIds.includes(combo.id)
    return buff.skill === combo.category
  }
  if (buff.kind === 'elementVuln') {
    return combo.elements.some(([element]) => element === buff.element)
  }
  if (buff.kind === 'stat' || buff.kind === 'main') {
    const element = ELEMENT_NAMES[buff.stat ?? '']
    if (element) return combo.elements.some(([name]) => name === element)
    const category = STAT_CATEGORY[buff.stat ?? '']
    if (category) return category === combo.category
  }
  return true
}

function buffViews(
  buffs: ActiveBuff[],
  combo: CharacterCombo,
): ComboBuffView[] {
  const views: ComboBuffView[] = []
  for (const buff of buffs) {
    if (buff.kind === 'main') continue
    if (Number.isFinite(Number.parseFloat(buff.value)) && Number.parseFloat(buff.value) === 0) {
      continue
    }
    const base = buffApplies(buff, combo, false)
    const full = buffApplies(buff, combo, true)
    if (!base && !full) continue
    views.push({
      label: buff.label,
      value: buff.value,
      source: buff.source,
      scope: base ? 'base' : 'full',
      permanent: buff.permanent,
      tags: buff.tags,
    })
  }
  return views
}

function comboFactors(
  stats: Float64Array,
  final: FinalStats,
  defFactor: number,
  levelFactor: number,
  category: string,
  basisType: 'ATK' | 'DEF' | 'HP',
  multiplier: number,
  elementFactor: number,
  breakFactor: number,
): ComboFactors {
  const multIndex = MULT_INDEX[category]
  const ratio = multiplier * (multIndex === undefined ? 1 : 1 + stats[multIndex] / 100)
  const categoryStat = CATEGORY_STAT[category]
  const categoryBonus = categoryStat ? stats[IDX[categoryStat]] / 100 : 0
  const generalFactor = Math.max(
    0,
    1 + final.damageBonus + categoryBonus + final.vulnerability,
  )
  const strengthFactor = 1 + final.overload / 4000
  const critRate = final.critRate
  const critMult = final.critDmg
  return {
    basis: basisType,
    basisValue:
      basisType === 'DEF' ? final.def : basisType === 'HP' ? final.hp : final.atk,
    multiplier,
    ratio,
    defenseFactor: defFactor,
    levelFactor,
    elementFactor,
    generalFactor,
    strengthFactor,
    critFactor: 1 + critRate * (critMult - 1),
    breakFactor,
    critRate,
    critMult,
  }
}

/**
 * Damage of one skill/combo cast, plus the same cast at the skill's full
 * consumable-mark count.  Mark riders are the same 40%-ATK overload hit used
 * by the rotation, so no separate formula is introduced.
 *
 * The full column also assumes "持有 N 枚 X 印记" conditionals are active.
 * Holding/spending marks themselves are deliberately not modelled here.
 */
export function comboDamage(
  stats: Float64Array,
  character: Character,
  level: number,
  combo: CharacterCombo,
  skillLevel: number,
  buffs: ActiveBuff[] = [],
  targetLevel = level,
  breakBurst = false,
  grade = 0,
): ComboDamageResult {
  const final = finalStats(stats)
  const defFactor = defenseFactor(stats, level, targetLevel)
  const levelFactor = levelSuppression(level, targetLevel)
  const breakFactor = breakBurst ? BREAK_DAMAGE_MULTIPLIER : 1
  const index = Math.max(1, Math.min(combo.multipliers.length, Math.round(skillLevel))) - 1
  const baseMultiplier =
    combo.multipliers[index] ?? combo.multipliers[combo.multipliers.length - 1] ?? 0
  const hitParts = (combo.hitParts ?? []).map((part) => ({
    count: part.count,
    value: part.multipliers[index] ?? 0,
  }))
  const hitCount = combo.hitCount ?? hitParts.reduce((sum, part) => sum + part.count, 0)
  const gradeBonuses = (combo.gradeBonuses ?? []).filter((entry) => grade >= entry.grade)
  const gradeBonus = gradeBonuses.reduce(
    (sum, entry) =>
      sum +
      (entry.factorPercent !== undefined
        ? 0
        : (entry.multiplierValues?.[index] ?? entry.value)),
    0,
  )
  const gradeBonusFlat = gradeBonuses.reduce(
    (sum, entry) =>
      sum +
      (entry.display === 'flat' && entry.factorPercent === undefined
        ? (entry.multiplierValues?.[index] ?? entry.value)
        : 0),
    0,
  )
  const gradeBonusFactor = gradeBonuses.reduce(
    (factor, entry) => factor * (1 + (entry.factorPercent ?? 0) / 100),
    1,
  )
  const multiplier = (baseMultiplier + gradeBonus) * gradeBonusFactor
  const fallbackElements =
    character.rotation.components.find((component) => component.category === combo.category)
      ?.elements ??
    character.rotation.components[0]?.elements ??
    ([[character.mainElement, 1]] as [string, number][])
  const elements = normalizeElements(combo.elements, fallbackElements)
  const conditionals = combo.conditionals ?? []
  const conditionalValue = (entry: ComboConditional): number =>
    entry.upgradedMultiplierValues?.[index] ??
    entry.upgradedValue ??
    entry.multiplierValues?.[index] ??
    entry.value
  const conditionalLabel = (entry: ComboConditional): string => {
    let label = entry.label
    const baseValue = entry.multiplierValues?.[index]
    if (baseValue !== undefined) {
      label = label.replaceAll(
        `+${entry.value}%`,
        `+${Number(baseValue.toFixed(2))}%`,
      )
    }
    const upgraded = entry.upgradedMultiplierValues?.[index]
    if (upgraded !== undefined && entry.upgradedValue !== undefined) {
      label = label.replaceAll(
        `+${entry.upgradedValue}%`,
        `+${Number(upgraded.toFixed(2))}%`,
      )
    }
    return label
  }
  const multIndex = MULT_INDEX[combo.category]
  const categoryMultiplier = multIndex === undefined ? 1 : 1 + stats[multIndex] / 100
  const basisValue =
    combo.basis === 'DEF' ? final.def : combo.basis === 'HP' ? final.hp : final.atk
  const categoryStat = CATEGORY_STAT[combo.category]
  const categoryBonus = categoryStat ? stats[IDX[categoryStat]] / 100 : 0
  const generalFactor = Math.max(
    0,
    1 + final.damageBonus + categoryBonus + final.vulnerability,
  )
  const strengthFactor = 1 + final.overload / 4000
  const critRate = final.critRate
  const critMult = final.critDmg
  const critFactor = 1 + critRate * (critMult - 1)
  const overloadCritRate = final.overloadCrit
  const overloadCritMult = 2
  const overloadCritFactor = 1 + overloadCritRate * (overloadCritMult - 1)
  const unit =
    (basisValue / 100) *
    defFactor *
    levelFactor *
    generalFactor *
    strengthFactor *
    critFactor *
    breakFactor

  const split = (
    elementBonusFor: (element: string) => number,
    elementMultiplierFor: (element: string) => number,
  ): { list: ComboElementDamage[]; total: number; weightedFactor: number } => {
    const list = elements.map(([element, share]) => {
      const elementBonus = elementBonusFor(element)
      const elementFactor = Math.max(0, 1 + elementBonus / 100)
      const elementMultiplier = elementMultiplierFor(element)
      const damage = unit * elementMultiplier * categoryMultiplier * elementFactor
      return {
        element,
        share,
        multiplier: elementMultiplier,
        damage,
        elementFactor,
        elementBonus,
      }
    })
    const total = list.reduce((sum, entry) => sum + entry.damage, 0)
    const weightedFactor = list.reduce(
      (sum, entry) => sum + entry.share * entry.elementFactor,
      0,
    )
    return { list, total, weightedFactor }
  }

  const base = split(
    (element) => (final.elements[element] ?? 0) * 100,
    (element) => multiplier * (elements.find(([name]) => name === element)?.[1] ?? 0),
  )

  const globalAdd = conditionals
    .filter((entry) => entry.kind === 'multiplier' && !entry.element)
    .reduce((sum, entry) => sum + conditionalValue(entry), 0)
  const elementAdds = new Map<string, number>()
  const elementBonuses = new Map<string, number>()
  for (const entry of conditionals) {
    if (entry.kind === 'multiplier' && entry.element) {
      elementAdds.set(
        entry.element,
        (elementAdds.get(entry.element) ?? 0) + conditionalValue(entry),
      )
    }
    if (entry.kind === 'elementBonus' && entry.element) {
      elementBonuses.set(
        entry.element,
        (elementBonuses.get(entry.element) ?? 0) + entry.value,
      )
    }
  }
  const fullRaw = (baseMultiplier + gradeBonus + globalAdd) * gradeBonusFactor
  const full = split(
    (element) => (final.elements[element] ?? 0) * 100 + (elementBonuses.get(element) ?? 0),
    (element) =>
      fullRaw * (elements.find(([name]) => name === element)?.[1] ?? 0) +
      (elementAdds.get(element) ?? 0),
  )

  const markPlans: ComboMarkPart[][] =
    combo.markPlans?.length
      ? combo.markPlans
      : (() => {
          const count = Math.max(0, Math.min(99, combo.markMax || combo.markCost || 0))
          if (!count) return []
          return [[{ element: elements[0]?.[0] ?? '无', count }]]
        })()
  let markDamage = 0
  let markPlan: ComboMarkPart[] = []
  let markBreakdown: ComboMarkDamage[] = []
  if (combo.markDealsDamage !== false) {
    for (const plan of markPlans) {
      const parts = plan.filter((part) => part.count > 0)
      if (!parts.length) continue
      let total = 0
      const breakdown = parts.map((part) => {
        const overload = evaluateComponent(
          stats,
          final,
          defFactor,
          levelFactor,
          40 * part.count,
          '超限',
          'ATK',
          [[part.element, 1]],
          true,
          0,
          breakFactor,
        )
        total += overload.damage
        return {
          ...part,
          damage: overload.damage,
          multiplier: 40 * part.count,
          elementFactor: overload.elementFactor,
          elementBonus: (final.elements[part.element] ?? 0) * 100,
        }
      })
      if (total > markDamage) {
        markDamage = total
        markPlan = parts
        markBreakdown = breakdown
      }
    }
  }

  const baseFactors = comboFactors(
    stats,
    final,
    defFactor,
    levelFactor,
    combo.category,
    combo.basis,
    multiplier,
    base.weightedFactor,
    breakFactor,
  )
  const fullFactors = comboFactors(
    stats,
    final,
    defFactor,
    levelFactor,
    combo.category,
    combo.basis,
    fullRaw,
    full.weightedFactor,
    breakFactor,
  )

  // Mark-hold conditionals stay in the dedicated condition section; they are
  // not effective buff cards in the skill tooltip.
  const views = buffViews(buffs, combo)
  return {
    id: combo.id,
    name: combo.name,
    category: combo.category,
    multiplier,
    hitCount,
    hitParts,
    fullMultiplier: fullRaw,
    baseDamage: base.total,
    fullDamage: full.total + markDamage,
    markDamage,
    overloadCritFactor,
    overloadCritRate,
    overloadCritMult,
    markCost: combo.markCost || 0,
    markMax: combo.markMax || 0,
    markGain: combo.markGain || 0,
    markGainParts: combo.markGainParts ?? [],
    markPlans,
    markPlan,
    markBreakdown,
    note: visibleComboNote(combo.note || '', grade),
    elements: base.list,
    fullElements: full.list,
    factors: baseFactors,
    fullFactors,
    conditionals: conditionals.map(conditionalLabel),
    gradeBonus,
    gradeBonusFlat,
    gradeBonusFactor,
    gradeBonusLabels: gradeBonuses.map((entry) => entry.label),
    buffs: views,
    breakBurst,
  }
}

/**
 * Allocation-free version of {@link damageOf} used inside the 1.44M-combination loop.
 * Keep the two implementations in sync when the damage formula changes.
 */
export function scoreFast(
  stats: Float64Array,
  character: Character,
  level: number,
  targetLevel = level,
  breakBurst = false,
  grade = 0,
): number {
  const atk = staged(
    stats[IDX['1']],
    stats[IDX['11001']],
    stats[IDX['2001']],
    stats[IDX['1001']],
  )
  const def = staged(
    stats[IDX['3']],
    stats[IDX['11003']],
    stats[IDX['2003']],
    stats[IDX['1003']],
  )
  const hp = staged(
    stats[IDX['5']],
    stats[IDX['11005']],
    stats[IDX['2005']],
    stats[IDX['1005']],
  )
  const overload =
    (stats[IDX['229']] + stats[IDX['2229']]) * (1 + stats[IDX['1229']] / 100) +
    stats[IDX['22291']]
  const critRate = Math.min(1, Math.max(0, stats[IDX['7']] / 100))
  const critDmg = Math.max(1, stats[IDX['8']] / 100)
  const overloadCrit = Math.min(1, Math.max(0, stats[IDX['231']] / 100))
  const damageBonus = stats[IDX['21']] / 100
  const overloadDmg = stats[EXTRA.overloadDmg] / 100
  const vulnerability = stats[EXTRA.vuln] / 100
  const defFactor = defenseFactor(stats, level, targetLevel)
  const levelFactor = levelSuppression(level, targetLevel)

  let sum = 0
  for (const component of character.rotation.components) {
    const isOverload = component.category === '超限'
    const marks = component.overloadMarks ?? 0
    let ratio = isOverload ? 40 * marks : character.rotation.nominal * component.share
    if (ratio <= 0) continue
    const multIndex = MULT_INDEX[component.category]
    if (multIndex !== undefined) ratio *= 1 + stats[multIndex] / 100
    ratio *= gradeMultiplierFactor(character, grade, component.category)

    const basis = component.basis === 'DEF' ? def : component.basis === 'HP' ? hp : atk
    const base = (basis * ratio) / 100

    let elemFactor = 0
    let elemWeight = 0
    for (const [name, share] of component.elements) {
      const id = ELEMENT_IDS[name] ?? '51'
      elemFactor += share * Math.max(0, 1 + stats[IDX[id]] / 100)
      elemWeight += share
    }
    elemFactor = elemWeight > 0 ? elemFactor / elemWeight : 1

    const categoryStat = isOverload ? null : CATEGORY_STAT[component.category]
    const categoryBonus = categoryStat ? stats[IDX[categoryStat]] / 100 : 0
    const generalFactor = Math.max(
      0,
      1 + damageBonus + categoryBonus + (isOverload ? overloadDmg : 0) + vulnerability,
    )
    const strengthFactor = isOverload
      ? Math.max(1, 1 + overload / 100)
      : 1 + overload / 4000
    const crit = isOverload ? overloadCrit : critRate
    const critMult = isOverload ? 2 : critDmg
    sum +=
      base *
      defFactor *
      elemFactor *
      generalFactor *
      strengthFactor *
      (1 + crit * (critMult - 1))
  }
  return sum * levelFactor * (breakBurst ? BREAK_DAMAGE_MULTIPLIER : 1)
}
