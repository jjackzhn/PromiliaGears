import type { Dataset } from './types'

/**
 * Runtime validation for `public/data/dataset.json`.
 *
 * The dataset is the only untrusted input consumed by the solver.  Keep the
 * validator dependency-free and explicit: check required shapes, enums,
 * limits, uniqueness, references and finite numbers, while allowing unknown
 * extra fields for forward compatibility.
 */
export class DatasetValidationError extends Error {
  readonly path: string

  constructor(path: string, message: string) {
    super(`${path}: ${message}`)
    this.name = 'DatasetValidationError'
    this.path = path
  }
}

type Obj = Record<string, unknown>

const ELEMENTS = ['无', '火', '风', '地', '木', '冰', '水', '雷', '光', '暗'] as const
const ELEMENT_SET = new Set<string>(ELEMENTS)
const MARK_ELEMENT_SET = new Set<string>([...ELEMENTS, '上次'])
const EFFECT_KINDS = new Set([
  'stat',
  'mult',
  'allElement',
  'enemyDef',
  'vuln',
  'elementVuln',
  'overloadDmg',
])
const CONDITIONS = new Set(['self', 'break', 'onHit', 'onDodge', 'onHeal', 'utility'])
const BASES = new Set(['ATK', 'DEF', 'HP'])
const SKILL_TYPES = new Set(['active', 'passive'])
const INTERNAL_STATS = ['11001', '11003', '11005', '22291']
const ROOT_LIMITS: Record<'characters' | 'souls' | 'equipment' | 'entryTables' | 'sets', [number, number]> = {
  characters: [1, 200],
  souls: [1, 500],
  equipment: [1, 1000],
  entryTables: [1, 200],
  sets: [1, 200],
}
const MAX_ABS_NUMBER = 1_000_000_000

function fail(path: string, message: string): never {
  throw new DatasetValidationError(path, message)
}

function obj(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, 'expected an object')
  }
  return value as Obj
}

function arr(value: unknown, path: string, min = 0, max = 5000): unknown[] {
  if (!Array.isArray(value)) fail(path, 'expected an array')
  if (value.length < min || value.length > max) {
    fail(path, `array length ${value.length} outside [${min}, ${max}]`)
  }
  return value
}

function str(value: unknown, path: string, min = 0, max = 20000): string {
  if (typeof value !== 'string') fail(path, 'expected a string')
  if (value.length < min || value.length > max) {
    fail(path, `string length ${value.length} outside [${min}, ${max}]`)
  }
  return value
}

function bool(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'expected a boolean')
  return value
}

function num(
  value: unknown,
  path: string,
  min = -MAX_ABS_NUMBER,
  max = MAX_ABS_NUMBER,
  integer = false,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(path, 'expected a finite number')
  }
  if (integer && !Number.isInteger(value)) fail(path, 'expected an integer')
  if (value < min || value > max) fail(path, `number ${value} outside [${min}, ${max}]`)
  return value
}

function attrMap(value: unknown, path: string, allowedStats: Set<string>): void {
  const record = obj(value, path)
  const entries = Object.entries(record)
  if (entries.length > 200) fail(path, 'attribute map has too many entries')
  for (const [key, item] of entries) {
    if (!allowedStats.has(key)) fail(`${path}.${key}`, 'unknown stat id')
    num(item, `${path}.${key}`)
  }
}

function pairElements(value: unknown, path: string, elements: Set<string>, max = 10): void {
  const items = arr(value, path, 1, max)
  for (let index = 0; index < items.length; index += 1) {
    const pair = items[index]
    if (!Array.isArray(pair) || pair.length !== 2) fail(`${path}[${index}]`, 'expected [element, share]')
    if (typeof pair[0] !== 'string' || !elements.has(pair[0])) {
      fail(`${path}[${index}][0]`, 'unknown element')
    }
    num(pair[1], `${path}[${index}][1]`, 0, 1)
  }
}

