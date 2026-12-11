import type { BuffTag, Character, Effect, EffectKind } from './types'

const SKILL_CATEGORIES = ['星鸣技', '星决技', '星携技', '普攻', '重击'] as const

const BATTLE_END = /持续至战斗结束|持续整场|本场战斗中?|整场战斗/
const CONDITION =
  /拥有|持有|低于|高于|若|如果|处于|当.{0,10}时|生命值.{0,8}(?:低于|高于|不足|大于|小于)|至少\s*\d+\s*(?:枚|层)|不少于\s*\d+\s*(?:枚|层)/
const STACKING = /可叠加|叠加\s*\d|每层/
const TARGET_KINDS = new Set<EffectKind>(['enemyDef', 'vuln', 'elementVuln'])

export const PERMANENT_TAG: BuffTag = { kind: 'permanent', label: '可永续' }
export const ALWAYS_TAG: BuffTag = { kind: 'always', label: '常驻' }
export const CONDITIONAL_TAG: BuffTag = { kind: 'conditional', label: '条件' }
export const TARGET_TAG: BuffTag = { kind: 'target', label: '目标减益' }

export function isTargetEffect(kind: EffectKind): boolean {
  return TARGET_KINDS.has(kind)
}

function skillCooldown(text: string, character: Character): number {
  const category = SKILL_CATEGORIES.find((entry) => text.includes(entry))
  return category ? (character.cooldowns?.[category] ?? 0) : 0
}

function durationOf(text: string): number | undefined {
  const matched = text.match(/持续(\d+(?:\.\d+)?)秒/)
  return matched ? Number(matched[1]) : undefined
}

function secondsLabel(seconds: number): string {
  return Number.isInteger(seconds) ? String(seconds) : String(Number(seconds.toFixed(1)))
}

/**
 * The wiki uses a fixed-permanent default for stacking buffs: as long as the
 * refresh window is not tiny, the stack can be treated as sustained.  Ten
 * seconds keeps short combat/parry triggers out of the green bucket.
 */
const STACKING_PERMANENT_SECONDS = 10

export function classifyEffectTags(effect: Effect, character: Character): BuffTag[] {
  const text = effect.text ?? ''
  const tags: BuffTag[] = []
  const target = isTargetEffect(effect.kind)
  const duration = durationOf(text)
  const stacking = (effect.stacks ?? 1) > 1 || STACKING.test(text)
  const conditional = CONDITION.test(text)

  const leadingUnconditional =
    effect.kind === 'stat' &&
    (() => {
      const [head, ...rest] = text.split(/[，,]/)
      if (!head || !rest.length) return false
      if (/每次|造成|时(?!间)|后|命中|施放|触发|消耗|切换|持续/.test(head)) {
        return false
      }
      return rest.some((part) =>
        /攻击命中|攻击敌方|命中|施放|造成|触发|消耗|切换/.test(part),
      )
    })()

  if (BATTLE_END.test(text)) {
    tags.push(PERMANENT_TAG)
  } else if (leadingUnconditional) {
    // A leading standalone stat clause followed by a different triggered
    // clause (e.g. Lulu G6 HP + target DEF down) is not a timed stat buff.
    tags.push(ALWAYS_TAG)
  } else if (!effect.triggered) {
    tags.push(conditional ? CONDITIONAL_TAG : ALWAYS_TAG)
  } else if (stacking && duration !== undefined && duration >= STACKING_PERMANENT_SECONDS) {
    // Stacking buffs get the wiki's fixed-permanent default first; a stack
    // refresh window of ten seconds or more is normally sustainable even if
    // the stack itself has an entry condition.
    tags.push(PERMANENT_TAG)
  } else if (conditional || duration === undefined) {
    // Trigger condition without a fixed window, or a window that is bound to
    // the condition rather than to a skill cast.
    tags.push(CONDITIONAL_TAG)
  } else {
    const cd = skillCooldown(text, character)
    if (cd > 0) {
      const ratio = Math.min(1, duration / cd)
      if (ratio >= 1) tags.push(PERMANENT_TAG)
      else if (ratio > 0.5) {
        tags.push({ kind: 'coverage', label: `${Math.round(ratio * 100)}%覆盖` })
      } else {
        tags.push({ kind: 'short', label: `短时触发（${secondsLabel(duration)}s）` })
      }
    } else if (/普攻|重击|星决技/.test(text)) {
      tags.push(PERMANENT_TAG)
    } else {
      tags.push({ kind: 'short', label: `短时触发（${secondsLabel(duration)}s）` })
    }
  }

  // A target debuff is orthogonal to the uptime bucket: it can be short,
  // conditional or perpetual, and the blue badge stays visible either way.
  if (target) tags.push(TARGET_TAG)
  return tags
}
