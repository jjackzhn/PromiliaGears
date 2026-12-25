import type { Character, Effect, OptimizeRequest } from './types'
import { classifyEffectTags, hasDefaultNonFullCoverageTag } from './buffTags'

/**
 * Per-character "计入条件buff" policy.
 *
 * Buffs with a yellow (default non-full-coverage) tag are excluded from damage
 * calculations unless the character switch is on and the individual buff is
 * marked "视为全覆盖".  Tags themselves never change.
 */
export interface ConditionalBuffPolicy {
  /** The per-character "计入条件buff" switch. */
  include: boolean
  /** Buff keys explicitly marked "视为全覆盖". */
  fullCoverage: ReadonlySet<string>
}

/**
 * Stable identity of an Effect across the stat pipeline.  `value` is
 * intentionally excluded so skill-level scaling (valueByLevel) does not change
 * the key when the selected rank changes.
 */
export function effectBuffKey(effect: Effect): string {
  return [
    effect.source ?? '',
    effect.kind,
    effect.stat ?? '',
    effect.element ?? '',
    effect.skill ?? '',
    effect.condition,
    String(effect.stacks ?? 1),
    effect.text ?? '',
  ].join('|')
}

/**
 * `undefined` keeps the historical API behaviour (all triggered buffs count at
 * full value).  The UI always sends the per-character switch explicitly.  In
 * stable mode the switch never takes effect: yellow-tagged buffs are excluded
 * regardless of `include`, matching the "仅常驻" mode contract.
 */
const POLICY_CACHE = new WeakMap<object, ConditionalBuffPolicy | null>()

export function conditionalPolicyFromRequest(
  request: Pick<
    OptimizeRequest,
    'includeConditionalBuffs' | 'fullCoverageBuffKeys' | 'mode'
  >,
): ConditionalBuffPolicy | undefined {
  const cached = POLICY_CACHE.get(request)
  if (cached !== undefined) return cached ?? undefined
  let policy: ConditionalBuffPolicy | undefined
  if (request.includeConditionalBuffs !== undefined) {
    policy = {
      include: request.mode !== 'stable' && request.includeConditionalBuffs,
      fullCoverage: new Set(request.fullCoverageBuffKeys ?? []),
    }
  }
  POLICY_CACHE.set(request, policy ?? null)
  return policy
}

/** Whether an effect is a full-value contributor under the given selection. */
export function effectCountsAtFullCoverage(
  effect: Effect,
  character: Character,
  policy: ConditionalBuffPolicy | undefined,
): boolean {
  if (!policy) return true
  const tags = classifyEffectTags(effect, character)
  if (!hasDefaultNonFullCoverageTag(tags)) return true
  if (!policy.include) return false
  return policy.fullCoverage.has(effectBuffKey(effect))
}

/** Whether the user explicitly marked this effect as full coverage. */
export function effectMarkedFullCoverage(
  effect: Effect,
  policy: ConditionalBuffPolicy | undefined,
): boolean {
  return Boolean(policy?.include && policy.fullCoverage.has(effectBuffKey(effect)))
}
