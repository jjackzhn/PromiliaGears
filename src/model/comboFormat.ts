import type { ComboDamageResult } from './types'

/** Format a percentage without trailing zeroes. */
export function formatPercentNumber(value: number): string {
  return String(Number(value.toFixed(2)))
}

/**
 * Build the tooltip's 「技能倍率」 expression at the selected skill level.
 * A grade bonus is shown as a multiplier on the hit breakdown, e.g.
 * ``(42%+42%+42%×4)×(1+100%) → 504%``.
 */
export function formatComboMultiplier(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus' | 'factors'>,
): string {
  const ratio = `${formatPercentNumber(combo.factors.ratio)}%`
  if (combo.hitParts.length === 0) {
    return `${formatPercentNumber(combo.multiplier)}% → ${ratio}`
  }
  const expression = combo.hitParts
    .map((part) =>
      `${formatPercentNumber(part.value)}%${part.count > 1 ? `×${part.count}` : ''}`,
    )
    .join('+')
  const base = combo.multiplier - combo.gradeBonus
  if (combo.gradeBonus > 0 && base > 0) {
    const bonusPercent = (combo.gradeBonus / base) * 100
    return `(${expression})×(1+${formatPercentNumber(bonusPercent)}%) → ${ratio}`
  }
  return `${expression} → ${ratio}`
}

export function comboMultiplierLabel(hitCount: number): string {
  return hitCount > 0 ? `技能倍率（${hitCount} hit）` : '技能倍率'
}
