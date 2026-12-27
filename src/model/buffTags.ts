import type { BuffTag, BuffTagKind, Character, Effect, EffectKind } from './types'

const SKILL_CATEGORIES = ['星鸣技', '星决技', '星携技', '普攻', '重击'] as const
const ELEMENTS = ['火', '风', '地', '木', '冰', '水', '雷', '光', '暗'] as const

const BATTLE_END = /持续至战斗结束|持续整场|本场战斗中?|整场战斗/
const CONDITION =
  /拥有|持有|低于|高于|若|如果|处于|当.{0,10}时|生命值.{0,8}(?:低于|高于|不足|大于|小于)|至少\s*\d+\s*(?:枚|层)|不少于\s*\d+\s*(?:枚|层)/
const STACKING = /可叠加|叠加\s*\d|每层/
const ENTRANCE = /入场|登场/
const BREAK_TRIGGER = /破坏.{0,6}架势|架势.{0,6}破坏|击破|架势槽|失衡/
const TARGET_KINDS = new Set<EffectKind>(['enemyDef', 'vuln', 'elementVuln'])

export const PERMANENT_TAG: BuffTag = { kind: 'permanent', label: '可永续' }
export const ALWAYS_TAG: BuffTag = { kind: 'always', label: '常驻' }
export const CONDITIONAL_TAG: BuffTag = { kind: 'conditional', label: '条件' }
export const BREAK_TAG: BuffTag = { kind: 'break', label: '失衡' }
export const TARGET_TAG: BuffTag = { kind: 'target', label: '目标减益' }

/**
 * Tags rendered in yellow: the buff is by default NOT counted as a
 * full-coverage (100%) buff.  The per-character "计入条件buff" setting can
 * explicitly opt individual buffs in as full coverage; the tags themselves
 * never change.
 */
export const DEFAULT_NON_FULL_COVERAGE_KINDS: ReadonlySet<BuffTagKind> = new Set([
  'conditional',
  'coverage',
  'star-skill',
  'break-short',
])

export function isDefaultNonFullCoverageTag(tag: BuffTag): boolean {
  return DEFAULT_NON_FULL_COVERAGE_KINDS.has(tag.kind)
}

export function hasDefaultNonFullCoverageTag(tags: BuffTag[]): boolean {
  return tags.some(isDefaultNonFullCoverageTag)
}

export function isTargetEffect(kind: EffectKind): boolean {
  return TARGET_KINDS.has(kind)
}

function skillCooldown(text: string, character: Character): number {
  const category = SKILL_CATEGORIES.find((entry) => text.includes(entry))
  if (category) return character.cooldowns?.[category] ?? 0
  // Healing-triggered buffs (e.g. 愈伤 4pc on 璐璐卡) are refreshed by the
  // healer's star-skill loop, not by a named damage skill in the text.
  if (/治疗/.test(text)) return character.cooldowns?.['星携技'] ?? 0
  return 0
}

function durationOf(text: string): number | undefined {
  const matched = text.match(/持续(\d+(?:\.\d+)?)秒/)
  return matched ? Number(matched[1]) : undefined
}

/** The observed stance-break window used to normalize break-burst buffs. */
export const BREAK_WINDOW_SECONDS = 11

/**
 * Fraction of the 11-second break window a break-conditioned buff covers.
 * Buffs longer than the window are capped at 100%.
 */
export function breakWindowCoverage(effect: Effect): number {
  const duration = durationOf(effect.text ?? '')
  if (duration === undefined) return 1
  return Math.min(1, Math.max(0, duration / BREAK_WINDOW_SECONDS))
}

function secondsLabel(seconds: number): string {
  return Number.isInteger(seconds) ? String(seconds) : String(Number(seconds.toFixed(1)))
}

function entranceTag(duration: number | undefined): BuffTag {
  return {
    kind: 'entrance',
    label: duration === undefined ? '入场' : `入场 (${secondsLabel(duration)}s)`,
  }
}

function timedTag(duration: number, cd: number): BuffTag | null {
  if (cd <= 0) return null
  const ratio = Math.min(1, duration / cd)
  if (ratio >= 1) return PERMANENT_TAG
  if (ratio > 0.5) {
    return { kind: 'coverage', label: `${Math.round(ratio * 100)}%覆盖` }
  }
  return { kind: 'short', label: `短时触发（${secondsLabel(duration)}s）` }
}

function breakDurationTag(duration: number): BuffTag {
  return {
    kind: duration >= BREAK_WINDOW_SECONDS ? 'break-long' : 'break-short',
    label: `${secondsLabel(duration)}秒`,
  }
}

