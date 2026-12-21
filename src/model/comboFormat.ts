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

type MultiplierShape = Pick<
  ComboDamageResult,
  'hitParts' | 'multiplier' | 'gradeBonus' | 'gradeBonusFlat' | 'gradeBonusFactor'
>

function additiveHitTokens(combo: MultiplierShape): ComboMultiplierToken[] {
  const tokens: ComboMultiplierToken[] = []
  combo.hitParts.forEach((part, index) => {
    if (index > 0) tokens.push({ text: ' + ' })
    tokens.push({ text: `${formatPercentNumber(part.value)}%` })
    if (part.count > 1) tokens.push({ text: `×${part.count}`, muted: true })
  })
  const factor = combo.gradeBonusFactor ?? 1
  const flat = combo.gradeBonusFlat ?? 0
  const additive = combo.gradeBonus ?? 0
  const proportional = additive - flat
  if (flat > 1e-9) {
    return [...tokens, { text: ` + ${formatPercentNumber(flat)}%` }]
  }
  if (proportional > 1e-9) {
    const base = combo.multiplier / factor - additive
    const bonusPercent = base > 0 ? (proportional / base) * 100 : 0
    if (base <= 0) return tokens
    return [
      { text: '(' },
      ...tokens,
      { text: `) × (1 + ${formatPercentNumber(bonusPercent)}%)` },
    ]
  }
  return tokens
}

function withGradeFactor(
  tokens: ComboMultiplierToken[],
  factor: number,
): ComboMultiplierToken[] {
  if (factor === 1) return tokens
  return [
    { text: '(' },
    ...tokens,
    { text: `) × (1 + ${formatPercentNumber((factor - 1) * 100)}%)` },
  ]
}

function displayText(display: ComboMultiplierDisplay): string {
  return `${display.tokens.map((token) => token.text).join('')} → ${display.total}`
}

/** Structured tooltip display for 「技能倍率」: tokens plus the total on the right. */
export function comboMultiplierDisplay(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus' | 'gradeBonusFlat' | 'gradeBonusFactor' | 'factors'>,
): ComboMultiplierDisplay {
  const total = `${formatPercentNumber(combo.factors.ratio)}%`
  if (combo.hitParts.length === 0) {
    return {
      tokens: [{ text: `${formatPercentNumber(combo.multiplier)}%` }],
      total,
    }
  }
  return { tokens: withGradeFactor(additiveHitTokens(combo), combo.gradeBonusFactor ?? 1), total }
}

/** Structured tooltip display for 「满印记倍率」. */
export function fullComboMultiplierDisplay(combo: ComboDamageResult): ComboMultiplierDisplay {
  const total = `${formatPercentNumber(combo.fullFactors.ratio)}%`
  if (combo.hitParts.length === 0) {
    return { tokens: [{ text: `${formatPercentNumber(combo.fullMultiplier)}%` }], total }
  }
  const factor = combo.gradeBonusFactor ?? 1
  let tokens = additiveHitTokens(combo)
  const conditionalBonus = (combo.fullMultiplier - combo.multiplier) / factor
  if (conditionalBonus > 1e-9) {
    tokens = [
      { text: '(' },
      ...tokens,
      { text: ')' },
      { text: ` + ${formatPercentNumber(conditionalBonus)}%` },
    ]
  }
  return { tokens: withGradeFactor(tokens, factor), total }
}

/**
 * Build the tooltip's 「技能倍率」 expression at the selected skill level.
 * A grade bonus is shown as a multiplier on the hit breakdown, e.g.
 * ``(42% + 42% + 42%×4) × (1 + 100%) → 504%``.
 */
export function formatComboMultiplier(
  combo: Pick<ComboDamageResult, 'hitParts' | 'multiplier' | 'gradeBonus' | 'gradeBonusFlat' | 'gradeBonusFactor' | 'factors'>,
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
