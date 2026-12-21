import type { ComboDamageResult } from './types'

/** Format a percentage without trailing zeroes. */
export function formatPercentNumber(value: number): string {
  return String(Number(value.toFixed(2)))
}

function hitExpression(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus'>,
): string {
  const expression = combo.hitParts
    .map((part) =>
      `${formatPercentNumber(part.value)}%${part.count > 1 ? `×${part.count}` : ''}`,
    )
    .join('+')
  const base = combo.multiplier - combo.gradeBonus
  if (combo.gradeBonus > 0 && base > 0) {
    const bonusPercent = (combo.gradeBonus / base) * 100
    return `(${expression})×(1+${formatPercentNumber(bonusPercent)}%)`
  }
  return expression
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
  return `${hitExpression(combo)} → ${ratio}`
}

/**
 * Build the 「满印记倍率」 expression. It reuses the hit breakdown, applies a
 * grade bonus in the same way, and appends flat conditional multiplier points
 * (for example 源千代's +50% ghost-hand condition) when they raise the total.
 */
export function formatFullComboMultiplier(combo: ComboDamageResult): string {
  const ratio = `${formatPercentNumber(combo.fullFactors.ratio)}%`
  if (combo.hitParts.length === 0) {
    return `${formatPercentNumber(combo.fullMultiplier)}% → ${ratio}`
  }
  let expression = hitExpression(combo)
  const conditionalBonus = combo.fullMultiplier - combo.multiplier
  if (conditionalBonus > 1e-9) {
    expression = `(${expression})+${formatPercentNumber(conditionalBonus)}%`
  }
  return `${expression} → ${ratio}`
}

export function comboMultiplierLabel(hitCount: number): string {
  return hitCount > 0 ? `技能倍率（${hitCount} hit）` : '技能倍率'
}