function validateEffect(value: unknown, path: string, allowedStats: Set<string>): void {
  const effect = obj(value, path)
  if (typeof effect.kind !== 'string' || !EFFECT_KINDS.has(effect.kind)) {
    fail(`${path}.kind`, 'unknown effect kind')
  }
  if (typeof effect.condition !== 'string' || !CONDITIONS.has(effect.condition)) {
    fail(`${path}.condition`, 'unknown condition')
  }
  num(effect.value, `${path}.value`)
  if ('valueByLevel' in effect) {
    arr(effect.valueByLevel, `${path}.valueByLevel`, 12, 12).forEach((value, valueIndex) =>
      num(value, `${path}.valueByLevel[${valueIndex}]`, 0, 1_000_000),
    )
  }
  num(effect.stacks, `${path}.stacks`, 1, 100, true)
  bool(effect.triggered, `${path}.triggered`)
  if (effect.kind === 'stat' && (typeof effect.stat !== 'string' || !allowedStats.has(effect.stat))) {
    fail(`${path}.stat`, 'a valid stat id is required for stat effects')
  }
  if ('stat' in effect && (typeof effect.stat !== 'string' || !allowedStats.has(effect.stat))) {
    fail(`${path}.stat`, 'unknown stat id')
  }
  if (effect.kind === 'mult') str(effect.skill, `${path}.skill`, 1, 64)
  if ('skill' in effect) str(effect.skill, `${path}.skill`, 0, 64)
  if (
    effect.kind === 'elementVuln' &&
    (typeof effect.element !== 'string' || !ELEMENT_SET.has(effect.element))
  ) {
    fail(`${path}.element`, 'valid element required for elementVuln')
  }
  if ('element' in effect && (typeof effect.element !== 'string' || !ELEMENT_SET.has(effect.element))) {
    fail(`${path}.element`, 'unknown element')
  }
  if ('requiredElements' in effect) {
    const required = arr(effect.requiredElements, `${path}.requiredElements`, 0, 10)
    required.forEach((element, index) => {
      if (typeof element !== 'string' || !ELEMENT_SET.has(element)) {
        fail(`${path}.requiredElements[${index}]`, 'unknown element')
      }
    })
  }
  if ('text' in effect) str(effect.text, `${path}.text`)
  if ('source' in effect) str(effect.source, `${path}.source`)
}

function validateEffects(value: unknown, path: string, allowedStats: Set<string>, max = 200): void {
  const items = arr(value, path, 0, max)
  items.forEach((item, index) => validateEffect(item, `${path}[${index}]`, allowedStats))
}

function validateRotation(value: unknown, path: string): void {
  const rotation = obj(value, path)
  num(rotation.nominal, `${path}.nominal`, 0, 100_000)
  num(rotation.marks, `${path}.marks`, 0, 1000, true)
  arr(rotation.components, `${path}.components`, 1, 50).forEach((item, index) => {
    const p = `${path}.components[${index}]`
    const component = obj(item, p)
    str(component.category, `${p}.category`, 1, 64)
    num(component.share, `${p}.share`, 0, 1)
    if (typeof component.basis !== 'string' || !BASES.has(component.basis)) {
      fail(`${p}.basis`, 'unknown basis')
    }
    pairElements(component.elements, `${p}.elements`, ELEMENT_SET)
    if ('overloadMarks' in component) num(component.overloadMarks, `${p}.overloadMarks`, 0, 1000, true)
  })
}

function validateParts(value: unknown, path: string): void {
  arr(value, path, 0, 20).forEach((item, index) => {
    const p = `${path}[${index}]`
    const part = obj(item, p)
    if (typeof part.element !== 'string' || !MARK_ELEMENT_SET.has(part.element)) {
      fail(`${p}.element`, 'unknown mark element')
    }
    num(part.count, `${p}.count`, 0, 100, true)
  })
}

