import type {
  Candidate,
  Character,
  CharacterCombo,
  Dataset,
  Effect,
  SkillLevels,
  TeamSolutionMember,
} from './types'
import { classifyEffectTags } from './buffTags'
import {
  comboSkillLevel,
  characterElements,
  combinedEntryLevels,
  entryLevelStats,
  equipmentMainStats,
  fixedStats,
  skillLevelsAtRank,
  sumEntryStats,
} from './loadout'
import {
  addEffects,
  addOutOfCombatMap,
  ALL_ELEMENT_INDEX,
  BREAK_DAMAGE_MULTIPLIER,
  comboDamage,
  effectStatKey,
  ELEMENT_IDS,
  EXTRA,
  finalStats,
  IDX,
  MULT_INDEX,
  newStats,
  N_TOTAL,
} from './stats'
import { supportOps } from './team'
import {
  computeRotationTimelines,
  ROTATION_BREAK_WINDOW_FRAMES,
  ROTATION_FPS,
  type RotationActionKind,
  type RotationNormalizedAction,
  type RotationTimelineMode,
  type RotationTimedAction,
} from './rotationTimeline'
import {
  ROTATION_ACTUAL_HEAVY_STAGES,
  ROTATION_ACTUAL_NORMAL,
} from './rotationActionData'
import { ROTATION_EXACT_FORM_COMBOS } from './rotationExactFormData'
import { ROTATION_ROSTER_DATA } from './rotationRoster'
import { ROTATION_HIT_FRAMES } from './rotationHitFrames'
import {
  applyRotationMarkRules,
  createRotationMarkState,
  ROTATION_MARK_CAP,
  rotationMarkElements,
  rotationMarkStateSnapshot,
  type RotationMarkOverload,
  type RotationMarkSimulationOptions,
  type RotationMarkTeamState,
} from './rotationMarkRules'

interface RawDelta {
  index: number
  delta: number
}

type TriggerKind =
  | RotationActionKind
  | 'switch'
  | 'emberGain'
  | 'emberSpend'
  | 'overload'
  | 'burning'

interface TriggerSpec {
  kind: TriggerKind
  minStage?: number
  maxStage?: number
  /** Require the accelerated heavy state for a `z` trigger. */
  fastHeavy?: boolean
}

type TimingRule =
  | { type: 'always' }
  | { type: 'breakOnly' }
  | { type: 'triggered'; triggers: TriggerSpec[]; durationFrames: number }

interface DynamicBuff {
  ownerIndex: number
  source: string
  label: string
  deltas: RawDelta[]
  maxStacks: number
  rule: TimingRule
}

interface TriggerEvent {
  frame: number
  slotIndex: number
  kind: TriggerKind
  stage?: number
  fastHeavy?: boolean
  /** Number of stack grants represented by this event (e.g. embers spent). */
  weight?: number
}

export interface RotationMarkHeld {
  element: string
  before: number
  after: number
  delta: number
  /** Marks discarded by the five-mark per-element cap on this action. */
  overflow?: number
}

export interface RotationActionResources {
  marks: RotationMarkHeld[]
  emberBefore: number
  emberAfter: number
  emberSpent: number
  emberGained: number
  ghostCount: number
  overloadCount: number
  overloadElement?: string
  /**
   * Per-element overload resolution for this action.  `count` is the number of
   * 40%-ATK overload instances (its sum is `overloadCount`); `marks` is the
   * number of marks actually consumed.  A "spend all of one element for one
   * overload" rule therefore has `count: 1, marks: 2`.
   */
  overloads: RotationMarkOverload[]
  /**
   * Snapshot of tracked class states after this action.  Timers store remaining
   * game frames (`-1` means permanent); gauges/counters store raw values.
   */
  states?: Record<string, number>
}

export interface RotationDamageSegment {
  /** 1-based damage-segment number in the action's hit order. */
  index: number
  /** Absolute wall frame of this damage segment. */
  frame: number
  /** Per-segment multiplier at the selected skill level. */
  multiplier: number
  /** Whether this segment's frame lies inside a `^` break window. */
  covered: boolean
}

export interface RotationDamageAction extends RotationTimedAction, RotationActionResources {
  /** Base combo damage under the actual action-sequence buff state. */
  damage: number
  /** 0..1 share of this action's damage window inside the break window. */
  breakCoverage: number
  /** Ghost-hand contribution already included in `damage` (break multiplier applied). */
  ghostDamage: number
  /** Mark-spend overload contribution already included in `damage` (break multiplier applied). */
  overloadDamage: number
  /** Triggered state damage (101003 / 101014 / 108003 / 107001 / 199008) included in `damage`. */
  stateDamage: number
  /** 趁胜追击 stacks carried into this action (0..6, shared by the input party). */
  pursuitStacks: number
  /** 趁胜追击 stacks added by marks consumed during this action (after this action's damage). */
  pursuitGained: number
  /** Extra non-overload damage from 趁胜追击 during the break window, included in `damage`. */
  pursuitBonus: number
  /** Per-hit damage segments used for frame-accurate break coverage. */
  damageSegments: RotationDamageSegment[]
}

export interface RotationDamageModeResult {
  mode: RotationTimelineMode
  actions: RotationDamageAction[]
  totalFrames: number
  totalSeconds: number
  timeStopWindows: Array<{ startFrame: number; endFrame: number }>
  gameTimeAt: number[]
  gameFrames: number
  gameSeconds: number
  pausedFrames: number
  totalDamage: number
  breakStarts: number[]
  breakWindows: Array<{ startFrame: number; endFrame: number }>
}

export interface RotationCombatResult {
  normalized: string
  notes: string[]
  breaks: number[]
  modes: Record<RotationTimelineMode, RotationDamageModeResult>
}

const STAGE_NUMBER: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
}

const ANY_DAMAGE_TRIGGERS: TriggerSpec[] = [
  { kind: 'a' },
  { kind: 'z' },
  { kind: 'e' },
  { kind: 'r' },
  { kind: 'x' },
]

