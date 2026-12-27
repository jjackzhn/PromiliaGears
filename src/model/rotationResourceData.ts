/**
 * Per-character exclusive resource classification (types A/B/C/D), recorded
 * from the 24-character rotation audit. This is descriptive data: the runtime
 * state machine only implements the subset documented in
 * `docs/reference/limitations.md`.
 */

import actionData from '../../public/data/actiondata.json'

export const PURSUIT_DEBUFF_NAME = actionData.pursuitDebuff.name
export const PURSUIT_DEBUFF_DESCRIPTION = actionData.pursuitDebuff.description

export interface RotationResourceClass {
  name: string
  /** A integer gauge/counter, B accumulating gauge, C state/form gate, D other. */
  type: 'A' | 'B' | 'C' | 'D'
  kind: string
  cap: number | null
  threshold: number | null
  durationSeconds: number | null
  /** Human-readable rule text; the shared 趁胜追击 enemy debuff uses one canonical description. */
  description?: string
}

export const ROTATION_RESOURCE_CLASSES =
  actionData.resourceClasses as unknown as Record<string, RotationResourceClass[]>