function validateCombo(value: unknown, path: string): void {
  const combo = obj(value, path)
  for (const field of ['id', 'name', 'category'] as const) {
    str(combo[field], `${path}.${field}`, 1, 200)
  }
  if (typeof combo.basis !== 'string' || !BASES.has(combo.basis)) fail(`${path}.basis`, 'unknown basis')
  arr(combo.multipliers, `${path}.multipliers`, 1, 24).forEach((item, index) =>
    num(item, `${path}.multipliers[${index}]`, 0, 1_000_000),
  )
  if ('hitCount' in combo) num(combo.hitCount, `${path}.hitCount`, 0, 1000, true)
  if ('hitParts' in combo) {
    arr(combo.hitParts, `${path}.hitParts`, 1, 100).forEach((item, index) => {
      const p = `${path}.hitParts[${index}]`
      const part = obj(item, p)
      num(part.count, `${p}.count`, 1, 1000, true)
      arr(part.multipliers, `${p}.multipliers`, 12, 12).forEach((value, valueIndex) =>
        num(value, `${p}.multipliers[${valueIndex}]`, 0, 1_000_000),
      )
    })
  }
  pairElements(combo.elements, `${path}.elements`, ELEMENT_SET)
  for (const field of ['markCost', 'markMax', 'markGain'] as const) {
    num(combo[field], `${path}.${field}`, 0, 100, true)
  }
  bool(combo.markDealsDamage, `${path}.markDealsDamage`)
  str(combo.note, `${path}.note`, 0, 2000)
  validateParts(combo.markGainParts, `${path}.markGainParts`)
  arr(combo.markPlans, `${path}.markPlans`, 0, 20).forEach((plan, index) =>
    validateParts(plan, `${path}.markPlans[${index}]`),
  )
  arr(combo.conditionals, `${path}.conditionals`, 0, 20).forEach((item, index) => {
    const p = `${path}.conditionals[${index}]`
    const conditional = obj(item, p)
    num(conditional.marks, `${p}.marks`, 0, 1000, true)
    arr(conditional.elements, `${p}.elements`, 0, 10).forEach((element, eIndex) => {
      if (typeof element !== 'string' || !MARK_ELEMENT_SET.has(element)) {
        fail(`${p}.elements[${eIndex}]`, 'unknown element')
      }
    })
    if (conditional.kind !== 'elementBonus' && conditional.kind !== 'multiplier') {
      fail(`${p}.kind`, 'unknown conditional kind')
    }
    if (
      'element' in conditional &&
      (typeof conditional.element !== 'string' || !ELEMENT_SET.has(conditional.element))
    ) {
      fail(`${p}.element`, 'unknown element')
    }
    num(conditional.value, `${p}.value`)
    if ('multiplierValues' in conditional) {
      arr(conditional.multiplierValues, `${p}.multiplierValues`, 12, 12).forEach(
        (value, valueIndex) => num(value, `${p}.multiplierValues[${valueIndex}]`),
      )
    }
    if ('upgradedValue' in conditional) num(conditional.upgradedValue, `${p}.upgradedValue`)
    if ('upgradedMultiplierValues' in conditional) {
      arr(conditional.upgradedMultiplierValues, `${p}.upgradedMultiplierValues`, 12, 12).forEach(
        (value, valueIndex) =>
          num(value, `${p}.upgradedMultiplierValues[${valueIndex}]`),
      )
    }
    str(conditional.label, `${p}.label`, 0, 300)
  })
  if ('gradeBonuses' in combo) {
    arr(combo.gradeBonuses, `${path}.gradeBonuses`, 0, 20).forEach((item, index) => {
      const p = `${path}.gradeBonuses[${index}]`
      const bonus = obj(item, p)
      num(bonus.grade, `${p}.grade`, 0, 20, true)
      num(bonus.value, `${p}.value`)
      if ('multiplierValues' in bonus) {
        arr(bonus.multiplierValues, `${p}.multiplierValues`, 12, 12).forEach(
          (value, valueIndex) => num(value, `${p}.multiplierValues[${valueIndex}]`),
        )
      }
      if ('factorPercent' in bonus) num(bonus.factorPercent, `${p}.factorPercent`)
      if ('display' in bonus && bonus.display !== 'percent' && bonus.display !== 'flat') {
        fail(`${p}.display`, 'unknown grade bonus display')
      }
      str(bonus.label, `${p}.label`, 0, 300)
    })
  }
}

