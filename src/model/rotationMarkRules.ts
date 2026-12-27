/**
 * Rotation-local mark gain rules for characters without a bespoke simulator
 * in `rotationCombat.ts`.
 *
 * Only unconditional or grade-gated gains on directly executable actions are
 * modelled here. State-gated, optional and multi-form mechanics remain
 * documented limitations.
 */
export interface RotationMarkGainRule {
  /** `a5`/`z2` match a numbered stage; `e`/`r`/`x`/`z` match the action kind. */
  action: string
  gain: Record<string, number>
  minGrade?: number
}

export const ROTATION_MARK_GAINS: Record<string, RotationMarkGainRule[]> = {
  '101003': [
    { action: 'e', gain: { 火: 1 } },
    { action: 'r', gain: { 火: 3 } },
    { action: 'x', gain: { 火: 1 } },
  ],
  '101007': [
    { action: 'e', gain: { 地: 1 } },
    { action: 'r', gain: { 地: 3 } },
    { action: 'x', gain: { 地: 1 } },
    { action: 'r', gain: { 地: 1 }, minGrade: 6 },
  ],
  '101008': [
    { action: 'e', gain: { 地: 1 } },
    { action: 'r', gain: { 地: 1 } },
    { action: 'x', gain: { 地: 1 } },
  ],
  '101010': [
    { action: 'a5', gain: { 风: 1 } },
    { action: 'x', gain: { 风: 1 }, minGrade: 2 },
    { action: 'r', gain: { 光: 1 }, minGrade: 4 },
  ],
  '101014': [
    { action: 'e', gain: { 冰: 1 } },
    { action: 'e', gain: { 冰: 1 }, minGrade: 4 },
    { action: 'r', gain: { 暗: 2 } },
    { action: 'x', gain: { 冰: 1 } },
  ],
  '102001': [
    { action: 'e', gain: { 风: 1 } },
    { action: 'r', gain: { 风: 3 } },
  ],
  '103002': [{ action: 'z', gain: { 火: 1 } }],
  '107001': [
    { action: 'x', gain: { 木: 1 } },
    { action: 'e', gain: { 风: 1 }, minGrade: 1 },
    { action: 'r', gain: { 木: 1 }, minGrade: 4 },
  ],
  '107002': [
    { action: 'e', gain: { 风: 1 } },
    { action: 'r', gain: { 木: 1, 风: 1 } },
  ],
  '107003': [{ action: 'e', gain: { 水: 2 } }],
  '108001': [
    { action: 'e', gain: { 火: 1 } },
    { action: 'e', gain: { 风: 1 }, minGrade: 2 },
    { action: 'x', gain: { 火: 1 } },
  ],
  '108003': [
    { action: 'e', gain: { 雷: 1 } },
    { action: 'r', gain: { 雷: 3 } },
    { action: 'x', gain: { 雷: 1 } },
  ],
  '108005': [
    { action: 'e', gain: { 地: 1 } },
    { action: 'r', gain: { 地: 1 } },
  ],
  '109001': [{ action: 'a5', gain: { 雷: 1 } }],
  '109002': [{ action: 'r', gain: { 光: 1 } }],
  '111001': [{ action: 'e', gain: { 风: 2 } }],
  '112001': [{ action: 'e', gain: { 雷: 1, 暗: 1 } }],
  '112002': [{ action: 'e', gain: { 光: 1 } }],
  '199008': [
    { action: 'e', gain: { 光: 1 } },
    { action: 'r', gain: { 光: 2, 木: 1 } },
    { action: 'x', gain: { 光: 1 } },
  ],
}

export interface RotationMarkSpendRule {
  action: string
  elements: string[]
  maxPerElement: number
  /** `single`: first affordable element; `each`: every affordable element;
   * `fixed-or`: one element only when it holds the full `maxPerElement`. */
  mode: 'single' | 'each' | 'fixed-or'
  overload: 'per-mark' | 'per-element' | 'none'
  minGrade?: number
}

/**
 * Optional spends are evaluated greedily (spend as much as the rule allows).
 * State-gated spends (shields, 璀璨, derived-heavy forms) are intentionally
 * omitted; see `docs/reference/limitations.md`.
 */
export const ROTATION_MARK_SPENDS: Record<string, RotationMarkSpendRule[]> = {
  '101010': [
    { action: 'e', elements: ['光'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
    { action: 'r', elements: ['风', '光'], maxPerElement: 3, mode: 'each', overload: 'per-mark' },
    { action: 'x', elements: ['风'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
  ],
  '103002': [
    { action: 'e', elements: ['火'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
    { action: 'r', elements: ['雷', '火'], maxPerElement: 1, mode: 'each', overload: 'per-mark' },
    { action: 'x', elements: ['雷'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
  ],
  '107001': [
    { action: 'e', elements: ['木'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
    { action: 'r', elements: ['风', '木'], maxPerElement: 2, mode: 'each', overload: 'per-element' },
  ],
  '107002': [
    { action: 'r', elements: ['木', '风'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
  ],
  '107003': [
    { action: 'r', elements: ['水', '木'], maxPerElement: 2, mode: 'single', overload: 'per-element' },
  ],
  '108001': [
    { action: 'a5', elements: ['火'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
    { action: 'r', elements: ['火', '风'], maxPerElement: 2, mode: 'each', overload: 'per-element' },
  ],
  '109001': [
    { action: 'e', elements: ['雷'], maxPerElement: 1, mode: 'single', overload: 'per-mark' },
    { action: 'r', elements: ['雷', '风'], maxPerElement: 2, mode: 'each', overload: 'per-element' },
  ],
  '111001': [
    { action: 'r', elements: ['风', '雷'], maxPerElement: 2, mode: 'fixed-or', overload: 'per-element' },
  ],
  '112002': [
    { action: 'r', elements: ['光', '地'], maxPerElement: 1, mode: 'single', overload: 'none' },
  ],
}

/** Elements tracked for generic characters so unchanged marks stay visible. */
export function rotationMarkElements(characterId: string): string[] {
  const elements = new Set<string>()
  for (const rule of ROTATION_MARK_GAINS[characterId] ?? []) {
    for (const element of Object.keys(rule.gain)) elements.add(element)
  }
  for (const rule of ROTATION_MARK_SPENDS[characterId] ?? []) {
    for (const element of rule.elements) elements.add(element)
  }
  return [...elements]
}
