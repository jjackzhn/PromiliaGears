/**
 * Actual per-stage multipliers used by the rotation timeline damage replay.
 * Generated from the 2026-12-26 actual-multiplier audit (segment-audit hit parts +
 * wiki-fresh damage groups + local client element level values).  Normal stages and
 * charge-stage heavy forms are not evenly split or scaled from Lv12 text values.
 */

import actionData from '../../public/data/actiondata.json'

export interface RotationActualStageHitPart {
  count: number
  multipliers: number[]
}

export interface RotationActualStage {
  multipliers: number[]
  hitCount: number
  /** Per-hit-part multipliers at Lv1..Lv12; sums over count × value to `multipliers`. */
  hitParts: RotationActualStageHitPart[]
}

export type RotationActualHeavyStage =
  | RotationActualStage
  | { datasetCombo: string }

export const ROTATION_ACTUAL_NORMAL = actionData.actualNormal as unknown as Record<
  string,
  RotationActualStage[]
>

export const ROTATION_ACTUAL_HEAVY_STAGES = actionData.actualHeavyStages as unknown as Record<
  string,
  RotationActualHeavyStage[]
>

/** Text-scaled fallback forms whose exact per-level multiplier data is not available. */
export interface RotationApproximateForm {
  baseId: string
  lv12: number
  hitCount: number
  name: string
  note?: string
}

export const ROTATION_APPROXIMATE_FORMS =
  actionData.approximateForms as unknown as Record<string, RotationApproximateForm>