function validateCharacter(
  value: unknown,
  index: number,
  allowedStats: Set<string>,
  soulIds: Set<string>,
): string {
  const path = `characters[${index}]`
  const character = obj(value, path)
  const id = str(character.id, `${path}.id`, 1, 32)
  for (const field of ['name', 'profession', 'professionId', 'mainElement', 'subtitle'] as const) {
    str(character[field], `${path}.${field}`, 1, 200)
  }
  if (!ELEMENT_SET.has(str(character.mainElement, `${path}.mainElement`))) {
    fail(`${path}.mainElement`, 'unknown element')
  }
  if (
    character.subElement !== null &&
    (typeof character.subElement !== 'string' || !ELEMENT_SET.has(character.subElement))
  ) {
    fail(`${path}.subElement`, 'unknown element')
  }
  num(character.rarity, `${path}.rarity`, 1, 6, true)
  for (const field of ['signatureSoulId', 'fourStarSignatureSoulId'] as const) {
    const reference = character[field]
    if (reference !== undefined && reference !== null) {
      if (typeof reference !== 'string' || !soulIds.has(reference)) {
        fail(`${path}.${field}`, `unknown soul reference ${String(reference)}`)
      }
    }
  }
  arr(character.base, `${path}.base`, 100, 200).forEach((item, baseIndex) =>
    attrMap(item, `${path}.base[${baseIndex}]`, allowedStats),
  )
  arr(character.ranks, `${path}.ranks`, 0, 50).forEach((item, rankIndex) => {
    const p = `${path}.ranks[${rankIndex}]`
    const rank = obj(item, p)
    num(rank.rank, `${p}.rank`, 0, 100, true)
    num(rank.levelLimit, `${p}.levelLimit`, 0, 200, true)
    attrMap(rank.attrs, `${p}.attrs`, allowedStats)
    if (rank.skillLevels !== undefined) {
      const levels = obj(rank.skillLevels, `${p}.skillLevels`)
      for (const kind of ['普攻', '星鸣技', '星决技', '星携技']) {
        num(levels[kind], `${p}.skillLevels.${kind}`, 1, 12, true)
      }
    }
    arr(rank.runes, `${p}.runes`, 0, 50).forEach((runeItem, runeIndex) => {
      const rp = `${p}.runes[${runeIndex}]`
      const rune = obj(runeItem, rp)
      num(rune.slot, `${rp}.slot`, 0, 100, true)
      str(rune.itemId, `${rp}.itemId`, 0, 64)
      str(rune.name, `${rp}.name`, 0, 200)
      attrMap(rune.attrs, `${rp}.attrs`, allowedStats)
    })
  })
  arr(character.grades, `${path}.grades`, 1, 20).forEach((item, gradeIndex) => {
    const p = `${path}.grades[${gradeIndex}]`
    const grade = obj(item, p)
    num(grade.grade, `${p}.grade`, 0, 20, true)
    str(grade.name, `${p}.name`, 0, 200)
    str(grade.desc, `${p}.desc`)
    attrMap(grade.attrs, `${p}.attrs`, allowedStats)
    validateEffects(grade.effects, `${p}.effects`, allowedStats)
  })
  arr(character.skills, `${path}.skills`, 1, 30).forEach((item, skillIndex) => {
    const p = `${path}.skills[${skillIndex}]`
    const skill = obj(item, p)
    str(skill.title, `${p}.title`, 0, 200)
    str(skill.text, `${p}.text`)
    if (typeof skill.type !== 'string' || !SKILL_TYPES.has(skill.type)) fail(`${p}.type`, 'unknown skill type')
    if ('effects' in skill && skill.effects !== undefined) {
      validateEffects(skill.effects, `${p}.effects`, allowedStats)
    }
  })
  arr(character.passives, `${path}.passives`, 0, 30).forEach((item, passiveIndex) => {
    const p = `${path}.passives[${passiveIndex}]`
    const passive = obj(item, p)
    str(passive.title, `${p}.title`, 0, 200)
    str(passive.text, `${p}.text`)
    validateEffects(passive.effects, `${p}.effects`, allowedStats)
  })
  validateRotation(character.rotation, `${path}.rotation`)
  if ('combos' in character) {
    arr(character.combos, `${path}.combos`, 0, 100).forEach((item, comboIndex) =>
      validateCombo(item, `${path}.combos[${comboIndex}]`),
    )
  }
  if ('cooldowns' in character && character.cooldowns !== undefined) {
    const cooldowns = obj(character.cooldowns, `${path}.cooldowns`)
    for (const [key, item] of Object.entries(cooldowns)) {
      num(item, `${path}.cooldowns.${key}`, 0, 1_000_000)
    }
  }
  return id
}