/**
 * Summoned pets inherit the cooldown of the skill that summons them.  Match the
 * quoted/leading summon name against the character's skill text so 兰香子's
 * coffin and 璐璐卡's spirits use 星鸣技's cooldown instead of falling back to
 * "no CD".
 */
function summonCooldown(text: string, character: Character): number {
  if (!text.includes('召唤')) return 0
  const matched = text.match(/召唤(?:「([^」]+)」|([^，。、\s]+))/)
  if (!matched) return 0
  const name = (matched[1] ?? matched[2] ?? '').replace(/(?:上场|入场|进场)?时$/, '')
  if (!name) return 0
  for (const skill of character.skills ?? []) {
    if (!skill.text?.includes(name)) continue
    const category = SKILL_CATEGORIES.find((entry) => skill.text.includes(`【${entry}】`))
    if (category) return character.cooldowns?.[category] ?? 0
  }
  return 0
}

/**
 * "星决技触发" patterns.  The star skill is the trigger (cast / hit / consume
 * a mark / heal), not merely the skill whose damage is being increased (e.g.
 * "星决技伤害提高13.5%") or a passive stack counter.
 */
const STAR_SKILL_TRIGGER =
  /(?:施放|释放)[^，。；]{0,60}星决技|星决技[^，。；]{0,24}(?:命中|时|后|消耗|产生|造成伤害)/

/** Other named trigger modes that take priority over the star skill. */
const OTHER_TRIGGER_SKILL = /普攻|重击|星鸣技|星携技|精准防御|完美招架/

/**
 * 星决技 is a fallback trigger: only a buff whose sole trigger is the star
 * skill gets the 星决（Ns） tag.  A buff that can also be triggered by another
 * skill (e.g. "重击或星决技", "星决技与星携技") falls back to the normal
 * classification.  Inspect the matched trigger phrase rather than the whole
 * text so an effect clause mentioning another category does not cancel the
 * star tag.
 */
function starSkillIsSoleTrigger(text: string): boolean {
  const match = STAR_SKILL_TRIGGER.exec(text)
  if (!match) return false
  return !OTHER_TRIGGER_SKILL.test(match[0].replace(/星决技/g, ''))
}

/** 精准防御 / 完美招架 / heavy-attack triggers get the conditional tag. */
const PRECISE_GUARD_TRIGGER = /精准防御|完美招架/
const HEAVY_ATTACK_TRIGGER =
  /施放[^，。；]{0,40}重击|重击[^，。；]{0,20}(?:命中|时|后|造成伤害)|重击(?:命中|时|后)/

/**
 * Dependency-triggered buffs ("获得「勇毅」时" / "引爆「焰火」后" /
 * "被引爆「焰火」的敌方") name a status rather than the skill that applies
 * it.  Look through the character's own active-skill text for that status and
 * use the shortest known cooldown of the skills that produce it.
 */
export function dependencyCooldown(text: string, character: Character): number {
  const names = [
    ...text.matchAll(/(?:获得|引爆|被引爆)[^，。；]{0,16}「([^」]+)」/g),
  ].map((match) => match[1])
  if (!names.length) return 0
  let shortest = 0
  for (const skill of character.skills ?? []) {
    if (skill.type !== 'active' || !skill.text) continue
    if (!names.some((name) => skill.text?.includes(`「${name}」`))) continue
    const kind = skill.text.match(/【(普攻|星鸣技|星决技|星携技)】/)?.[1]
    const cd = kind ? (character.cooldowns?.[kind] ?? 0) : 0
    if (cd > 0 && (shortest === 0 || cd < shortest)) shortest = cd
  }
  return shortest
}

function starSkillTag(duration: number): BuffTag {
  return { kind: 'star-skill', label: `星决（${secondsLabel(duration)}s）` }
}

function hasElement(character: Character, element: string): boolean {
  if (character.mainElement === element || character.subElement === element) return true
  return (character.combos ?? []).some((combo) =>
    combo.elements.some(([name, weight]) => name === element && weight > 0),
  )
}

/**
 * "只要装备的角色有能力触发至少一次" — check the wearer's actual damage
 * profile rather than assuming every character can use every elemental or
 * mark-triggered buff.
 */
function canTrigger(text: string, character: Character): boolean {
  const combos = character.combos ?? []
  const canGainMark = combos.some((combo) => combo.markGain > 0)
  const canSpendMark = combos.some((combo) => combo.markCost > 0)

  if (/消耗[^，。]*印记/.test(text)) return canSpendMark
  if (/获得[^，。]*印记/.test(text)) return canGainMark

  const elements = [...text.matchAll(new RegExp(`造成(${ELEMENTS.join('|')})(?:属性|超限)?伤害`, 'g'))]
  if (/造成[^，。]*超限伤害/.test(text)) {
    if (!canSpendMark) return false
    return !elements.length || elements.some((match) => hasElement(character, match[1]))
  }
  if (elements.length) {
    return elements.some((match) => hasElement(character, match[1]))
  }
  return false
}

