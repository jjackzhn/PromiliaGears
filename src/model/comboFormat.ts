import type { ComboDamageResult } from './types'

export interface ComboMultiplierToken {
  text: string
  /** Repeat-hit count such as 「×4」; rendered dimmed in the UI. */
  muted?: boolean
}

export interface ComboMultiplierDisplay {
  tokens: ComboMultiplierToken[]
  total: string
}

/** Format a percentage without trailing zeroes. */
export function formatPercentNumber(value: number): string {
  return String(Number(value.toFixed(2)))
}

function hitExpressionTokens(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus'>,
): ComboMultiplierToken[] {
  const tokens: ComboMultiplierToken[] = []
  combo.hitParts.forEach((part, index) => {
    if (index > 0) tokens.push({ text: ' + ' })
    tokens.push({ text: `${formatPercentNumber(part.value)}%` })
    if (part.count > 1) tokens.push({ text: `×${part.count}`, muted: true })
  })
  const base = combo.multiplier - combo.gradeBonus
  if (combo.gradeBonus > 0 && base > 0) {
    const bonusPercent = (combo.gradeBonus / base) * 100
    return [
      { text: '(' },
      ...tokens,
      { text: `) × (1 + ${formatPercentNumber(bonusPercent)}%)` },
    ]
  }
  return tokens
}

function displayText(display: ComboMultiplierDisplay): string {
  return `${display.tokens.map((token) => token.text).join('')} → ${display.total}`
}

/** Structured tooltip display for 「技能倍率」: tokens plus the total on the right. */
export function comboMultiplierDisplay(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus' | 'factors'>,
): ComboMultiplierDisplay {
  const total = `${formatPercentNumber(combo.factors.ratio)}%`
  if (combo.hitParts.length === 0) {
    return {
      tokens: [{ text: `${formatPercentNumber(combo.multiplier)}%` }],
      total,
    }
  }
  return { tokens: hitExpressionTokens(combo), total }
}

/** Structured tooltip display for 「满印记倍率」. */
export function fullComboMultiplierDisplay(combo: ComboDamageResult): ComboMultiplierDisplay {
  const total = `${formatPercentNumber(combo.fullFactors.ratio)}%`
  if (combo.hitParts.length === 0) {
    return { tokens: [{ text: `${formatPercentNumber(combo.fullMultiplier)}%` }], total }
  }
  let tokens = hitExpressionTokens(combo)
  const conditionalBonus = combo.fullMultiplier - combo.multiplier
  if (conditionalBonus > 1e-9) {
    const graded = combo.gradeBonus > 0 && combo.multiplier - combo.gradeBonus > 0
    if (!graded) tokens = [{ text: '(' }, ...tokens, { text: ')' }]
    tokens = [...tokens, { text: ` + ${formatPercentNumber(conditionalBonus)}%` }]
  }
  return { tokens, total }
}

/**
 * Build the tooltip's 「技能倍率」 expression at the selected skill level.
 * A grade bonus is shown as a multiplier on the hit breakdown, e.g.
 * ``(42% + 42% + 42%×4) × (1 + 100%) → 504%``.
 */
export function formatComboMultiplier(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus' | 'factors'>,
): string {
  return displayText(comboMultiplierDisplay(combo))
}

/**
 * Build the 「满印记倍率」 expression. It reuses the hit breakdown, applies a
 * grade bonus in the same way, and appends flat conditional multiplier points
 * (for example 源千代's +50% ghost-hand condition) when they raise the total.
 */
export function formatFullComboMultiplier(combo: ComboDamageResult): string {
  return displayText(fullComboMultiplierDisplay(combo))
}

export function comboMultiplierLabel(hitCount: number): string {
  return hitCount > 0 ? `技能倍率（${hitCount} hit）` : '技能倍率'
}
