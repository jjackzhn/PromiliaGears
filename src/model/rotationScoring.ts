import type {
  Character,
  CharacterCombo,
  Dataset,
  OptimizeRequest,
  Rotation,
  RotationComponent,
} from './types'
import { comboSkillLevel, skillLevelsAtRank } from './loadout'
import {
  rotationActionResources,
  rotationDamageCombos,
  type RotationDamageCombos,
} from './rotationCombat'
import { normalizeRotation } from './rotationTimeline'

const COMPONENT_ORDER = ['普攻', '重击', '星鸣技', '星决技', '星携技', '超限']
const GHOST_COPIES: Record<number, number> = { 3: 4, 4: 1, 5: 1 }

function orderOf(category: string): number {
  const index = COMPONENT_ORDER.indexOf(category)
  return index < 0 ? COMPONENT_ORDER.length : index
}

function roundLevel(level: number): number {
  return Math.max(1, Math.min(100, Math.round(level)))
}

function roundGrade(grade: number): number {
  return Math.max(0, Math.min(6, Math.round(grade)))
}

function normalizeElements(
  elements: [string, number][] | undefined,
  fallback: [string, number][],
): [string, number][] {
  const source = (elements ?? []).filter(([, share]) => share > 0)
  const total = source.reduce((sum, [, share]) => sum + share, 0)
  if (total <= 0) return fallback
  return source.map(([element, share]) => [element, share / total])
}

/** Multiplier of one combo at the current skill level, including grade bonuses. */
function comboMultiplier(
  combo: CharacterCombo,
  skillLevel: number,
  grade: number,
): number {
  const index = Math.max(0, Math.min(combo.multipliers.length - 1, Math.round(skillLevel) - 1))
  const base = combo.multipliers[index] ?? combo.multipliers[combo.multipliers.length - 1] ?? 0
  let additive = 0
  let factor = 1
  for (const entry of combo.gradeBonuses ?? []) {
    if (grade < entry.grade) continue
    if (entry.factorPercent !== undefined) {
      factor *= 1 + entry.factorPercent / 100
    } else {
      additive += entry.multiplierValues?.[index] ?? entry.value
    }
  }
  return (base + additive) * factor
}

function marksMeetCondition(
  marks: Array<{ element: string; before: number }> | undefined,
  elements: readonly string[],
  threshold: number,
): boolean {
  // Multi-element conditionals in the dataset are OR conditions.
  return elements.some((element) =>
    (marks ?? []).some((mark) => mark.element === element && mark.before >= threshold),
  )
}

/** The multiplier bonus contributed by met mark conditions (same fullest branch as fullDamage). */
function conditionalMultiplier(
  combo: CharacterCombo,
  marks: Array<{ element: string; before: number }> | undefined,
  skillLevel: number,
): number {
  const index = Math.max(0, Math.min(combo.multipliers.length - 1, Math.round(skillLevel) - 1))
  let bonus = 0
  for (const conditional of combo.conditionals ?? []) {
    if (conditional.kind !== 'multiplier') continue
    if (!marksMeetCondition(marks, conditional.elements, conditional.marks)) continue
    bonus +=
      conditional.upgradedMultiplierValues?.[index] ??
      conditional.upgradedValue ??
      conditional.multiplierValues?.[index] ??
      conditional.value
  }
  return bonus
}

function comboForAction(
  kind: string,
  stage: number | undefined,
  combos: RotationDamageCombos,
): CharacterCombo | undefined {
  if (kind === 'a') return combos.normal[(stage ?? 1) - 1]
  if (kind === 'z') return combos.heavy[(stage ?? 1) - 1]
  if (kind === 'e') return combos.e
  if (kind === 'r') return combos.r
  if (kind === 'x') return combos.x
  return undefined
}

interface WeightBucket {
  category: string
  basis: 'ATK' | 'DEF' | 'HP'
  weight: number
  elements: Map<string, number>
}

function addWeight(
  buckets: Map<string, WeightBucket>,
  combo: CharacterCombo,
  weight: number,
  fallbackElements: [string, number][],
): void {
  if (weight <= 0) return
  const key = `${combo.category}|${combo.basis}`
  let bucket = buckets.get(key)
  if (!bucket) {
    bucket = {
      category: combo.category,
      basis: combo.basis,
      weight: 0,
      elements: new Map(),
    }
    buckets.set(key, bucket)
  }
  bucket.weight += weight
  for (const [element, share] of normalizeElements(combo.elements, fallbackElements)) {
    bucket.elements.set(element, (bucket.elements.get(element) ?? 0) + share * weight)
  }
}

