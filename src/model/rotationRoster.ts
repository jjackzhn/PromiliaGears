/**
 * Rotation timeline roster for all 24 characters in public/data/dataset.json.
 *
 * Generated from the roster base and damage-start / element-filtered keyframe
 * evidence.  All entries use the same schema; values are model configuration
 * derived from public action and skill data, not in-game frame measurements.
 */

export type RotationRosterActionKind = 'a' | 'z' | 'e' | 'r' | 'x' | 's'

export interface RotationRosterTimeStop {
  start: number
  frames: number
}

export interface RotationRosterActionDef {
  control: string
  duration: number
  lastHit: number
  ready: number
  switchSafe?: boolean
  /** `dodge` 口径下允许在此帧提前闪避，独立复制体继续完成剩余命中。 */
  dodgeCancelFrom?: number
  timeStops?: RotationRosterTimeStop[]
}

/** Auto-selection rule for a derived form, evaluated at the action's start. */
export interface RotationRosterFormCondition {
  /** Timed state id that must be active (see `RotationRosterStateDef`). */
  state?: string
  /** Previous same-slot action token: `a2` | `e` | `x` | `z:<formId>` ... */
  after?: string[]
}

/**
 * An action that changes into a different form while a state is active
 * (e.g. the enhanced heavy under 阴阳聚气).  `form` is exposed on the
 * normalized action and mapped to `comboId` by `prepareDamageCombos`.
 */
export interface RotationRosterFormDef {
  /** Form id, exposed as `RotationNormalizedAction.form`. */
  id: string
  /** Human-readable label used for normalized-action notes. */
  name: string
  /** Action kind this form replaces (the three forms in the current roster are `z`). */
  kind: 'a' | 'z'
  /** Dataset combo id mapped to this form (`null` when no combo exists). */
  comboId: string | null
  /** Per-stage timing; a bare `z` uses the last stage like the base heavy. */
  stages: RotationRosterActionDef[]
  /** Automatic selection rule. */
  when: RotationRosterFormCondition
  /** Timed state consumed when this form is used. */
  consumes?: string
  /** Next bare same-slot `a` plays this normal stage (109002 heavy-second -> 5). */
  nextNormalStage?: number
  /** The form does not reset the normal-attack chain (101008 enhanced heavy). */
  keepsChain?: boolean
  /** Form-specific cancel frames; falls back to the base action's cancels. */
  cancels?: Partial<Record<RotationRosterActionKind, number>>
  /** Provenance note (control ids / hit evidence). */
  evidence?: string
  /** Minimum selected hero grade required for this form. */
  minGrade?: number
}

/**
 * Timed state used by form triggers.  Durations come from the skill text
 * (seconds x 60), not from control events; anchors are model assumptions.
 */
export interface RotationRosterStateDef {
  id: string
  /** Action tokens that grant or refresh the state: `e` | `r` | `a5` | `z:<formId>`. */
  grants: string[]
  /** Duration in game frames (60 fps). */
  frames: number
  /** Grant anchor inside the granting action: `ready` (default), `lastHit`, `start`. */
  anchor?: 'ready' | 'lastHit' | 'start'
  /** Form ids that consume the state when used. */
  consumedBy?: string[]
}

/**
 * Optional special case for 星鸣技: casting `e` while `state` is active allows
 * one follow-up `e` within `windowSeconds`, ignoring the remaining cooldown.
 * `grantKinds` are the same-slot actions that apply/refresh the state.
 * Durations are in game frames (60 fps); grade >= 1 uses the second duration.
 */
export interface RotationRosterESecondCastRule {
  state: string
  grantKinds: RotationRosterActionKind[]
  durationSeconds: number
  grade1DurationSeconds?: number
  windowSeconds: number
}

/** Client `skillsub_logic` data for 星鸣技: cooldown seconds and charge count. */
export interface RotationRosterECooldownDef {
  seconds: number
  maxCharges: number
  initialCharges: number
  secondCast?: RotationRosterESecondCastRule
}

export interface RotationRosterCharacterData {
  id: string
  name: string
  normal: RotationRosterActionDef[]
  e: RotationRosterActionDef
  r: RotationRosterActionDef
  x: RotationRosterActionDef
  s: RotationRosterActionDef
  z: RotationRosterActionDef[]
  fastZ?: RotationRosterActionDef[]
  derivedZ?: RotationRosterActionDef
  entryX: boolean
  exitX: boolean
  dodgeKeepsCombo: boolean
  xCooldownSeconds: number
  /** 星鸣技 cooldown/charges (client `skillsub_logic` coolDown/coolDownCount*). */
  eCooldown: RotationRosterECooldownDef
  heavyFastAfterKinds: RotationRosterActionKind[]
  heavyFastAfterAStages: number[]
  /**
   * 重击连段：重击输入依次取这些段号并循环；未设置时 `z` 取最高档。
   * 例如 101003 的 `[1, 2]` 表示 `z` 只出 z1，`zz` 才依次 z1 → z2。
   */
  heavyChain?: number[]
  cancels: Record<string, Partial<Record<RotationRosterActionKind, number>>>
  /** State-transformed actions; when empty/undefined every action keeps its base form. */
  forms?: RotationRosterFormDef[]
  /** Timed states referenced by `forms[].when.state`. */
  states?: RotationRosterStateDef[]
}

import actionData from '../../public/data/actiondata.json'

export const ROTATION_ROSTER_DATA = actionData.roster as unknown as Record<
  string,
  RotationRosterCharacterData
>
