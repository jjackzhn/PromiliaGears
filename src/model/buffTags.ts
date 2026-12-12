import type { BuffTag, Character, Effect, EffectKind } from './types'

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

  if (BATTLE_END.test(text)) {
    tags.push(PERMANENT_TAG)
  } else if (breakTrigger) {
    // Stance-break triggers belong to the break-window mechanic; do not judge
    // them by duration/coverage until that system exists.
    tags.push(BREAK_TAG)
  } else if (ENTRANCE.test(text)) {
    tags.push(entranceTag(duration))
  } else if (leadingUnconditional(effect, text)) {
    // A leading standalone stat clause followed by a different triggered
    // clause (e.g. Lulu G6 HP + target DEF down) is not a timed stat buff.
    tags.push(ALWAYS_TAG)
  } else if (!effect.triggered) {
    tags.push(conditional ? CONDITIONAL_TAG : ALWAYS_TAG)
  } else if (summonCd > 0 && duration !== undefined) {
    const tag = timedTag(duration, summonCd)
    if (tag) tags.push(tag)
  } else if (canTrigger(text, character)) {
    // Elemental / overload / mark triggers can be refreshed by the wearer;
    // the wiki treats them as sustained even when the individual window is
    // shorter than the nominal cooldown.
    tags.push(PERMANENT_TAG)
  } else if (stacking && duration !== undefined && duration >= 10) {
    // Stacking buffs get the wiki's fixed-permanent default first; a stack
    // refresh window of ten seconds or more is normally sustainable even if
    // the stack itself has an entry condition.
    tags.push(PERMANENT_TAG)
  } else if (conditional || duration === undefined) {
    // Trigger condition without a fixed window, or a window that is bound to
    // the condition rather than to a skill cast.
    tags.push(CONDITIONAL_TAG)
  } else {
    const tag = timedTag(duration, skillCooldown(text, character))
    if (tag) tags.push(tag)
  }

  // A target debuff is orthogonal to the uptime bucket: it can be short,
  // conditional or perpetual, and the blue badge stays visible either way.
  if (target) tags.push(TARGET_TAG)
  return tags
}