function buildRotation(
  character: Character,
  request: OptimizeRequest,
  actions: ReturnType<typeof normalizeRotation>['actions'],
  combos: RotationDamageCombos,
  resources: ReturnType<typeof rotationActionResources>,
): Rotation {
  const level = roundLevel(request.level)
  const grade = roundGrade(request.grade)
  const skillLevels = skillLevelsAtRank(character, level, request.rankLimit ?? 12)
  const fallbackElements: [string, number][] =
    character.rotation.components[0]?.elements?.length
      ? character.rotation.components[0].elements
      : [[character.mainElement, 1]]
  const buckets = new Map<string, WeightBucket>()
  let overloadMarks = 0
  const overloadElements = new Map<string, number>()

  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    if (action.charId !== character.id) continue
    const resource = resources[index]
    const combo = comboForAction(action.kind, action.stage, combos)
    if (combo) {
      const skillLevel = comboSkillLevel(skillLevels, combo.category)
      let weight =
        comboMultiplier(combo, skillLevel, grade) +
        conditionalMultiplier(combo, resource?.marks, skillLevel)
      addWeight(buckets, combo, weight, fallbackElements)

      // Yuan's ghost copies sit on normal stages 3/4/5 and consume ember.
      const ghost = action.kind === 'a' && action.stage ? combos.ghost[action.stage - 3] : undefined
      if (ghost && resource && resource.ghostCount > 0) {
        const copies = GHOST_COPIES[action.stage as number] ?? 1
        weight =
          (comboMultiplier(ghost, skillLevel, grade) +
            conditionalMultiplier(ghost, resource.marks, skillLevel)) *
          (resource.ghostCount / copies)
        addWeight(buckets, ghost, weight, fallbackElements)
      }
      if (resource && resource.overloadCount > 0 && resource.overloadElement) {
        overloadMarks += resource.overloadCount
        overloadElements.set(
          resource.overloadElement,
          (overloadElements.get(resource.overloadElement) ?? 0) + resource.overloadCount,
        )
      }
    }
  }

  const ordered = [...buckets.values()].sort(
    (left, right) =>
      orderOf(left.category) - orderOf(right.category) ||
      left.basis.localeCompare(right.basis),
  )
  const regularTotal = ordered.reduce((sum, bucket) => sum + bucket.weight, 0)
  const components: RotationComponent[] = ordered
    .filter((bucket) => bucket.weight > 0)
    .map((bucket) => {
      const elementTotal = [...bucket.elements.values()].reduce((sum, share) => sum + share, 0)
      return {
        category: bucket.category,
        share: regularTotal > 0 ? bucket.weight / regularTotal : 0,
        basis: bucket.basis,
        elements: [...bucket.elements.entries()].map(([element, share]) => [
          element,
          elementTotal > 0 ? share / elementTotal : 0,
        ]),
      }
    })

  if (overloadMarks > 0) {
    const total = [...overloadElements.values()].reduce((sum, count) => sum + count, 0)
    components.push({
      category: '超限',
      share: 0,
      basis: 'ATK',
      elements:
        total > 0
          ? [...overloadElements.entries()].map(([element, count]) => [element, count / total])
          : fallbackElements,
      overloadMarks,
    })
  }

  // Use the loop's actual combined multiplier as the nominal scale, so the
  // damage-composition table shows the loop multiplier total for each source
  // instead of the legacy 3000% community weights.
  return { nominal: regularTotal, components, marks: overloadMarks }
}

/**
 * Derive loop-specific static rotation weights for every member.
 *
 * The returned Character objects replace `rotation` with weights derived from
 * the actual loop multipliers (including per-action grade bonuses and the
 * existing Yuan/Nono/Lulu resource simulation) and clear `combos` so the
 * legacy category-level grade factor is not applied twice. All other fields
 * are preserved. Scoring code uses these clones; skill details keep using the
 * original dataset characters.
 */
export function buildCustomRotationCharacters(
  dataset: Dataset,
  requests: OptimizeRequest[],
  notation: string,
): Character[] {
  const characters = requests.map((request) => {
    const character = dataset.characters.find((entry) => entry.id === request.characterId)
    if (!character) throw new Error(`未知角色：${request.characterId}`)
    return character
  })
  const party = characters.map((character) => character.id)
  const normalized = normalizeRotation(party, notation)
  const combos = characters.map((character) => rotationDamageCombos(character))
  const grades = requests.map((request) => roundGrade(request.grade))
  const resources = rotationActionResources(normalized.actions, characters, grades)
  return characters.map((character, index) => {
    const rotation = buildRotation(
      character,
      requests[index],
      normalized.actions,
      combos[index],
      resources,
    )
    return { ...character, rotation, combos: [] }
  })
}