function validateSoul(value: unknown, index: number, allowedStats: Set<string>): string {
  const path = `souls[${index}]`
  const soul = obj(value, path)
  const id = str(soul.id, `${path}.id`, 1, 32)
  for (const field of ['name', 'profession', 'professionId', 'text'] as const) {
    str(soul[field], `${path}.${field}`, 0, 20000)
  }
  num(soul.rarity, `${path}.rarity`, 1, 5, true)
  num(soul.maxLevel, `${path}.maxLevel`, 1, 100, true)
  const attrs = obj(soul.attrs, `${path}.attrs`)
  if (Object.keys(attrs).length > 100) fail(`${path}.attrs`, 'too many soul stat curves')
  for (const [key, curve] of Object.entries(attrs)) {
    if (!allowedStats.has(key)) fail(`${path}.attrs.${key}`, 'unknown stat id')
    arr(curve, `${path}.attrs.${key}`, 1, 200).forEach((item, cIndex) =>
      num(item, `${path}.attrs.${key}[${cIndex}]`),
    )
  }
  arr(soul.ranks, `${path}.ranks`, 0, 50).forEach((item, rankIndex) => {
    const p = `${path}.ranks[${rankIndex}]`
    const rank = obj(item, p)
    num(rank.rank, `${p}.rank`, 0, 100, true)
    num(rank.levelLimit, `${p}.levelLimit`, 0, 200, true)
    attrMap(rank.bonus, `${p}.bonus`, allowedStats)
  })
  arr(soul.grades, `${path}.grades`, 1, 20).forEach((item, gradeIndex) => {
    const p = `${path}.grades[${gradeIndex}]`
    const grade = obj(item, p)
    num(grade.grade, `${p}.grade`, 0, 20, true)
    num(grade.level, `${p}.level`, 0, 200, true)
    str(grade.name, `${p}.name`, 0, 200)
    str(grade.desc, `${p}.desc`)
    attrMap(grade.attrs, `${p}.attrs`, allowedStats)
    validateEffects(grade.effects, `${p}.effects`, allowedStats)
    if ('conditional' in grade) bool(grade.conditional, `${p}.conditional`)
  })
  return id
}

function validateEntryTable(value: unknown, index: number, allowedStats: Set<string>): string {
  const path = `entryTables[${index}]`
  const table = obj(value, path)
  const id = str(table.id, `${path}.id`, 1, 32)
  str(table.name, `${path}.name`, 0, 200)
  const maxLevel = num(table.maxLevel, `${path}.maxLevel`, 1, 100, true)
  bool(table.hasLv10Passive, `${path}.hasLv10Passive`)
  const levels = arr(table.levels, `${path}.levels`, maxLevel, maxLevel)
  levels.forEach((item, levelIndex) => {
    const p = `${path}.levels[${levelIndex}]`
    const level = obj(item, p)
    const levelNumber = num(level.level, `${p}.level`, 1, maxLevel, true)
    if (levelNumber !== levelIndex + 1) fail(`${p}.level`, 'levels must be contiguous starting at 1')
    str(level.name, `${p}.name`, 0, 200)
    str(level.desc, `${p}.desc`)
    attrMap(level.attrs, `${p}.attrs`, allowedStats)
    validateEffects(level.effects, `${p}.effects`, allowedStats)
  })
  return id
}

function validateEquipment(
  value: unknown,
  index: number,
  allowedStats: Set<string>,
  entryTables: Map<string, number>,
  setIds: Set<string>,
): string {
  const path = `equipment[${index}]`
  const equipment = obj(value, path)
  const id = str(equipment.id, `${path}.id`, 1, 32)
  for (const field of ['name', 'slotName', 'desc'] as const) {
    str(equipment[field], `${path}.${field}`, 0, 20000)
  }
  const slot = num(equipment.slot, `${path}.slot`, 1, 5, true)
  if (![1, 2, 3, 4, 5].includes(slot)) fail(`${path}.slot`, 'unknown equipment slot')
  num(equipment.rarity, `${path}.rarity`, 1, 6, true)
  arr(equipment.main, `${path}.main`, 1, 10).forEach((item, mainIndex) => {
    const p = `${path}.main[${mainIndex}]`
    const main = obj(item, p)
    if (typeof main.stat !== 'string' || !allowedStats.has(main.stat)) fail(`${p}.stat`, 'unknown stat id')
    num(main.value, `${p}.value`)
    str(main.name, `${p}.name`, 0, 200)
  })
  arr(equipment.entries, `${path}.entries`, 0, 20).forEach((item, entryIndex) => {
    const p = `${path}.entries[${entryIndex}]`
    const entry = obj(item, p)
    const entryId = str(entry.id, `${p}.id`, 1, 32)
    const maxLevel = entryTables.get(entryId)
    if (maxLevel === undefined) fail(`${p}.id`, `unknown entry table ${entryId}`)
    num(entry.star, `${p}.star`, 0, 6, true)
    const level = num(entry.level, `${p}.level`, 1, 100, true)
    if (level > maxLevel) fail(`${p}.level`, 'entry level exceeds its table')
    str(entry.name, `${p}.name`, 0, 200)
    str(entry.desc, `${p}.desc`)
    attrMap(entry.attrs, `${p}.attrs`, allowedStats)
    validateEffects(entry.effects, `${p}.effects`, allowedStats)
  })
  if (equipment.setId !== null && equipment.setId !== undefined) {
    if (typeof equipment.setId !== 'string' || !setIds.has(equipment.setId)) {
      fail(`${path}.setId`, 'unknown set reference')
    }
  }
  if (
    equipment.setName !== null &&
    equipment.setName !== undefined &&
    typeof equipment.setName !== 'string'
  ) {
    fail(`${path}.setName`, 'expected string or null')
  }
  return id
}