const leadingUnconditional = (effect: Effect, text: string): boolean => {
  if (effect.kind !== 'stat') return false
  const [head, ...rest] = text.split(/[，,]/)
  if (!head || !rest.length) return false
  if (/每次|造成|时(?!间)|后|命中|施放|触发|消耗|切换|持续/.test(head)) {
    return false
  }
  return rest.some((part) =>
    /攻击命中|攻击敌方|命中|施放|造成|触发|消耗|切换/.test(part),
  )
}

export function classifyEffectTags(effect: Effect, character: Character): BuffTag[] {
  const text = effect.text ?? ''
  const tags: BuffTag[] = []
  const target = isTargetEffect(effect.kind)
  const duration = durationOf(text)
  const stacking = (effect.stacks ?? 1) > 1 || STACKING.test(text)
  const conditional = CONDITION.test(text)
  const breakTrigger = BREAK_TRIGGER.test(text)
  const summonCd = summonCooldown(text, character)
  // Star-skill triggers are a duration tag of their own and must never fall
  // through to 可永续 / 常驻.  A duration is required for the （xxs） label.
  const starSkillTrigger =
    effect.triggered && duration !== undefined && starSkillIsSoleTrigger(text)
  const guardOrHeavyTrigger =
    effect.triggered &&
    (PRECISE_GUARD_TRIGGER.test(text) || HEAVY_ATTACK_TRIGGER.test(text))
  // Only fall back to a dependency's producing skill when the buff text does
  // not already name the skill category itself (e.g. "施放星携技后").
  const dependencyCd =
    effect.triggered && duration !== undefined && skillCooldown(text, character) === 0
      ? dependencyCooldown(text, character)
      : 0

  if (BATTLE_END.test(text)) {
    tags.push(PERMANENT_TAG)
  } else if (ENTRANCE.test(text)) {
    tags.push(entranceTag(duration))
  } else if (leadingUnconditional(effect, text)) {
    // A leading standalone stat clause followed by a different triggered
    // clause (e.g. Luruka G6 HP + target DEF down) is not a timed stat buff.
    tags.push(ALWAYS_TAG)
  } else if (breakTrigger) {
    // Break effects show their raw duration instead of an uptime bucket; the
    // color threshold still marks whether they cover the full break window.
    if (duration === undefined) {
      tags.push(CONDITIONAL_TAG)
    } else {
      tags.push(breakDurationTag(duration))
    }
  } else if (!effect.triggered) {
    tags.push(conditional ? CONDITIONAL_TAG : ALWAYS_TAG)
  } else if (guardOrHeavyTrigger) {
    // 精准防御 / 完美招架 / 重击 triggers are conditional by default, even
    // when the old sustainability heuristics (element marks, stacks) applied.
    tags.push(CONDITIONAL_TAG)
  } else if (starSkillTrigger) {
    // Star-skill is the lowest-priority trigger: only buffs whose sole
    // trigger is 星决技 get this yellow duration tag.
    tags.push(starSkillTag(duration as number))
  } else if (summonCd > 0 && duration !== undefined) {
    const tag = timedTag(duration, summonCd)
    if (tag) tags.push(tag)
  } else if (dependencyCd > 0) {
    const tag = timedTag(duration as number, dependencyCd)
    if (tag) tags.push(tag)
  } else if (canTrigger(text, character)) {
    // Elemental / overload / mark triggers can be refreshed by the wearer;
    // treat them as sustained even when the individual window is shorter
    // than the nominal cooldown.
    tags.push(PERMANENT_TAG)
  } else if (stacking && duration !== undefined && duration >= 10) {
    // Stacking buffs get the fixed-permanent default first; a stack refresh
    // window of ten seconds or more is normally sustainable even if the
    // stack itself has an entry condition.
    tags.push(PERMANENT_TAG)
  } else if (conditional || duration === undefined) {
    // Trigger condition without a fixed window, or a window that is bound to
    // the condition rather than to a skill cast.
    tags.push(CONDITIONAL_TAG)
  } else {
    const tag = timedTag(duration, skillCooldown(text, character))
    if (tag) tags.push(tag)
  }

  // Break and target-debuff badges are orthogonal to the uptime bucket: they
  // can coexist with short/conditional/perpetual labels and with each other.
  if (breakTrigger) tags.push(BREAK_TAG)
  if (target) tags.push(TARGET_TAG)
  return tags
}