function normalizeTriggers(specs: TriggerSpec[]): TriggerSpec[] {
  const seen = new Set<string>()
  const out: TriggerSpec[] = []
  for (const spec of specs) {
    const key = `${spec.kind}:${spec.minStage ?? ''}:${spec.maxStage ?? ''}:${spec.fastHeavy ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(spec)
  }
  return out
}

function parseStage(text: string, pattern: RegExp): number | undefined {
  const matched = pattern.exec(text)
  if (!matched) return undefined
  const value = STAGE_NUMBER[matched[1]]
  return value
}

/**
 * A deliberately conservative trigger parser for the three rotation
 * characters and their usual equipment/soul/set pools.  It only needs to map
 * "which action can trigger this timed buff" and "how long it lasts"; it is
 * not a full game-script interpreter.
 */
function inferTriggers(text: string, owner: Character): TriggerSpec[] {
  void owner
  if (!text) return []
  const body = text.replace(/星鸣技冷却时间减少\d+秒/g, '')
  const triggers: TriggerSpec[] = []
  const add = (kind: TriggerSpec['kind'], minStage?: number, maxStage?: number) => {
    if (minStage === undefined && maxStage === undefined) {
      triggers.push({ kind })
    } else {
      triggers.push({
        kind,
        minStage: minStage ?? 1,
        maxStage: maxStage ?? 99,
      })
    }
  }

  const heavyStage = parseStage(body, /重击(?:第)?([一二三四五])段/)
  const normalStage = parseStage(body, /普攻(?:第)?([一二三四五])段/)
  if (body.includes('重击')) add('z', heavyStage, heavyStage)
  if (body.includes('普攻')) add('a', normalStage, normalStage)
  if (body.includes('星鸣技')) add('e')
  if (body.includes('星决技')) add('r')
  if (body.includes('星携技')) add('x')
  if (body.includes('离场')) add('x')
  if (body.includes('闪避')) add('s')
  if (/入场|登场|切入/.test(body)) add('switch')
  if (body.includes('治疗')) add('x')

  // Status names that are not literal skill names.
  if (body.includes('业火')) {
    if (/消耗[^。；，]*业火/.test(body)) add('emberSpend')
    if (/获得[^。；，]*业火/.test(body)) add('emberGain')
  }
  if (body.includes('智慧之灵')) add('e')
  if (body.includes('勇气之灵')) add('r')
  if (body.includes('活力之灵')) add('x')
  if (body.includes('超限伤害')) {
    add('overload')
  }
  if (triggers.length === 0 && /暴击|造成[^。；]*伤害|命中|攻击/.test(body)) {
    triggers.push(...ANY_DAMAGE_TRIGGERS)
  }
  return normalizeTriggers(triggers)
}

function durationFramesOf(text: string): number {
  const matched = text.match(/持续(\d+(?:\.\d+)?)秒/)
  if (matched) return Math.max(1, Math.round(Number(matched[1]) * ROTATION_FPS))
  return Number.POSITIVE_INFINITY
}

function effectDeltas(effect: Effect): RawDelta[] {
  const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
  const value = effect.value * stacks
  if (!Number.isFinite(value) || value === 0) return []
  switch (effect.kind) {
    case 'stat': {
      const stat = effectStatKey(effect)
      const index = stat ? IDX[stat] : undefined
      return index === undefined ? [] : [{ index, delta: value }]
    }
    case 'allElement': {
      const deltas: RawDelta[] = []
      for (let id = 51; id <= 60; id += 1) deltas.push({ index: IDX[String(id)], delta: value })
      deltas.push({ index: ALL_ELEMENT_INDEX, delta: value })
      return deltas
    }
    case 'overloadDmg':
      return [{ index: EXTRA.overloadDmg, delta: value }]
    case 'enemyDef':
      return [{ index: EXTRA.enemyDef, delta: value }]
    case 'vuln':
      return [{ index: EXTRA.vuln, delta: value }]
    case 'elementVuln': {
      const id = effect.element ? ELEMENT_IDS[effect.element] : undefined
      return id ? [{ index: IDX[id], delta: value }] : []
    }
    case 'mult': {
      const index = effect.skill ? MULT_INDEX[effect.skill] : undefined
      return index === undefined ? [] : [{ index, delta: value }]
    }
    default:
      return []
  }
}

function addVector(target: Float64Array, source: Float64Array): void {
  for (let i = 0; i < N_TOTAL; i += 1) target[i] += source[i]
}

function addDeltas(target: Float64Array, deltas: RawDelta[], fraction = 1): void {
  if (fraction === 0) return
  for (const delta of deltas) target[delta.index] += delta.delta * fraction
}

function subtractDeltas(target: Float64Array, deltas: RawDelta[]): void {
  for (const delta of deltas) target[delta.index] -= delta.delta
}

function soulFor(dataset: Dataset, candidate: Candidate) {
  if (!candidate.soulId) return null
  return dataset.souls.find((entry) => entry.id === candidate.soulId) ?? null
}

function soulGradeFor(
  soul: NonNullable<ReturnType<typeof soulFor>>,
  candidate: Candidate,
) {
  const fallback = soul.rarity >= 5 ? 0 : 4
  const wanted = Math.max(0, Math.min(4, Math.round(candidate.soulStar ?? fallback)))
  return soul.grades.find((entry) => entry.grade === wanted) ?? null
}

function skillLevelsFor(character: Character, member: TeamSolutionMember): SkillLevels {
  return (
    member.candidate.skillLevels ??
    skillLevelsAtRank(character, member.request.level, member.request.rankLimit ?? 12)
  )
}

function buildFullSelfRaw(
  dataset: Dataset,
  character: Character,
  member: TeamSolutionMember,
): Float64Array {
  const { candidate, request } = member
  const soul = soulFor(dataset, candidate)
  const level = Math.max(1, Math.min(100, Math.round(request.level)))
  const grade = Math.max(0, Math.min(6, Math.round(request.grade)))
  const raw = fixedStats(
    character,
    soul,
    grade,
    level,
    'max',
    candidate.soulStar ?? request.soulStar,
    request.rankLimit ?? 12,
    false,
    undefined,
  )
  const allowed = characterElements(character)

  for (const { item } of candidate.items) {
    addVector(raw, equipmentMainStats(item))
  }

  const levels = combinedEntryLevels(
    dataset,
    candidate.items.map(({ item }) => item),
  ).levels
  const entryStats = entryLevelStats(dataset, 'max', character, false, undefined)
  addVector(raw, sumEntryStats(entryStats, levels))

  const staticOutPct = new Set(['1001', '1003', '1005'])
  const setRaw = newStats()
  for (const bonus of candidate.setBonuses) {
    const set = dataset.sets.find((entry) => entry.id === bonus.setId)
    if (!set) continue
    for (const bundle of set.effects) {
      if (bundle.pieces > bonus.pieces) continue
      for (const effect of bundle.effects) {
        if (
          effect.kind === 'stat' &&
          effect.stat &&
          staticOutPct.has(effect.stat) &&
          effect.condition === 'self' &&
          !effect.triggered
        ) {
          const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
          addOutOfCombatMap(setRaw, { [effect.stat]: effect.value * stacks })
        } else {
          addEffects(setRaw, [effect], 'max', allowed, false)
        }
      }
    }
  }
  addVector(raw, setRaw)
  return raw
}

/**
 * All self/character-source Effect objects that contribute to the full raw
 * vector.  This mirrors the traversal in characterStats/soulStats/optimize.
 */
function gatherSelfEffects(
  dataset: Dataset,
  character: Character,
  member: TeamSolutionMember,
): Effect[] {
  const { candidate, request } = member
  const effects: Effect[] = []
  const grade = Math.max(0, Math.min(6, Math.round(request.grade)))
  const skillLevels = skillLevelsFor(character, member)

  for (const gradeEntry of character.grades) {
    if (gradeEntry.grade > grade) break
    effects.push(...gradeEntry.effects)
  }
  for (const passive of character.passives) effects.push(...passive.effects)
  for (let index = 0; index < character.skills.length; index += 1) {
    const skill = character.skills[index]
    if (skill.type !== 'active') continue
    const activeEffects = skill.effects ?? []
    if (activeEffects.length === 0) continue
    // Match skillEffectsAtLevel: the raw data is per-skill-level; the
    // existing helper computes the level-specific value.
    for (const effect of skillEffectsAtLevelFor(skill, index, skillLevels)) {
      effects.push(effect)
    }
  }
  const soul = soulFor(dataset, candidate)
  if (soul) {
    const soulGrade = soulGradeFor(soul, candidate)
    if (soulGrade) effects.push(...soulGrade.effects)
  }
  for (const entry of candidate.entries) {
    const table = dataset.entryTables.find((item) => item.id === entry.id)
    const levelEntry = table?.levels[entry.level - 1]
    if (levelEntry) effects.push(...levelEntry.effects)
  }
  const staticOutPct = new Set(['1001', '1003', '1005'])
  for (const bonus of candidate.setBonuses) {
    const set = dataset.sets.find((item) => item.id === bonus.setId)
    if (!set) continue
    for (const bundle of set.effects) {
      if (bundle.pieces > bonus.pieces) continue
      for (const effect of bundle.effects) {
        if (
          effect.kind === 'stat' &&
          effect.stat &&
          staticOutPct.has(effect.stat) &&
          effect.condition === 'self' &&
          !effect.triggered
        ) {
          continue
        }
        effects.push(effect)
      }
    }
  }
  return effects
}

// Kept separate so the import surface stays obvious and the helper has the
// same per-level semantics as loadout.skillEffectsAtLevel.
import { skillEffectsAtLevel as skillEffectsAtLevelFor } from './loadout'

function effectIsIncluded(effect: Effect, allowed: Set<string>): boolean {
  if (effect.condition !== 'self' && effect.condition !== 'break') return false
  if (effect.requiredElements?.length) {
    if (!effect.requiredElements.some((element) => allowed.has(element))) return false
  }
  const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
  return Number.isFinite(effect.value * stacks) && effect.value * stacks !== 0
}

function isAlwaysOnlyEffect(effect: Effect, character: Character): boolean {
  const tags = classifyEffectTags(effect, character)
  return tags.length > 0 && tags.every((tag) => tag.kind === 'always')
}

interface ParsedEffectKey {
  text: string
  stacks: number
}

function parseEffectKey(key: string | undefined): ParsedEffectKey | null {
  if (!key) return null
  const parts = key.split('|')
  if (parts.length < 8) return null
  const stacks = Number(parts[6])
  return { text: parts.slice(7).join('|'), stacks: Number.isFinite(stacks) && stacks > 0 ? stacks : 1 }
}

function profileBuffRule(
  owner: Character,
  index: number,
  source: string,
  delta: number,
): { rules: Array<{ delta: number; rule: TimingRule }> } | null {
  if (owner.id !== '108002') return null
  const triggered = (triggers: TriggerSpec[], seconds: number, value = delta) => ({
    delta: value,
    rule: {
      type: 'triggered' as const,
      triggers: normalizeTriggers(triggers),
      durationFrames: Math.max(1, Math.round(seconds * ROTATION_FPS)),
    },
  })

  if (index === IDX['7'] && source.includes('智慧之灵 + 星决·万灵的誓约')) {
    // The aggregate op is 10% + HP-scaled up to 10% (智慧之灵, e) plus
    // 20% from 星决·万灵的誓约 (r).  Split it so the two sources keep their
    // own trigger windows instead of assuming both are always up.
    const base = Math.max(0, delta - 20)
    const rules: Array<{ delta: number; rule: TimingRule }> = []
    if (base > 0) rules.push(triggered([{ kind: 'e' }], 24, base))
    rules.push(triggered([{ kind: 'r' }], 24, 20))
    return { rules }
  }
  if (index === IDX['8'] && source.includes('萨满的祈愿')) {
    return { rules: [triggered([{ kind: 'x' }], 24)] }
  }
  if (index === IDX['8'] && source.includes('祖灵啊，请回应我')) {
    return { rules: [triggered([{ kind: 'e' }], 24)] }
  }
  if (index === EXTRA.enemyDef && source.includes('直到一切安宁')) {
    return { rules: [triggered([{ kind: 'r' }], 6)] }
  }
  if (index === EXTRA.enemyDef && source.includes('流水之灵')) {
    // 流水之灵 comes from accelerated z2 / accelerated z3 and
    // non-accelerated z3, never from a non-accelerated z2.
    return {
      rules: [
        triggered([{ kind: 'z', minStage: 3, maxStage: 99 }], 24),
        triggered([{ kind: 'z', minStage: 2, maxStage: 2, fastHeavy: true }], 24),
      ],
    }
  }
  return null
}

interface CombatContext {
  members: TeamSolutionMember[]
  characters: Character[]
  skillLevels: SkillLevels[]
  allowed: Set<string>[]
  baseRaw: Float64Array[]
  buffsByTarget: DynamicBuff[][]
  breakBuffsByTarget: DynamicBuff[][]
  staticTeamDeltasByTarget: RawDelta[][]
}

function buildContext(
  dataset: Dataset,
  members: TeamSolutionMember[],
): CombatContext {
  const characters = members.map(
    (member) => dataset.characters.find((entry) => entry.id === member.characterId) as Character,
  )
  const allowed = characters.map((character) => characterElements(character))
  const skillLevels = characters.map((character, index) =>
    skillLevelsFor(character, members[index]),
  )

  const fullSelfRaw = members.map((member, index) =>
    buildFullSelfRaw(dataset, characters[index], member),
  )
  const baseRaw = fullSelfRaw.map((raw) => Float64Array.from(raw))
  const buffsByTarget: DynamicBuff[][] = members.map(() => [])
  const breakBuffsByTarget: DynamicBuff[][] = members.map(() => [])
  const staticTeamDeltasByTarget: RawDelta[][] = members.map(() => [])

  for (let index = 0; index < members.length; index += 1) {
    const character = characters[index]
    const effects = gatherSelfEffects(dataset, character, members[index])
    for (let effectIndex = 0; effectIndex < effects.length; effectIndex += 1) {
      const effect = effects[effectIndex]
      if (!effectIsIncluded(effect, allowed[index])) continue
      const deltas = effectDeltas(effect)
      if (deltas.length === 0) continue
      const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
      if (effect.condition === 'break') {
        breakBuffsByTarget[index].push({
          ownerIndex: index,
          source: 'self',
          label: effect.kind,
          deltas,
          maxStacks: 1,
          rule: { type: 'breakOnly' },
        })
        continue
      }
      if (!effect.triggered) continue
      if (isAlwaysOnlyEffect(effect, character)) continue
      const text = effect.text ?? ''
      const triggers = inferTriggers(text, character)
      const rule: TimingRule = {
        type: 'triggered',
        triggers: triggers.length ? triggers : ANY_DAMAGE_TRIGGERS,
        durationFrames: durationFramesOf(text),
      }
      // Treat it as dynamic: remove the full-stack contribution from base
      // and re-add the actual active part per action below.
      subtractDeltas(baseRaw[index], deltas)
      buffsByTarget[index].push({
        ownerIndex: index,
        source: 'self',
        label: effect.kind,
        deltas,
        maxStacks: stacks,
        rule,
      })
    }
  }

  // Team-level ops (hand-written support profiles, skill/soul/set team
  // effects).  supportOps returns all ops; unlike the normal solver we do not
  // apply the "计入条件buff" policy here, because the rotation computes the
  // actual uptime from the action sequence.
  const rawOpsByMember = members.map((member, index) => {
    const character = characters[index]
    const candidate = member.candidate
    const ops = supportOps(dataset, character, finalStats(fullSelfRaw[index]), {
      grade: member.request.grade,
      soulId: candidate.soulId ?? member.request.soulId,
      soulStar: candidate.soulStar ?? member.request.soulStar,
      sets: candidate.equippedSets,
      skillLevels: candidate.skillLevels,
    })
    // 寒悠悠's 灼灼 and 星决·沐星雨 are dynamic overload-strength buffs, not
    // permanent stat sticks.  The static profile keeps them for the normal
    // optimizer (max stacks at full uptime); the rotation replay below adds
    // them with their real trigger windows instead.
    if (character.id === '101003') {
      return ops.filter(
        (op) =>
          op.index !== IDX['1229'] ||
          (!(op.source ?? '').includes('灼灼') &&
            !(op.source ?? '').includes('沐星雨')),
      )
    }
    return ops
  })
  // One copy of a named 4pc set per party, same as the normal team model.
  const seenSetIds = new Set<string>()
  for (let owner = 0; owner < rawOpsByMember.length; owner += 1) {
    rawOpsByMember[owner] = rawOpsByMember[owner].filter((op) => {
      if (!op.setId) return true
      if (seenSetIds.has(op.setId)) return false
      seenSetIds.add(op.setId)
      return true
    })
  }

  const isSupport = (character: Character) =>
    character.profession === '增幅' || character.profession === '赋予'
  const mainFrom = characters.findIndex((character) => !isSupport(character))
  const mainIndex = mainFrom < 0 ? 0 : mainFrom

  for (let target = 0; target < members.length; target += 1) {
    for (let owner = 0; owner < members.length; owner += 1) {
      const ownerCharacter = characters[owner]
      for (const op of rawOpsByMember[owner]) {
        if (owner === target && op.selfApplied) continue
        if (owner !== target && op.selfOnly) continue
        if (op.mainOnly && target !== mainIndex) continue
        const delta = op.requiresBreak ? (op.fullDelta ?? op.delta) : op.delta
        if (!Number.isFinite(delta) || delta === 0) continue
        const deltas: RawDelta[] = [{ index: op.index, delta }]
        const label = op.label ?? ''
        const source = op.source ?? ''
        if (op.requiresBreak) {
          breakBuffsByTarget[target].push({
            ownerIndex: owner,
            source,
            label,
            deltas,
            maxStacks: 1,
            rule: { type: 'breakOnly' },
          })
          continue
        }
        const tags = op.tags ?? []
        if (tags.length > 0 && tags.every((tag) => tag.kind === 'always')) {
          staticTeamDeltasByTarget[target].push(...deltas)
          continue
        }

        if (op.conditionalKey?.startsWith('profile:')) {
          const split = profileBuffRule(ownerCharacter, op.index, source, delta)
          if (split) {
            for (const entry of split.rules) {
              buffsByTarget[target].push({
                ownerIndex: owner,
                source,
                label,
                deltas: [{ index: op.index, delta: entry.delta }],
                maxStacks: 1,
                rule: entry.rule,
              })
            }
            continue
          }
        }

        const parsed = parseEffectKey(op.conditionalKey)
        const text = parsed?.text ?? ''
        const triggers = inferTriggers(text, ownerCharacter)
        buffsByTarget[target].push({
          ownerIndex: owner,
          source,
          label,
          deltas,
          maxStacks: parsed?.stacks ?? 1,
          rule: {
            type: 'triggered',
            triggers: triggers.length ? triggers : ANY_DAMAGE_TRIGGERS,
            durationFrames: durationFramesOf(text),
          },
        })
      }
    }
  }

  const hanyouyouIndex = characters.findIndex((character) => character.id === '101003')
  if (hanyouyouIndex >= 0) {
    for (let target = 0; target < members.length; target += 1) {
      buffsByTarget[target].push(
        {
          ownerIndex: hanyouyouIndex,
          source: '寒悠悠·灼灼（回放）',
          label: '灼灼',
          deltas: [{ index: IDX['1229'], delta: 8 }],
          maxStacks: 2,
          rule: {
            type: 'triggered',
            triggers: [{ kind: 'burning' }],
            durationFrames: 24 * ROTATION_FPS,
          },
        },
        {
          ownerIndex: hanyouyouIndex,
          source: '寒悠悠·星决·沐星雨（回放）',
          label: '星决·沐星雨',
          deltas: [{ index: IDX['1229'], delta: 24 }],
          maxStacks: 1,
          rule: {
            type: 'triggered',
            triggers: [{ kind: 'r' }],
            durationFrames: 15 * ROTATION_FPS,
          },
        },
      )
    }
  }

  return {
    members,
    characters,
    skillLevels,
    allowed,
    baseRaw,
    buffsByTarget,
    breakBuffsByTarget,
    staticTeamDeltasByTarget,
  }
}

function triggerMatches(spec: TriggerSpec, event: TriggerEvent): boolean {
  if (spec.kind !== event.kind) return false
  if (spec.kind === 'a' || spec.kind === 'z') {
    const stage = event.stage ?? 1
    if (spec.minStage !== undefined && stage < spec.minStage) return false
    if (spec.maxStage !== undefined && stage > spec.maxStage) return false
  }
  if (spec.kind === 'z' && spec.fastHeavy !== undefined) {
    return Boolean(event.fastHeavy) === spec.fastHeavy
  }
  return true
}

function overlapFrames(
  windows: Array<{ startFrame: number; endFrame: number }>,
  start: number,
  endExclusive: number,
): number {
  let total = 0
  for (const window of windows) {
    const a = Math.max(start, window.startFrame)
    const b = Math.min(endExclusive, window.endFrame)
    if (b > a) total += b - a
  }
  return total
}

function buffCoverage(
  buff: DynamicBuff,
  action: RotationTimedAction,
  eventsByOwner: TriggerEvent[][],
  breakWindows: Array<{ startFrame: number; endFrame: number }>,
  gameTimeAt: number[],
): number {
  const start = action.startFrame
  // `ready` can be earlier than the raw animation frame count.  Clamp the
  // action's damage/coverage window to its effective end so a fallback hit
  // frame or a zero-duration off-field exit x cannot bleed into later actions.
  const endExclusive = Math.min(action.lastHitFrame + 1, action.endFrame)
  const n = endExclusive - start
  if (n <= 0) return 0
  if (buff.rule.type === 'always') return 1
  if (buff.rule.type === 'breakOnly') {
    // The last hit of a fallback action is its end frame, which is also the
    // start of the next action.  Treat the action interval as half-open so a
    // break window starting there never credits the previous action by 1 frame.
    const breakEnd = endExclusive
    const breakSpan = breakEnd - start
    if (breakSpan <= 0) return 0
    return Math.min(
      1,
      Math.max(0, overlapFrames(breakWindows, start, breakEnd) / breakSpan),
    )
  }
  const rule = buff.rule
  const triggerEvents = eventsByOwner[buff.ownerIndex].filter((event) =>
    rule.triggers.some((spec) => triggerMatches(spec, event)),
  )
  if (triggerEvents.length === 0) return 0

  const duration = rule.durationFrames
  const gameFrame = (frame: number) =>
    gameTimeAt[Math.min(Math.max(frame, 0), gameTimeAt.length - 1)]
  if (buff.maxStacks > 1) {
    let sum = 0
    for (let frame = start; frame < endExclusive; frame += 1) {
      let stacks = 0
      const now = gameFrame(frame)
      for (const event of triggerEvents) {
        if (event.frame <= frame && now < gameFrame(event.frame) + duration) {
          stacks += event.weight ?? 1
        }
      }
      sum += Math.min(buff.maxStacks, stacks)
    }
    return sum / (n * buff.maxStacks)
  }
  let activeFrames = 0
  for (let frame = start; frame < endExclusive; frame += 1) {
    const now = gameFrame(frame)
    if (
      triggerEvents.some(
        (event) => event.frame <= frame && now < gameFrame(event.frame) + duration,
      )
    ) {
      activeFrames += 1
    }
  }
  return activeFrames / n
}

const MARK_ELEMENTS: Record<string, string[]> = {
  '104001': ['暗'],
  '199003': ['地'],
  '108002': ['水', '冰'],
}

function allMarkElements(characterId: string): string[] {
  return [
    ...new Set([
      ...(MARK_ELEMENTS[characterId] ?? []),
      ...rotationMarkElements(characterId),
    ]),
  ]
}

const MAX_HEAVY_STAGE: Record<string, number> = {
  '104001': 2,
  '199003': 3,
  '108002': 3,
}

const GHOST_COPIES: Record<number, number> = {
  3: 4,
  4: 1,
  5: 1,
}

const EMBER_MAX = 6

/** 趁胜追击: one shared enemy debuff, capped at 6 stacks. */
export const PURSUIT_STACK_CAP = 6
/** Each 趁胜追击 stack raises non-overload damage during break by 10%. */
export const PURSUIT_DAMAGE_PER_STACK = 0.1

type RotationResourceTimedLikeAction = RotationNormalizedAction &
  Partial<Pick<RotationTimedAction, 'startFrame' | 'endFrame' | 'lastHitFrame'>>

/**
 * Game-frame timestamp of each action's final hit.  Timed actions use their
 * real layout; normalized actions (custom-rotation scoring) replay the full
 * timeline: cumulative `ready` starts plus the recorded time-stop windows.
 */
function rotationResourceActionTimes(actions: RotationNormalizedAction[]): number[] {
  const timed = actions as RotationResourceTimedLikeAction[]
  const hasTimedStarts =
    timed.length > 0 && timed.every((action) => typeof action.startFrame === 'number')
  const starts: number[] = []
  let cursor = 0
  for (const action of timed) {
    const start =
      hasTimedStarts && typeof action.startFrame === 'number' ? action.startFrame : cursor
    starts.push(start)
    cursor = start + action.ready
  }
  const rawStops: Array<{ start: number; end: number }> = []
  timed.forEach((action, index) => {
    const start = starts[index]
    for (const stop of action.timeStops ?? []) {
      // Same clipping rule as layoutMode: stops cannot outlive the action.
      const from = Math.max(start, start + stop.start)
      const to = Math.min(start + action.ready, start + stop.start + stop.frames)
      if (to > from) rawStops.push({ start: from, end: to })
    }
  })
  rawStops.sort((left, right) => left.start - right.start || left.end - right.end)
  const stops: Array<{ start: number; end: number }> = []
  for (const stop of rawStops) {
    const previous = stops[stops.length - 1]
    if (previous && stop.start <= previous.end) {
      previous.end = Math.max(previous.end, stop.end)
    } else {
      stops.push({ ...stop })
    }
  }
  const pausedBefore = (frame: number): number => {
    let paused = 0
    for (const stop of stops) {
      if (stop.start >= frame) break
      paused += Math.min(frame, stop.end) - stop.start
    }
    return paused
  }
  return timed.map((action, index) => {
    const hit =
      hasTimedStarts && typeof action.lastHitFrame === 'number'
        ? action.lastHitFrame
        : starts[index] + action.lastHit
    return hit - pausedBefore(hit)
  })
}

function simulateResourcesWithGrades(
  actions: RotationNormalizedAction[],
  characters: Character[],
  grades: number[],
  options: RotationMarkSimulationOptions = {},
): RotationActionResources[] {
  const states = characters.map((character) => {
    const state = { ...createRotationMarkState(), ember: 0 }
    for (const element of allMarkElements(character.id)) state.marks[element] = 0
    return state
  })
  // Marks gained by any member of the 1-3 member input party are owned by the
  // whole party.  `sharedMarks: false` remains available for isolated probes.
  if (options.sharedMarks !== false) {
    const shared: Record<string, number> = {}
    for (const state of states) {
      for (const element of Object.keys(state.marks)) shared[element] = shared[element] ?? 0
    }
    for (const state of states) state.marks = shared
  }
  const team: RotationMarkTeamState = {}
  const times = rotationResourceActionTimes(actions)
  const combosBySlot = new Map<number, RotationDamageCombos>()
  const hitCountFor = (action: RotationNormalizedAction): number => {
    let combos = combosBySlot.get(action.slotIndex)
    if (!combos) {
      combos = prepareDamageCombos(characters[action.slotIndex])
      combosBySlot.set(action.slotIndex, combos)
    }
    const combo = comboForAction(action as RotationTimedAction, combos)
    return combo && combo.hitCount && combo.hitCount > 0 ? combo.hitCount : 1
  }
  return actions.map((action, actionIndex) => {
    const character = characters[action.slotIndex]
    const state = states[action.slotIndex]
    const grade = Math.max(
      0,
      Math.min(6, Math.round(grades[action.slotIndex] ?? 0)),
    )
    const before = { ...state.marks }
    const emberBefore = state.ember
    let emberSpent = 0
    let emberGained = 0
    let ghostCount = 0
    const markOverflow: Record<string, number> = {}
    const overloads = new Map<string, RotationMarkOverload>()
    const addOverload = (element: string, count: number, marksSpent = count) => {
      if (!(count > 0)) return
      const existing = overloads.get(element)
      if (existing) {
        existing.count += count
        existing.marks += marksSpent
      } else {
        overloads.set(element, { element, count, marks: marksSpent })
      }
    }
    const held = (element: string) => state.marks[element] ?? 0
    const gainEmber = (amount: number) => {
      const next = Math.min(EMBER_MAX, state.ember + amount)
      emberGained += next - state.ember
      state.ember = next
    }
    const spendEmber = (amount: number) => {
      const spent = Math.min(state.ember, amount)
      state.ember -= spent
      emberSpent += spent
      return spent
    }
    const gainMark = (element: string, amount: number) => {
      if (!(amount > 0)) return
      const current = state.marks[element] ?? 0
      const added = Math.min(amount, Math.max(0, ROTATION_MARK_CAP - current))
      const overflow = amount - added
      state.marks[element] = current + added
      if (overflow > 0) markOverflow[element] = (markOverflow[element] ?? 0) + overflow
      team.lastMarkElement = element
    }
    if (character.id === '104001') {
      if (action.kind === 'a' && action.stage === 3) {
        ghostCount = spendEmber(4)
      } else if (
        action.kind === 'a' &&
        (action.stage === 4 || action.stage === 5)
      ) {
        ghostCount = spendEmber(1)
      }
      if (
        action.kind === 'a' &&
        action.stage === 5 &&
        ghostCount > 0 &&
        grade >= 2
      ) {
        gainEmber(2)
      } else if (action.kind === 'e') {
        gainEmber(3)
        gainMark('暗', 1)
      } else if (action.kind === 'r') {
        if (grade >= 6) {
          emberSpent += state.ember
          state.ember = 0
        }
        gainEmber(4)
        gainMark('暗', 2)
        if (grade >= 6) gainEmber(6)
      } else if (action.kind === 'x') {
        gainEmber(grade >= 1 ? 3 : 2)
      } else if (
        action.kind === 'z' &&
        action.stage === MAX_HEAVY_STAGE['104001']
      ) {
        gainEmber(3)
        if (grade >= 2) {
          gainMark('暗', 1)
          gainEmber(1)
        }
      }
    } else if (character.id === '199003') {
      if (action.kind === 'e') {
        gainMark('地', 1)
      } else if (action.kind === 'x' && grade >= 2) {
        gainMark('地', 2)
      } else if (action.kind === 'z' && action.stage === 3 && held('地') > 0) {
        state.marks['地'] -= 1
        addOverload('地', 1, 1)
      } else if (action.kind === 'r') {
        const consumed = Math.min(held('地'), 3)
        if (consumed > 0) {
          state.marks['地'] -= consumed
          // 「消耗至多3枚地印记造成1次超限伤害」：多花的印记不会换来多次超限。
          addOverload('地', 1, consumed)
        }
      }
    } else if (character.id === '108002') {
      const stage = action.stage ?? 1
      if (action.kind === 'z' && (action.fastHeavy ? stage >= 2 : stage === 3)) {
        // 普通蓄力仅 z3；加速蓄力二段及以上（z2 / z3）各给恰好一枚水印记。
        gainMark('水', 1)
      } else if (action.kind === 'r') {
        const element = held('水') > 0 ? '水' : held('冰') > 0 ? '冰' : undefined
        if (element) {
          state.marks[element] -= 1
          addOverload(element, 1, 1)
        }
        gainMark('冰', 1)
      }
    } else {
      applyRotationMarkRules({
        characterId: character.id,
        grade,
        action,
        time: times[actionIndex] ?? 0,
        hits: hitCountFor(action),
        state,
        team,
        overloads,
        markOverflow,
      })
    }
    const overloadList = [...overloads.values()]
    const overloadCount = overloadList.reduce((sum, entry) => sum + entry.count, 0)
    const overloadElement = overloadList[0]?.element
    // A mark column shows the full held state, not only elements whose count
    // changed on this action. Keep every tracked element so unchanged marks
    // remain visible through long stretches without a gain or spend.
    const markElements = [
      ...new Set([
        ...allMarkElements(character.id),
        ...Object.keys(before),
        ...Object.keys(state.marks),
        ...Object.keys(markOverflow),
      ]),
    ]
    const resource: RotationActionResources = {
      marks: markElements.map((element) => {
        const beforeValue = before[element] ?? 0
        const afterValue = state.marks[element] ?? 0
        const entry: RotationMarkHeld = {
          element,
          before: beforeValue,
          after: afterValue,
          delta: afterValue - beforeValue,
        }
        const overflow = markOverflow[element] ?? 0
        if (overflow > 0) entry.overflow = overflow
        return entry
      }),
      emberBefore,
      emberAfter: state.ember,
      emberSpent,
      emberGained,
      ghostCount,
      overloadCount,
      overloadElement,
      overloads: overloadList,
    }
    const stateSnapshot = rotationMarkStateSnapshot(state, times[actionIndex] ?? 0)
    if (Object.keys(stateSnapshot).length > 0) resource.states = stateSnapshot
    return resource
  })
}

/** Resource simulation for callers that already hold the per-member grades. */
export function rotationActionResources(
  actions: RotationNormalizedAction[],
  characters: Character[],
  grades: number[],
  options?: RotationMarkSimulationOptions,
): RotationActionResources[] {
  return simulateResourcesWithGrades(actions, characters, grades, options)
}

function simulateResources(
  actions: RotationTimedAction[],
  characters: Character[],
  members: TeamSolutionMember[],
): RotationActionResources[] {
  return simulateResourcesWithGrades(
    actions,
    characters,
    members.map((member) => member.request.grade),
  )
}

function eventsForMode(
  actions: RotationTimedAction[],
  memberCount: number,
  resources: RotationActionResources[],
): TriggerEvent[][] {
  const byOwner: TriggerEvent[][] = Array.from({ length: memberCount }, () => [])
  let previousSlot = -1
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    const resource = resources[index]
    if (action.slotIndex !== previousSlot) {
      byOwner[action.slotIndex].push({
        frame: action.startFrame,
        slotIndex: action.slotIndex,
        kind: 'switch',
      })
      previousSlot = action.slotIndex
    }
    byOwner[action.slotIndex].push({
      frame: action.lastHitFrame + 1,
      slotIndex: action.slotIndex,
      kind: action.kind,
      stage: action.stage,
      fastHeavy: action.fastHeavy === true,
    })
    const frame = action.lastHitFrame + 1
    if (resource.emberGained > 0) {
      byOwner[action.slotIndex].push({
        frame,
        slotIndex: action.slotIndex,
        kind: 'emberGain',
        weight: 1,
      })
    }
    if (resource.emberSpent > 0) {
      byOwner[action.slotIndex].push({
        frame,
        slotIndex: action.slotIndex,
        kind: 'emberSpend',
        weight: resource.emberSpent,
      })
    }
    if (resource.overloadCount > 0) {
      byOwner[action.slotIndex].push({
        frame,
        slotIndex: action.slotIndex,
        kind: 'overload',
        weight: 1,
      })
    }
    // 101003 灼灼: every firework detonation (z while 焰火 is active) grants
    // one stack and r grants two; 星决·沐星雨 uses the generic r event.
    if (action.kind === 'z' && (resource.states?.['焰火'] ?? 0) > 0) {
      byOwner[action.slotIndex].push({
        frame,
        slotIndex: action.slotIndex,
        kind: 'burning',
        weight: 1,
      })
    }
    if (action.kind === 'r') {
      byOwner[action.slotIndex].push({
        frame,
        slotIndex: action.slotIndex,
        kind: 'burning',
        weight: 2,
      })
    }
  }
  return byOwner
}

export interface RotationDamageCombos {
  normal: CharacterCombo[]
  heavy: CharacterCombo[]
  e?: CharacterCombo
  r?: CharacterCombo
  x?: CharacterCombo
  ghost: CharacterCombo[]
  /** Derived form id -> dataset combo (from the roster's `forms[]`). */
  forms?: Record<string, CharacterCombo>
}

type DamageCombos = RotationDamageCombos

function prepareDamageCombos(
  character: Character,
): DamageCombos {
  const combos = character.combos ?? []
  const normal: CharacterCombo[] = []
  const actualNormal = ROTATION_ACTUAL_NORMAL[character.id]
  if (actualNormal?.length) {
    const combined = combos.find((combo) => combo.id === `${character.id}-normal`)
    for (let stage = 0; stage < actualNormal.length; stage += 1) {
      const existing = combos.find(
        (combo) => combo.id === `${character.id}-normal-${stage + 1}`,
      )
      const base = existing ?? combined
      if (!base) continue
      const data = actualNormal[stage]
      normal.push({
        ...base,
        id: `${character.id}-normal-${stage + 1}`,
        multipliers: data.multipliers,
        hitCount: data.hitCount,
        hitParts: data.hitParts,
      })
    }
  } else {
    for (let stage = 1; stage <= 5; stage += 1) {
      const combo = combos.find(
        (entry) => entry.id === `${character.id}-normal-${stage}`,
      )
      if (!combo) break
      normal.push(combo)
    }
  }
  let heavyBase = combos.find((combo) => combo.id === `${character.id}-heavy`)
  if (!heavyBase) {
    // Some characters expose named heavy variants instead of a bare `-heavy`
    // entry (e.g. 107003-heavy-基础 / -第二型 / -第三型).
    heavyBase =
      combos.find((combo) => combo.id === `${character.id}-heavy-基础`) ??
      combos.find((combo) => combo.id.startsWith(`${character.id}-heavy`))
  }
  const actualHeavy = ROTATION_ACTUAL_HEAVY_STAGES[character.id]
  const heavy = heavyBase
    ? actualHeavy?.length
      ? actualHeavy.map((form, index) => ({
          ...heavyBase,
          id: `${heavyBase.id}-${index + 1}`,
          multipliers: form.multipliers,
          hitCount: form.hitCount,
          hitParts: form.hitParts,
        }))
      : [heavyBase]
    : []
  const ghost: CharacterCombo[] = []
  for (const stage of [3, 4, 5]) {
    const combo = combos.find(
      (entry) => entry.id === `${character.id}-normal-ghost${stage}`,
    )
    if (combo) ghost[stage - 3] = combo
  }
  const forms: Record<string, CharacterCombo> = {}
  for (const form of ROTATION_ROSTER_DATA[character.id]?.forms ?? []) {
    if (!form.comboId) continue
    const combo = combos.find((entry) => entry.id === form.comboId)
    if (combo) forms[form.id] = combo
  }
  // Forms whose dataset combo is absent can still be modelled approximately:
  // scale the base heavy at every level so that its Lv12 total equals the
  // audited text value.  This assumes a flat scaling of every level; the
  // approximation is surfaced in rotationFormData and limitations.md.
  const scaledForms: Record<
    string,
    { baseId: string; lv12: number; hitCount: number; name: string }
  > = {
    '101007-heavy-derived': {
      baseId: '101007-heavy',
      lv12: 357,
      hitCount: 5,
      name: '重击·派生（近似缩放）',
    },
    '108001-heavy-derived': {
      baseId: '108001-heavy',
      lv12: 756,
      hitCount: 32,
      name: '重击·派生（炽腾，近似缩放）',
    },
    '101010-heavy-enhanced': {
      baseId: '101010-heavy',
      lv12: 284,
      hitCount: 7,
      name: '重击·强化（近似缩放）',
    },
    '101010-heavy-special': {
      baseId: '101010-heavy',
      lv12: 336,
      hitCount: 7,
      name: '重击·特殊（近似缩放）',
    },
    '101010-heavy-special-enhanced': {
      baseId: '101010-heavy',
      lv12: 454,
      hitCount: 7,
      name: '重击·强化特殊（近似缩放）',
    },
    '112001-heavy-type2': {
      baseId: '112001-heavy',
      lv12: 410,
      hitCount: 10,
      name: '重击·第二型（近似缩放）',
    },
    '112001-heavy-type3': {
      baseId: '112001-heavy',
      lv12: 609,
      hitCount: 8,
      name: '重击·第三型（近似缩放）',
    },
    '199001-heavy-derived': {
      baseId: '199001-heavy',
      lv12: 265,
      hitCount: 18,
      name: '重击·派生（近似缩放）',
    },
    '199002-heavy-derived': {
      baseId: '199002-heavy',
      lv12: 265,
      hitCount: 18,
      name: '重击·派生（近似缩放）',
    },
    '199001-thrust': {
      baseId: '199001-heavy',
      lv12: 32,
      hitCount: 2,
      name: '突刺（近似缩放）',
    },
    '199002-thrust': {
      baseId: '199002-heavy',
      lv12: 32,
      hitCount: 2,
      name: '突刺（近似缩放）',
    },
    '109001-chase': {
      baseId: '109001-normal',
      lv12: 265,
      hitCount: 6,
      name: '派生追击（近似缩放）',
    },
    '112002-heavy-type2': {
      baseId: '112002-heavy',
      lv12: 470,
      hitCount: 6,
      name: '重击·第二型（近似缩放）',
    },
    '111001-chase-1': {
      baseId: '111001-heavy',
      lv12: 221,
      hitCount: 12,
      name: '追击·第一段（近似缩放）',
    },
    '111001-chase-2': {
      baseId: '111001-heavy',
      lv12: 315,
      hitCount: 22,
      name: '追击·第二段（近似缩放）',
    },
    '111001-chase-3': {
      baseId: '111001-heavy',
      lv12: 378,
      hitCount: 14,
      name: '追击·第三段（近似缩放）',
    },
  }
  for (const [formId, spec] of Object.entries(scaledForms)) {
    if (ROTATION_EXACT_FORM_COMBOS[formId]) continue
    if (!ROTATION_ROSTER_DATA[character.id]?.forms?.some((form) => form.id === formId)) {
      continue
    }
    const base = combos.find((entry) => entry.id === spec.baseId)
    if (!base) continue
    const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
    if (!(baseLv12 > 0)) continue
    const scaled: CharacterCombo = {
      ...base,
      id: formId,
      name: spec.name,
      multipliers: base.multipliers.map(
        (value) => Math.round(((value * spec.lv12) / baseLv12) * 100) / 100,
      ),
      hitCount: spec.hitCount,
      note: '派生重击 357%（Lv12）按基础重击逐级比例缩放，属近似',
    }
    delete scaled.hitParts
    forms[formId] = scaled
  }
  for (const [formId, spec] of Object.entries(ROTATION_EXACT_FORM_COMBOS)) {
    if (!ROTATION_ROSTER_DATA[character.id]?.forms?.some((form) => form.id === formId)) {
      continue
    }
    const base = combos.find((entry) => entry.id === spec.baseId)
    if (!base) continue
    forms[formId] = {
      ...base,
      id: formId,
      name: `${formId}（客户端逐级精确）`,
      multipliers: spec.multipliers,
      hitCount: spec.hitCount,
      hitParts: spec.hitParts,
      note: '客户端逐级伤害元素求和（精确）',
    }
  }
  // 101003 寒悠悠「焰火」引爆不是一组独立的输入形态：e 后 10 秒内每次重击
  // 命中都会额外造成 5×32% 火伤。这里准备一个合成 combo，在 actionDamage
  // 中依据 state 以同等级的比例缩放（Lv12 160%）。
  if (character.id === '101003') {
    const base = combos.find((entry) => entry.id === '101003-heavy')
    if (base) {
      const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
      if (baseLv12 > 0) {
        const scaled: CharacterCombo = {
          ...base,
          id: '101003-firework-detonation',
          name: '焰火引爆（近似缩放）',
          multipliers: base.multipliers.map(
            (value) => Math.round(((value * 160) / baseLv12) * 100) / 100,
          ),
          hitCount: 5,
          note: '5×32% 文本（Lv12 160%）按基础重击逐级比例缩放，属近似',
        }
        delete scaled.hitParts
        forms['101003-firework-detonation'] = scaled
      }
    }
  }
  // 199008 枫糖：r 后生成 10 秒法阵，每秒 20% 光伤（总计 10×20%=200%）。
  // 无独立 combo/触发 control；按星决技本体 588% 逐级缩放，10 hit 近似。
  if (character.id === '199008') {
    const base = combos.find((entry) => entry.id === '199008-星决技-19900813')
    if (base) {
      const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
      if (baseLv12 > 0) {
        const scaled: CharacterCombo = {
          ...base,
          id: '199008-r-array',
          name: '星决技·法阵（近似缩放）',
          multipliers: base.multipliers.map(
            (value) => Math.round(((value * 200) / baseLv12) * 100) / 100,
          ),
          hitCount: 10,
          note: '法阵 10 秒×20% 文本（合计 200%）按星决技 588% 逐级比例缩放，属近似',
        }
        delete scaled.hitParts
        forms['199008-r-array'] = scaled
      }
    }
  }
  // 107001 西芙莉雅：4 层「绽放」被重击命中触发时额外 168% 木伤
  // （无独立 combo；按基础重击 100.8% 逐级比例缩放，1 hit）。
  if (character.id === '107001') {
    const base = combos.find((entry) => entry.id === '107001-heavy')
    if (base) {
      const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
      if (baseLv12 > 0) {
        const scaled: CharacterCombo = {
          ...base,
          id: '107001-bloom-burst',
          name: '绽放爆发（近似缩放）',
          multipliers: base.multipliers.map(
            (value) => Math.round(((value * 168) / baseLv12) * 100) / 100,
          ),
          hitCount: 1,
          note: '168% 木伤文本按基础重击 100.8% 逐级比例缩放，属近似',
        }
        delete scaled.hitParts
        forms['107001-bloom-burst'] = scaled
      }
    }
  }
  // 107001 西芙莉雅：露米响应重击（53% 风）与响应星鸣技（252% 风）的
  // 额外伤害；无独立 combo，分别按对应基础连招逐级缩放、1 hit 近似。
  if (character.id === '107001') {
    for (const [id, baseId, lv12, name] of [
      ['107001-lumi-heavy', '107001-heavy', 53, '露米·重击响应（近似缩放）'],
      ['107001-lumi-e', '107001-星鸣技-10700112', 252, '露米·星鸣技响应（近似缩放）'],
    ] as const) {
      const base = combos.find((entry) => entry.id === baseId)
      if (!base) continue
      const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
      if (!(baseLv12 > 0)) continue
      const scaled: CharacterCombo = {
        ...base,
        id,
        name,
        multipliers: base.multipliers.map(
          (value) => Math.round(((value * lv12) / baseLv12) * 100) / 100,
        ),
        hitCount: 1,
        note: `${lv12}% 露米响应文本按对应连招逐级比例缩放，属近似`,
      }
      delete scaled.hitParts
      forms[id] = scaled
    }
  }
  // 108003 米蒂：重击蓄力二段/三段命中时生成闪电球，额外 6×16.8% /
  // 12×16.8% 雷伤（无独立 combo；按基础重击 294% 逐级比例缩放）。
  if (character.id === '108003') {
    const base = combos.find((entry) => entry.id === '108003-heavy')
    if (base) {
      const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
      if (baseLv12 > 0) {
        for (const [stage, total, hits] of [
          [2, 100.8, 6],
          [3, 201.6, 12],
        ] as const) {
          const scaled: CharacterCombo = {
            ...base,
            id: `108003-lightning-ball-${stage}`,
            name: `闪电球·${stage === 2 ? '二段' : '三段'}（近似缩放）`,
            multipliers: base.multipliers.map(
              (value) => Math.round(((value * total) / baseLv12) * 100) / 100,
            ),
            hitCount: hits,
            note: `${hits}×16.8% 闪电球文本（Lv12 ${total}%）按基础重击逐级比例缩放，属近似`,
          }
          delete scaled.hitParts
          forms[`108003-lightning-ball-${stage}`] = scaled
        }
        const xudian: CharacterCombo = {
          ...base,
          id: '108003-xudian-arrows',
          name: '蓄电·额外两箭（近似缩放）',
          multipliers: base.multipliers.map(
            (value) => Math.round(((value * 403.2) / baseLv12) * 100) / 100,
          ),
          hitCount: 24,
          note: '蓄电时 z3 额外 2 箭各生成闪电球（2×12×16.8%=403.2%）按基础重击逐级比例缩放，属近似',
        }
        delete xudian.hitParts
        forms['108003-xudian-arrows'] = xudian
      }
    }
  }
  // 101014 兰香子：r 在「场上没有木棺」时额外造成 315% 冰伤（无独立 combo，
  // 按星决技 344% 逐级比例缩放；一次命中）。
  if (character.id === '101014') {
    const base = combos.find((entry) => entry.id === '101014-星决技-10101413')
    if (base) {
      const baseLv12 = base.multipliers[base.multipliers.length - 1] ?? 0
      if (baseLv12 > 0) {
        const scaled: CharacterCombo = {
          ...base,
          id: '101014-r-second-ice',
          name: '无木棺·星决追加冰伤（近似缩放）',
          multipliers: base.multipliers.map(
            (value) => Math.round(((value * 315) / baseLv12) * 100) / 100,
          ),
          hitCount: 1,
          note: '315% 冰伤文本按星决技 344% 逐级比例缩放，属近似',
        }
        delete scaled.hitParts
        forms['101014-r-second-ice'] = scaled
      }
    }
  }
  return {
    normal,
    heavy,
    e: combos.find((combo) => combo.category === '星鸣技'),
    r: combos.find((combo) => combo.category === '星决技'),
    x: combos.find((combo) => combo.category === '星携技'),
    ghost,
    ...(Object.keys(forms).length > 0 ? { forms } : {}),
  }
}

/** Prepared per-action combos for one character (for external rotation scoring). */
export function rotationDamageCombos(character: Character): RotationDamageCombos {
  return prepareDamageCombos(character)
}

/** Map a normalized rotation action onto its prepared damage combo. */
export function comboForAction(
  action: Pick<RotationNormalizedAction, 'kind' | 'stage' | 'form'>,
  damageCombos: DamageCombos,
): CharacterCombo | undefined {
  if (action.form) return damageCombos.forms?.[action.form]
  if (action.kind === 'a') return damageCombos.normal[(action.stage ?? 1) - 1]
  if (action.kind === 'z') return damageCombos.heavy[(action.stage ?? 1) - 1]
  if (action.kind === 'e') return damageCombos.e
  if (action.kind === 'r') return damageCombos.r
  if (action.kind === 'x') return damageCombos.x
  return undefined
}

export function marksMeetCondition(combo: CharacterCombo, marks: RotationMarkHeld[]): boolean {
  return (combo.conditionals ?? []).some((conditional) => {
    // Multi-element mark conditionals in the dataset are OR conditions
    // ("2 地 or 2 光"), never a combined count of 1 地 + 1 光.
    return conditional.elements.some((element) =>
      marks.some((entry) => entry.element === element && entry.before >= conditional.marks),
    )
  })
}

/**
 * Marks actually consumed by this action (never negative).  For the four
 * characters whose skill text defines 趁胜追击, every consumed mark adds one
 * stack of that shared enemy debuff.
 */
export function rotationMarksSpent(resource: RotationActionResources): number {
  return resource.marks.reduce(
    (sum, entry) => sum + Math.max(0, entry.before - entry.after),
    0,
  )
}

function hasPursuitDebuff(character: Character): boolean {
  return character.skills.some((skill) => skill.text?.includes('趁胜追击'))
}

/**
 * Track one shared 趁胜追击 stack pool for the whole input party.  Stacks are
 * added after the action that consumes the marks (so the consuming action
 * itself does not receive its new stacks), and reset when a break window's
 * stagger-gauge state recovers (`endFrame` is exclusive).
 */
function pursuitStacksForMode(
  actions: RotationTimedAction[],
  resources: RotationActionResources[],
  characters: Character[],
  breakWindows: Array<{ startFrame: number; endFrame: number }>,
): { before: number[]; gained: number[] } {
  const before = new Array<number>(actions.length).fill(0)
  const gained = new Array<number>(actions.length).fill(0)
  let stacks = 0
  let windowIndex = 0
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    while (
      windowIndex < breakWindows.length &&
      breakWindows[windowIndex].endFrame <= action.startFrame
    ) {
      stacks = 0
      windowIndex += 1
    }
    before[index] = stacks
    if (hasPursuitDebuff(characters[action.slotIndex])) {
      const spent = rotationMarksSpent(resources[index])
      if (spent > 0) {
        const next = Math.min(PURSUIT_STACK_CAP, stacks + spent)
        gained[index] = next - stacks
        stacks = next
      }
    }
  }
  return { before, gained }
}

function hitFramesForCount(
  rawFrames: readonly number[],
  count: number,
  lastHit: number,
): number[] {
  if (count <= 0) return []
  if (rawFrames.length === 0) {
    // No raw hit keyframe, so spread the segment frames across the action's
    // documented damage end (the same lastHit fallback the timeline uses).
    if (count === 1) return [Math.max(0, lastHit)]
    return Array.from({ length: count }, (_, index) =>
      Math.max(0, Math.round(((index + 1) * lastHit) / count)),
    )
  }
  const sorted = [...rawFrames].sort((a, b) => a - b)
  if (sorted.length === count) return sorted
  if (count === 1) return [sorted[sorted.length - 1]]
  // Raw hit-frame counts can be lower (multi-hit groups) or higher (extra
  // events) than the actual damage-segment count. Resample monotonically to
  // the real segment count while keeping the first/last raw frame.
  return Array.from(
    { length: count },
    (_, index) => sorted[Math.round((index * (sorted.length - 1)) / (count - 1))],
  )
}

function damageSegmentLayout(
  combo: CharacterCombo,
  skillLevel: number,
  action: RotationTimedAction,
  breakWindows: readonly { startFrame: number; endFrame: number }[],
): { segments: RotationDamageSegment[]; coverage: number } {
  const levelIndex = Math.max(
    0,
    Math.min(combo.multipliers.length - 1, Math.round(skillLevel) - 1),
  )
  const fallbackLevelIndex = combo.multipliers.length - 1
  const weights: number[] = []
  for (const part of combo.hitParts ?? []) {
    const value =
      part.multipliers[levelIndex] ?? part.multipliers[fallbackLevelIndex] ?? 0
    for (let hit = 0; hit < part.count; hit += 1) weights.push(value)
  }
  if (weights.length === 0) {
    const count = Math.max(1, Math.round(combo.hitCount ?? 0))
    const total = combo.multipliers[levelIndex] ?? combo.multipliers[fallbackLevelIndex] ?? 0
    for (let hit = 0; hit < count; hit += 1) weights.push(total / count)
  }
  const frames = hitFramesForCount(
    ROTATION_HIT_FRAMES[action.control] ?? [],
    weights.length,
    action.lastHit,
  )
  let coveredWeight = 0
  let totalWeight = 0
  const segments = weights.map((multiplier, index) => {
    const frame = action.startFrame + (frames[index] ?? action.lastHit)
    const covered = breakWindows.some(
      (window) => frame >= window.startFrame && frame < window.endFrame,
    )
    const weight = Math.max(0, multiplier)
    totalWeight += weight
    if (covered) coveredWeight += weight
    return { index: index + 1, frame, multiplier, covered }
  })
  return {
    segments,
    coverage: totalWeight > 0 ? coveredWeight / totalWeight : 0,
  }
}

function actionDamage(
  context: CombatContext,
  memberIndex: number,
  action: RotationTimedAction,
  resource: RotationActionResources,
  mode: {
    eventsByOwner: TriggerEvent[][]
    breakWindows: Array<{ startFrame: number; endFrame: number }>
    gameTimeAt: number[]
    pursuitStacks: number
  },
  damageCombos: DamageCombos,
): {
  damage: number
  breakCoverage: number
  ghostDamage: number
  overloadDamage: number
  stateDamage: number
  pursuitBonus: number
  damageSegments: RotationDamageSegment[]
} {
  const member = context.members[memberIndex]
  const character = context.characters[memberIndex]
  const level = Math.max(1, Math.min(100, Math.round(member.request.level)))
  const targetLevel = Math.max(1, Math.round(member.request.targetLevel ?? level))
  const grade = Math.max(0, Math.min(6, Math.round(member.request.grade)))
  const combo = comboForAction(action, damageCombos)
  const skillLevel = combo
    ? comboSkillLevel(context.skillLevels[memberIndex], combo.category)
    : 1
  const segmentLayout = combo
    ? damageSegmentLayout(combo, skillLevel, action, mode.breakWindows)
    : { segments: [], coverage: 0 }
  const breakCoverage = segmentLayout.coverage

  if (!combo) {
    return {
      damage: 0,
      breakCoverage,
      ghostDamage: 0,
      overloadDamage: 0,
      stateDamage: 0,
      pursuitBonus: 0,
      damageSegments: segmentLayout.segments,
    }
  }

  const raw = Float64Array.from(context.baseRaw[memberIndex])
  addDeltas(raw, context.staticTeamDeltasByTarget[memberIndex])
  const allBuffs = context.buffsByTarget[memberIndex]
  for (const buff of allBuffs) {
    const coverage = buffCoverage(
      buff,
      action,
      mode.eventsByOwner,
      mode.breakWindows,
      mode.gameTimeAt,
    )
    if (coverage > 0) addDeltas(raw, buff.deltas, coverage)
  }
  for (const buff of context.breakBuffsByTarget[memberIndex]) {
    if (breakCoverage > 0) addDeltas(raw, buff.deltas, breakCoverage)
  }

  const result = comboDamage(
    raw,
    character,
    level,
    combo,
    skillLevel,
    [],
    targetLevel,
    false,
    grade,
  )
  const mainDamage = marksMeetCondition(combo, resource.marks)
    ? result.fullDamage - result.markDamage
    : result.baseDamage
  let ghostDamage = 0
  let overloadDamage = 0
  let stateDamage = 0

  if (
    action.kind === 'a' &&
    resource.ghostCount > 0 &&
    action.stage !== undefined &&
    action.stage >= 3 &&
    action.stage <= 5
  ) {
    const ghostCombo = damageCombos.ghost[action.stage - 3]
    if (ghostCombo) {
      const ghostResult = comboDamage(
        raw,
        character,
        level,
        ghostCombo,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      const ghostBase = marksMeetCondition(ghostCombo, resource.marks)
        ? ghostResult.fullDamage - ghostResult.markDamage
        : ghostResult.baseDamage
      ghostDamage =
        ghostBase * (resource.ghostCount / (GHOST_COPIES[action.stage] ?? 1))
    }
  }

  const overloadParts = (resource.overloads ?? [])
    .filter((entry) => entry.count > 0)
    .map((entry) => ({ element: entry.element, count: entry.count }))
  if (
    overloadParts.length === 0 &&
    resource.overloadCount > 0 &&
    resource.overloadElement
  ) {
    overloadParts.push({ element: resource.overloadElement, count: resource.overloadCount })
  }
  if (overloadParts.length > 0) {
    const overloadTotal = overloadParts.reduce((sum, part) => sum + part.count, 0)
    const overloadCombo: CharacterCombo = {
      ...combo,
      markPlans: [overloadParts],
      markDealsDamage: true,
      markCost: overloadTotal,
      markMax: overloadTotal,
    }
    overloadDamage = comboDamage(
      raw,
      character,
      level,
      overloadCombo,
      skillLevel,
      [],
      targetLevel,
      false,
      grade,
    ).markDamage
  }

  if (action.kind === 'z' && (resource.states?.['焰火'] ?? 0) > 0) {
    const firework = damageCombos.forms?.['101003-firework-detonation']
    if (firework) {
      const fireworkResult = comboDamage(
        raw,
        character,
        level,
        firework,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage = fireworkResult.baseDamage
    }
  } else if (
    character.id === '101014' &&
    action.kind === 'r' &&
    (resource.states?.['101014-r-direct'] ?? 0) > 0
  ) {
    const ice = damageCombos.forms?.['101014-r-second-ice']
    if (ice) {
      const iceResult = comboDamage(
        raw,
        character,
        level,
        ice,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage = iceResult.baseDamage
    }
  } else if (
    character.id === '108003' &&
    action.kind === 'z' &&
    (action.stage ?? 1) >= 2
  ) {
    const stage = action.stage === 2 ? 2 : 3
    const lightning = damageCombos.forms?.[`108003-lightning-ball-${stage}`]
    if (lightning) {
      const lightningResult = comboDamage(
        raw,
        character,
        level,
        lightning,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage = lightningResult.baseDamage
    }
  } else if (
    character.id === '107001' &&
    action.kind === 'z' &&
    (resource.states?.['107001-bloom-burst'] ?? 0) > 0
  ) {
    const bloom = damageCombos.forms?.['107001-bloom-burst']
    if (bloom) {
      const bloomResult = comboDamage(
        raw,
        character,
        level,
        bloom,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage = bloomResult.baseDamage
    }
  } else if (character.id === '199008' && action.kind === 'r') {
    const array = damageCombos.forms?.['199008-r-array']
    if (array) {
      const arrayResult = comboDamage(
        raw,
        character,
        level,
        array,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage = arrayResult.baseDamage
    }
  }

  if (character.id === '107001' && (action.kind === 'z' || action.kind === 'e')) {
    const lumi =
      damageCombos.forms?.[
        action.kind === 'z' ? '107001-lumi-heavy' : '107001-lumi-e'
      ]
    if (lumi) {
      const lumiResult = comboDamage(
        raw,
        character,
        level,
        lumi,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage += lumiResult.baseDamage
    }
  }
  if (
    character.id === '108003' &&
    action.kind === 'z' &&
    action.stage === 3 &&
    (resource.states?.['108003-xudian-arrows'] ?? 0) > 0
  ) {
    const xudian = damageCombos.forms?.['108003-xudian-arrows']
    if (xudian) {
      const xudianResult = comboDamage(
        raw,
        character,
        level,
        xudian,
        skillLevel,
        [],
        targetLevel,
        false,
        grade,
      )
      stateDamage += xudianResult.baseDamage
    }
  }

  const breakMultiplier = 1 + (BREAK_DAMAGE_MULTIPLIER - 1) * breakCoverage
  const nonOverloadDamage = (mainDamage + ghostDamage + stateDamage) * breakMultiplier
  const pursuitBonus =
    nonOverloadDamage *
    PURSUIT_DAMAGE_PER_STACK *
    mode.pursuitStacks *
    breakCoverage
  return {
    damage: nonOverloadDamage + overloadDamage * breakMultiplier + pursuitBonus,
    breakCoverage,
    ghostDamage: ghostDamage * breakMultiplier,
    overloadDamage: overloadDamage * breakMultiplier,
    stateDamage: stateDamage * breakMultiplier,
    pursuitBonus,
    damageSegments: segmentLayout.segments,
  }
}

/**
 * Compute the per-action and total damage for a concrete team solution and
 * rotation expression.  The cycle is evaluated with the solution's chosen
 * builds; timed buffs are replayed from the action sequence instead of using
 * the full-coverage assumptions of the optimizer.
 */
export function computeRotationCombat(
  dataset: Dataset,
  members: TeamSolutionMember[],
  notation: string,
): RotationCombatResult {
  const party = members.map((member) => member.characterId)
  const timeline = computeRotationTimelines(
    party,
    notation,
    members.map((member) => member.request.grade),
  )
  const context = buildContext(dataset, members)
  const damageCombos = members.map((_, index) =>
    prepareDamageCombos(context.characters[index]),
  )

  const modes = {} as Record<RotationTimelineMode, RotationDamageModeResult>
  for (const modeKey of ['full', 'interrupt', 'dodge'] as const) {
    const mode = timeline.modes[modeKey]
    const resources = simulateResources(
      mode.actions,
      context.characters,
      context.members,
    )
    const pursuit = pursuitStacksForMode(
      mode.actions,
      resources,
      context.characters,
      mode.breakWindows,
    )
    const eventsByOwner = eventsForMode(mode.actions, members.length, resources)
    const timed: RotationDamageAction[] = mode.actions.map((action, index) => {
      const resource = resources[index]
      const {
        damage,
        breakCoverage,
        ghostDamage,
        overloadDamage,
        stateDamage,
        pursuitBonus,
        damageSegments,
      } = actionDamage(
        context,
        action.slotIndex,
        action,
        resource,
        {
          eventsByOwner,
          breakWindows: mode.breakWindows,
          gameTimeAt: mode.gameTimeAt,
          pursuitStacks: pursuit.before[index],
        },
        damageCombos[action.slotIndex],
      )
      const notes = [...action.notes]
      if (pursuit.gained[index] > 0) {
        notes.push(
          `趁胜追击 +${pursuit.gained[index]} 层（消耗 ${rotationMarksSpent(resource)} 枚印记，现 ${pursuit.before[index] + pursuit.gained[index]} 层）`,
        )
      }
      if (pursuit.before[index] > 0 && breakCoverage > 0 && pursuitBonus > 0) {
        notes.push(
          `趁胜追击 ×${pursuit.before[index]}：非超限伤害 +${pursuit.before[index] * 10}%（破坏期间）`,
        )
      }
      if (resource.ghostCount > 0) {
        notes.push(`鬼手协同 ×${resource.ghostCount}，消耗业火 ${resource.emberSpent} 层`)
      }
      if (stateDamage > 0) {
        const sourceId = context.characters[action.slotIndex].id
        if (sourceId === '107001') {
          if (
            action.kind === 'z' &&
            (resource.states?.['107001-bloom-burst'] ?? 0) > 0
          ) {
            notes.push('绽放爆发（168% 木伤）')
          }
          if (action.kind === 'z') notes.push('露米·重击响应（53%）')
          if (action.kind === 'e') notes.push('露米·星鸣技响应（252%）')
        } else {
          notes.push(
            sourceId === '101014'
              ? '无木棺·星决追加冰伤（315%）'
              : sourceId === '108003'
                ? `闪电球（${action.stage === 2 ? '6' : '12'}×16.8%）`
                : sourceId === '199008'
                  ? '法阵（10×20% 光伤）'
                  : '焰火引爆（5×32%）',
          )
          if (
            sourceId === '108003' &&
            (resource.states?.['108003-xudian-arrows'] ?? 0) > 0
          ) {
            notes.push('蓄电·额外2箭（2×12×16.8% 近似）')
          }
        }
      }
      if (resource.overloadCount > 0) {
        const parts =
          (resource.overloads ?? []).filter((entry) => entry.count > 0).length > 0
            ? (resource.overloads ?? []).filter((entry) => entry.count > 0)
            : resource.overloadElement
              ? [
                  {
                    element: resource.overloadElement,
                    count: resource.overloadCount,
                    marks: resource.overloadCount,
                  },
                ]
              : []
        if (parts.length > 0) {
          notes.push(
            `超限：${parts
              .map((entry) =>
                entry.marks > entry.count
                  ? `${entry.element} ×${entry.count}（消耗 ${entry.marks} 枚）`
                  : `${entry.element} ×${entry.count}`,
              )
              .join('、')}`,
          )
        }
      }
      return {
        ...action,
        ...resource,
        notes,
        damage,
        breakCoverage,
        ghostDamage,
        overloadDamage,
        stateDamage,
        pursuitStacks: pursuit.before[index],
        pursuitGained: pursuit.gained[index],
        pursuitBonus,
        damageSegments,
      }
    })
    modes[modeKey] = {
      mode: modeKey,
      actions: timed,
      totalFrames: mode.totalFrames,
      totalSeconds: mode.totalSeconds,
      timeStopWindows: mode.timeStopWindows,
      gameTimeAt: mode.gameTimeAt,
      gameFrames: mode.gameFrames,
      gameSeconds: mode.gameSeconds,
      pausedFrames: mode.pausedFrames,
      totalDamage: timed.reduce((sum, action) => sum + action.damage, 0),
      breakStarts: mode.breakStarts,
      breakWindows: mode.breakWindows,
    }
  }

  return {
    normalized: timeline.normalized,
    notes: timeline.notes,
    breaks: timeline.breaks,
    modes,
  }
}

// Referenced above only for documentation: rotation break windows use the
// same 11-second rule as the rest of the damage model.
export const ROTATION_COMBAT_BREAK_FRAMES = ROTATION_BREAK_WINDOW_FRAMES