function validateSet(value: unknown, index: number, allowedStats: Set<string>): string {
  const path = `sets[${index}]`
  const set = obj(value, path)
  const id = str(set.id, `${path}.id`, 1, 32)
  str(set.name, `${path}.name`, 0, 200)
  arr(set.effects, `${path}.effects`, 1, 10).forEach((item, effectIndex) => {
    const p = `${path}.effects[${effectIndex}]`
    const effect = obj(item, p)
    num(effect.pieces, `${p}.pieces`, 1, 10, true)
    str(effect.desc, `${p}.desc`)
    validateEffects(effect.effects, `${p}.effects`, allowedStats)
  })
  return id
}

export function validateDataset(value: unknown): Dataset {
  const root = obj(value, '$')
  const meta = obj(root.meta, 'meta')
  str(meta.version, 'meta.version', 1, 64)
  str(meta.source, 'meta.source', 1, 500)
  for (const field of ['schema', 'sourceVersion', 'fetchedAt'] as const) {
    if (meta[field] !== undefined && meta[field] !== null) {
      str(meta[field], `meta.${field}`, 0, 96)
    }
  }
  if (meta.notes !== undefined) {
    arr(meta.notes, 'meta.notes', 0, 100).forEach((note, index) =>
      str(note, `meta.notes[${index}]`, 0, 2000),
    )
  }

  const stats = obj(root.stats, 'stats')
  const statEntries = Object.entries(stats)
  if (statEntries.length < 1 || statEntries.length > 200) {
    fail('stats', 'unexpected stat dictionary size')
  }
  for (const [key, label] of statEntries) {
    if (!/^[0-9]{1,5}$/.test(key)) fail(`stats.${key}`, 'stat id must be 1-5 digits')
    str(label, `stats.${key}`, 1, 64)
  }
  const allowedStats = new Set([...Object.keys(stats), ...INTERNAL_STATS])

  const soulIds = new Set<string>()
  arr(root.souls, 'souls', ...ROOT_LIMITS.souls).forEach((item, index) => {
    const id = validateSoul(item, index, allowedStats)
    if (soulIds.has(id)) fail(`souls[${index}].id`, `duplicate soul id ${id}`)
    soulIds.add(id)
  })

  const entryTables = new Map<string, number>()
  arr(root.entryTables, 'entryTables', ...ROOT_LIMITS.entryTables).forEach((item, index) => {
    const id = validateEntryTable(item, index, allowedStats)
    if (entryTables.has(id)) fail(`entryTables[${index}].id`, `duplicate entry table id ${id}`)
    entryTables.set(id, num(obj(item, `entryTables[${index}]`).maxLevel, 'maxLevel', 1, 100, true))
  })

  const setIds = new Set<string>()
  arr(root.sets, 'sets', ...ROOT_LIMITS.sets).forEach((item, index) => {
    const id = validateSet(item, index, allowedStats)
    if (setIds.has(id)) fail(`sets[${index}].id`, `duplicate set id ${id}`)
    setIds.add(id)
  })

  const equipmentIds = new Set<string>()
  arr(root.equipment, 'equipment', ...ROOT_LIMITS.equipment).forEach((item, index) => {
    const id = validateEquipment(item, index, allowedStats, entryTables, setIds)
    if (equipmentIds.has(id)) fail(`equipment[${index}].id`, `duplicate equipment id ${id}`)
    equipmentIds.add(id)
  })

  const characterIds = new Set<string>()
  arr(root.characters, 'characters', ...ROOT_LIMITS.characters).forEach((item, index) => {
    const id = validateCharacter(item, index, allowedStats, soulIds)
    if (characterIds.has(id)) fail(`characters[${index}].id`, `duplicate character id ${id}`)
    characterIds.add(id)
  })

  return value as Dataset
}
