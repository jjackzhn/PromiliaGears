/**
 * Exact per-level multipliers for rotation forms whose original skill data
 * has no dataset combo.  Values come from client damage-element tables;
 * see `_research/rotation-exact-form-multipliers.json` for provenance.
 */

import actionData from '../../public/data/actiondata.json'

export interface RotationExactFormCombo {
  baseId: string
  multipliers: number[]
  hitCount: number
  hitParts: { count: number; multipliers: number[] }[]
}

export const ROTATION_EXACT_FORM_COMBOS =
  actionData.exactFormCombos as unknown as Record<string, RotationExactFormCombo>
