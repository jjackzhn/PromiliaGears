/**
 * Combat rotation (action timeline) model for every character in the public
 * dataset.  Per-character action tables live in `rotationRoster.ts` and are
 * generated into `public/data/actiondata.json` from client action data; every
 * character uses the same model schema.
 *
 * Frame numbers come from the client `skill_control_*` dumps:
 *   - `duration` = frameCountDict[0] (60 fps), the full animation length
 *   - `lastHit` = the latest damage-element frame in that control; actions
 *     whose damage is delivered by bullets / summons have no keyframe hit and
 *     fall back to the all-actions-allowed point (never later than duration)
 *   - `ready` = the first frame at/after the last hit where the EventBridge
 *     allow flags permit every rotation action (attack, heavy, e, r, dodge),
 *     i.e. the recovery-animation point where the next action may start even
 *     without an explicit cancellation.  All three timeline modes use this
 *     effective action length; actions without such a point fall back to the
 *     full animation duration.
 *
 * The parser only accepts the compact notation documented in the README.
 */

import actionData from '../../public/data/actiondata.json'

import {
  ROTATION_ROSTER_DATA,
  type RotationRosterActionDef as ActionDef,
  type RotationRosterCharacterData as CharacterRotationData,
  type RotationRosterFormDef as RotationFormDef,
  type RotationRosterTimeStop as RotationTimeStop,
} from './rotationRoster'

export type RotationTimelineMode = 'full' | 'interrupt' | 'dodge'
export type RotationActionKind = 'a' | 'z' | 'e' | 'r' | 'x' | 's'
type RawActionKind = RotationActionKind | 'q'

export type { RotationRosterTimeStop as RotationTimeStop } from './rotationRoster'

/** Marks a stance-break point in the expression; the break window is 11s. */
export const ROTATION_BREAK_WINDOW_SECONDS = actionData.constants.breakWindowSeconds
export const ROTATION_BREAK_WINDOW_FRAMES = ROTATION_BREAK_WINDOW_SECONDS * 60
/**
 * Client `BattleConfigData.switchStateTime = 400` (ms), converted to 60 fps.
 * Switching again before this many frames have elapsed is rejected.
 */
export const ROTATION_SWITCH_COOLDOWN_FRAMES = actionData.constants.switchCooldownFrames
/**
 * Client dodge `skillsub_logic`: coolDownCount=3, coolDown=1000ms,
 * coolDownHint=1200ms.  Up to three dodges can be used in a burst; once the
 * third is spent, a 1000ms cooldown starts.  If the next cast is more than
 * 1200ms after the burst's first cast, the burst counter resets instead.
 */
export const ROTATION_DODGE_MAX_CHARGES = actionData.constants.dodgeMaxCharges
export const ROTATION_DODGE_COOLDOWN_FRAMES = actionData.constants.dodgeCooldownFrames
export const ROTATION_DODGE_CHAIN_FRAMES = actionData.constants.dodgeChainFrames

const ROTATION_DATA: Record<string, CharacterRotationData> = ROTATION_ROSTER_DATA

export const ROTATION_SUPPORTED_IDS = Object.keys(ROTATION_DATA)
export const ROTATION_FPS = 60

type RawAtom =
  | { type: 'switch'; slot: number; pos: number }
  | { type: 'break'; pos: number }
  | { type: 'action'; kind: RawActionKind; digit?: number; pos: number; text: string }

function fail(message: string): never {
  throw new Error(message)
}

function parseAtoms(notation: string, partySize: number): RawAtom[] {
  const atoms: RawAtom[] = []
  const text = notation.replace(/\s+/g, '')
  if (!text) fail('循环为空：请输入如 e|3ez|2eara|1raaaeszaaa 的循环')
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const lower = ch.toLowerCase()
    const pos = i + 1
    if (lower === '|') {
      i += 1
      if (i >= text.length || !/[0-9]/.test(text[i])) {
        fail(`第 ${pos} 位：| 后必须紧跟单个数字（如 |2）`)
      }
      let digits = ''
      while (i < text.length && /[0-9]/.test(text[i])) {
        digits += text[i]
        i += 1
      }
      if (digits.length !== 1) fail(`第 ${pos} 位：| 后只能接单个数字`)
      const slot = Number(digits) - 1
      if (slot < 0 || slot >= partySize) {
        fail(`第 ${pos} 位：|${digits} 超出编队（当前 ${partySize} 人）`)
      }
      atoms.push({ type: 'switch', slot, pos })
      continue
    }
    if (ch === '^') {
      atoms.push({ type: 'break', pos })
      i += 1
      continue
    }
    if (!['a', 'z', 'e', 'q', 'r', 'x', 's'].includes(lower)) {
      fail(`第 ${pos} 位：无法识别的字符「${ch}」`)
    }
    i += 1
    let digits = ''
    while (i < text.length && /[0-9]/.test(text[i])) {
      digits += text[i]
      i += 1
    }
    if (digits.length > 1) fail(`第 ${pos} 位：${lower} 后只能接单个数字`)
    if (digits && lower !== 'a' && lower !== 'z') {
      fail(`第 ${pos} 位：${ch} 不接受段数数字`)
    }
    const digit = digits ? Number(digits) : undefined
    if (digit === 0) fail(`第 ${pos} 位：${lower} 的段数从 1 开始`)
    atoms.push({
      type: 'action',
      kind: lower as RawActionKind,
      digit,
      pos,
      text: ch + digits,
    })
  }
  return atoms
}

export interface RotationNormalizedAction {
  charId: string
  charName: string
  slotIndex: number
  kind: RotationActionKind
  stage?: number
  display: string
  autoX: boolean
  derived: boolean
  /** The next heavy after e / r / a5 / a3 was in the accelerated-charge state. */
  fastHeavy?: boolean
  /** Derived form selected from the action sequence (undefined = base form). */
  form?: string
  control: string
  /** Full animation frame count from the client table. */
  duration: number
  /** Effective action length: first frame where every rotation action is allowed. */
  ready: number
  lastHit: number
  switchSafe: boolean
  /** 源千代重击/星鸣技：此帧起闪避取消主技能后，独立技能复制体仍会打出剩余伤害。 */
  dodgeCancelFrom?: number
  /** Relative wall-frame windows where localTimeScale is frozen by CullEntityTimeScale. */
  timeStops?: RotationTimeStop[]
  notes: string[]
  cancels: Partial<Record<RotationActionKind, number>>
}

export interface NormalizedRotation {
  party: string[]
  normalized: string
  actions: RotationNormalizedAction[]
  notes: string[]
  /** Boundary indexes: k means the `^` marker follows the first k actions. */
  breaks: number[]
  /** Boundary indexes: k means a character switch follows the first k actions. */
  switches: number[]
}

function actionDefFor(
  data: CharacterRotationData,
  token: { kind: RotationActionKind; stage?: number; derived?: boolean },
  fastHeavy: boolean,
): ActionDef {
  if (token.kind === 'a') {
    return data.normal[(token.stage ?? 1) - 1]
  }
  if (token.kind === 'z') {
    if (token.derived && data.derivedZ) return data.derivedZ
    const list = fastHeavy && data.fastZ ? data.fastZ : data.z
    return list[(token.stage ?? list.length) - 1]
  }
  return data[token.kind]
}

function canonicalCancelKey(kind: RotationActionKind, stage?: number): string {
  return kind === 'a' ? `a${stage ?? 1}` : kind
}

/** Token used to match `forms[].when.after` and `states[].grants`. */
function actionToken(
  kind: RotationActionKind,
  stage: number | undefined,
  formId: string | undefined,
): string {
  if (formId) return `${kind}:${formId}`
  return kind === 'a' || kind === 'z' ? `${kind}${stage ?? 1}` : kind
}

/** Frames of `def` frozen by its own time stops inside [0, frame). */
function pausedWithin(def: ActionDef, frame: number): number {
  let paused = 0
  for (const stop of def.timeStops ?? []) {
    const from = Math.max(0, stop.start)
    const to = Math.min(frame, stop.start + stop.frames)
    if (to > from) paused += to - from
  }
  return paused
}

/** Game-clock offset of `frame` inside one action (time stops excluded). */
function gameOffsetWithin(def: ActionDef, frame: number): number {
  return frame - pausedWithin(def, frame)
}

interface FormRuntimeState {
  /** Game-frame clock (time-stop aware) at the current sequence position. */
  gameFrame: number
  /** Active timed states: state id -> [from, until) in game frames. */
  states: Map<string, { from: number; until: number }>
  /** Previous same-slot action token; reset on switch. */
  previous: string | null
  /** Next bare `a` is forced to this normal stage (109002 heavy-second -> a5). */
  shortcutStage: number | null
  /** Form name shown when explaining the forced normal stage. */
  shortcutFormName: string | null
}

function selectRotationForm(
  data: CharacterRotationData,
  kind: 'a' | 'z',
  runtime: FormRuntimeState,
  grade = 0,
): RotationFormDef | undefined {
  for (const form of data.forms ?? []) {
    if (form.kind !== kind) continue
    if (form.minGrade !== undefined && grade < form.minGrade) continue
    const { state, after } = form.when
    if (state) {
      const window = runtime.states.get(state)
      if (!window || runtime.gameFrame < window.from || runtime.gameFrame >= window.until) {
        continue
      }
    }
    if (after && !after.includes(runtime.previous ?? '')) continue
    return form
  }
  return undefined
}

type CooldownAction = Pick<
  RotationNormalizedAction,
  'kind' | 'slotIndex' | 'display' | 'ready' | 'switchSafe' | 'charId'
>

function switchFrameAt(
  actions: CooldownAction[],
  starts: number[],
  boundary: number,
): number {
  if (boundary < actions.length) return starts[boundary]
  const last = actions.length - 1
  // A trailing switch happens as soon as the last action allows it: a
  // switch-safe action can be left at its start, otherwise its effective
  // end is the earliest switch point.
  return actions[last].switchSafe ? starts[last] : starts[last] + actions[last].ready
}

/**
 * Validate the global switch CD, each character's dodge charge/cooldown, and
 * each character's 星鸣技 cooldown/charges at the actual action start frames
 * of one timeline layout. 星鸣技 cooldown uses wall/global time (`starts`),
 * while the 枫糖 喵喵连击 state and its second-cast window use game time
 * (`gameStarts`, time-stop aware).
 */
function validateTimelineCooldowns(
  actions: CooldownAction[],
  starts: number[],
  switches: number[],
  gameStarts: number[] = starts,
  grades: number[] = [],
): void {
  let lastSwitch: number | null = null
  for (let index = 0; index < switches.length; index += 1) {
    const at = switchFrameAt(actions, starts, switches[index])
    if (lastSwitch !== null && at - lastSwitch < ROTATION_SWITCH_COOLDOWN_FRAMES) {
      fail(
        `第 ${index + 1} 次切换冷却中：至少间隔 ${ROTATION_SWITCH_COOLDOWN_FRAMES} 帧，` +
          `当前仅 ${at - lastSwitch} 帧（还差 ${ROTATION_SWITCH_COOLDOWN_FRAMES - (at - lastSwitch)} 帧）`,
      )
    }
    lastSwitch = at
  }
  const dodge = new Map<
    number,
    { charges: number; lastResetAt: number; coolUntil: number }
  >()
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    if (action.kind !== 's') continue
    const state = dodge.get(action.slotIndex) ?? {
      charges: ROTATION_DODGE_MAX_CHARGES,
      lastResetAt: Number.NEGATIVE_INFINITY,
      coolUntil: Number.NEGATIVE_INFINITY,
    }
    const at = starts[index]
    if (at < state.coolUntil) {
      fail(
        `第 ${index + 1} 个动作（${action.display}）闪避冷却中：还需 ` +
          `${state.coolUntil - at} 帧（${ROTATION_DODGE_COOLDOWN_FRAMES} 帧冷却，` +
          `连续最多 ${ROTATION_DODGE_MAX_CHARGES} 次）`,
      )
    }
    if (Number.isFinite(state.coolUntil) && at >= state.coolUntil) {
      state.charges = ROTATION_DODGE_MAX_CHARGES
      state.coolUntil = Number.NEGATIVE_INFINITY
      state.lastResetAt = at - ROTATION_DODGE_CHAIN_FRAMES - 1
    }
    if (at - state.lastResetAt > ROTATION_DODGE_CHAIN_FRAMES) {
      state.charges = ROTATION_DODGE_MAX_CHARGES - 1
      state.lastResetAt = at
    } else {
      state.charges -= 1
      if (state.charges <= 0) {
        state.charges = 0
        state.coolUntil = at + ROTATION_DODGE_COOLDOWN_FRAMES
      }
    }
    dodge.set(action.slotIndex, state)
  }

  // 星鸣技 cooldown / charges.  Data comes from the client skill table
  // (eCooldown: coolDown, coolDownCount, coolDownCountDefault); the only
  // state-gated second cast is 枫糖's 喵喵连击.
  const eStates = new Map<
    number,
    {
      charges: number
      nextChargeAt: number | null
      secondUntil: number
      stateUntil: number
    }
  >()
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    const rule = ROTATION_DATA[action.charId]?.eCooldown
    if (!rule) continue
    const grantsSecondCastState = rule.secondCast?.grantKinds.includes(action.kind) ?? false
    if (action.kind !== 'e' && !grantsSecondCastState) continue
    const at = starts[index]
    const gameAt = gameStarts[index] ?? at
    let state = eStates.get(action.slotIndex)
    if (!state) {
      state = {
        charges: rule.initialCharges,
        nextChargeAt: null,
        secondUntil: Number.NEGATIVE_INFINITY,
        stateUntil: Number.NEGATIVE_INFINITY,
      }
      eStates.set(action.slotIndex, state)
    }
    if (action.kind === 'e') {
      const cooldownFrames = rule.seconds * ROTATION_FPS
      if (state.nextChargeAt !== null && at >= state.nextChargeAt) {
        let refillAt = state.nextChargeAt
        while (state.charges < rule.maxCharges && at >= refillAt) {
          state.charges += 1
          refillAt += cooldownFrames
        }
        state.nextChargeAt = state.charges >= rule.maxCharges ? null : refillAt
      }
      const secondCastActive =
        rule.secondCast !== undefined &&
        state.charges <= 0 &&
        gameAt <= state.secondUntil
      if (state.charges <= 0 && !secondCastActive) {
        const remaining = Math.max(0, Math.ceil((state.nextChargeAt ?? at) - at))
        const chargeText =
          rule.maxCharges > 1 ? `，充能 ${state.charges}/${rule.maxCharges}` : ''
        fail(
          `第 ${index + 1} 个动作（${action.display}）${ROTATION_DATA[action.charId]?.name ?? action.charId}星鸣技冷却中：` +
            `还需 ${remaining} 帧（基础冷却 ${rule.seconds} 秒${chargeText}）`,
        )
      }
      if (secondCastActive) {
        state.secondUntil = Number.NEGATIVE_INFINITY
        state.nextChargeAt = at + cooldownFrames
      } else {
        state.charges -= 1
        if (state.nextChargeAt === null) state.nextChargeAt = at + cooldownFrames
        if (rule.secondCast) {
          state.secondUntil =
            state.stateUntil > gameAt
              ? gameAt + rule.secondCast.windowSeconds * ROTATION_FPS
              : Number.NEGATIVE_INFINITY
        }
      }
    }
    if (grantsSecondCastState && rule.secondCast) {
      const grade = grades[action.slotIndex] ?? 0
      const seconds =
        grade >= 1 && rule.secondCast.grade1DurationSeconds !== undefined
          ? rule.secondCast.grade1DurationSeconds
          : rule.secondCast.durationSeconds
      state.stateUntil = Math.max(
        state.stateUntil,
        gameAt + seconds * ROTATION_FPS,
      )
    }
  }
}

export function normalizeRotation(
  party: string[],
  notation: string,
  grades: number[] = [],
): NormalizedRotation {
  if (party.length < 1 || party.length > 3) {
    fail('循环排轴需要 1–3 名角色')
  }
  for (const id of party) {
    if (!ROTATION_DATA[id]) {
      fail(`循环排轴暂不支持该角色（${id}）`)
    }
  }
  if (new Set(party).size !== party.length) {
    fail('循环排轴暂不支持编队中重复出现同一角色')
  }
  const atoms = parseAtoms(notation, party.length)
  const actions: RotationNormalizedAction[] = []
  let current = 0
  let timeFrames = 0
  let chain = 0
  /** Position in the character's chained-heavy sequence (see RosterCharacterData.heavyChain). */
  let heavyChainPosition = 0
  let lastKind: RotationActionKind | null = null
  let lastWasX = false
  /** Per-character heavy speed-up state; dodge does not clear it. */
  const fastHeavy = new Map<string, boolean>(party.map((id) => [id, false]))
  const xReady = party.map(() => 0)
  const breaks: number[] = []
  const switches: number[] = []
  /** Full-mode start frame of each normalized action (used for switch-safe overlap). */
  const actionStarts: number[] = []
  /** Game-clock start frame of each normalized action (switch-safe rewinds too). */
  const actionGameStarts: number[] = []
  /** Runtime for state-timed and adjacency-triggered derived forms. */
  const formRuntime: FormRuntimeState = {
    gameFrame: 0,
    states: new Map(),
    previous: null,
  shortcutStage: null,
  shortcutFormName: null,
  }

  const append = (
    kind: RotationActionKind,
    options: {
      stage?: number
      derived?: boolean
      form?: RotationFormDef
      autoX?: boolean
      notes?: string[]
      display?: string
    } = {},
  ) => {
    const data = ROTATION_DATA[party[current]]
    const form = options.form
    const fastHeavyActive = kind === 'z' && (fastHeavy.get(data.id) ?? false)
    const def = form
      ? form.stages[(options.stage ?? form.stages.length) - 1]
      : actionDefFor(data, { kind, stage: options.stage, derived: options.derived }, fastHeavyActive)
    const display =
      options.display ??
      (kind === 'a' || (kind === 'z' && options.stage !== undefined)
        ? `${kind}${options.stage ?? options.stage}`
        : kind)
    const action: RotationNormalizedAction = {
      charId: data.id,
      charName: data.name,
      slotIndex: current,
      kind,
      stage: options.stage,
      display,
      autoX: Boolean(options.autoX),
      derived: Boolean(options.derived),
      control: def.control,
      duration: def.duration,
      ready: def.ready,
      lastHit: def.lastHit,
      switchSafe: Boolean(def.switchSafe),
      dodgeCancelFrom: def.dodgeCancelFrom,
      timeStops: def.timeStops,
      notes: options.notes ?? [],
      cancels: form?.cancels ?? data.cancels[canonicalCancelKey(kind, options.stage)] ?? {},
    }
    if (form) action.form = form.id
    if (fastHeavyActive) action.fastHeavy = true
    const startedAt = timeFrames
    const startedGame = formRuntime.gameFrame
    actions.push(action)
    actionStarts.push(startedAt)
    actionGameStarts.push(startedGame)
    timeFrames += def.ready
    formRuntime.gameFrame += def.ready - pausedWithin(def, def.ready)
    // Timed states (durations from skill text): grant/refresh at the anchor,
    // consume when a form that requires it is used.
    const token = actionToken(kind, options.stage, form?.id)
    for (const state of data.states ?? []) {
      if (!state.grants.includes(token)) continue
      const anchorFrame =
        state.anchor === 'lastHit' ? def.lastHit : state.anchor === 'start' ? 0 : def.ready
      const from = startedGame + gameOffsetWithin(def, anchorFrame)
      formRuntime.states.set(state.id, { from, until: from + state.frames })
    }
    if (form?.consumes) formRuntime.states.delete(form.consumes)
    for (const state of data.states ?? []) {
      if (state.consumedBy?.includes(form?.id ?? '')) formRuntime.states.delete(state.id)
    }
    formRuntime.previous = token
    formRuntime.shortcutStage = form?.nextNormalStage ?? null
    formRuntime.shortcutFormName = form?.nextNormalStage ? form.name : null
    if (kind === 'a') {
      chain = options.stage ?? 1
    } else if (kind === 's' && data.dodgeKeepsCombo) {
      // Minamoto Chiyo's dodge keeps the current normal-attack stage.
    } else if (form?.keepsChain) {
      // Enhanced heavy (佩佩) does not reset the normal-attack stage count.
    } else {
      // 源千代: at G1 an e hit makes the following normal start at a3; at G2
      // a full two-stage heavy does the same; at G6 so does r.  These are
      // grade-gated chain starts from the character's grade text, not extra
      // free-form inputs.
      const grade = grades[current] ?? 0
      const fullHeavy = kind === 'z' && (options.stage ?? 0) === data.z.length
      chain =
        data.id === '104001' &&
        ((kind === 'e' && grade >= 1) ||
          (kind === 'r' && grade >= 6) ||
          (fullHeavy && grade >= 2))
          ? 2
          : 0
    }
    if (kind === 'x') {
      // Cooldown starts when the skill is cast (at the action's start).
      xReady[current] = startedAt + data.xCooldownSeconds * ROTATION_FPS
      lastWasX = true
    } else {
      lastWasX = false
    }
    if (kind !== 's') {
      fastHeavy.set(
        data.id,
        data.heavyFastAfterKinds.includes(kind) ||
          (kind === 'a' && data.heavyFastAfterAStages.includes(options.stage ?? 0)),
      )
    }
    // An x breaks the immediate e/r → a shortcut; it is not an attack chain.
    lastKind = kind === 'x' ? null : kind
    return action
  }

  for (let ai = 0; ai < atoms.length; ai += 1) {
    const atom = atoms[ai]
    if (atom.type === 'break') {
      breaks.push(actions.length)
      continue
    }
    if (atom.type === 'switch') {
      if (atom.slot === current) {
        fail(`第 ${atom.pos} 位：当前已在第 ${atom.slot + 1} 位角色`)
      }
      // If the previous action is marked "切换主控角色时不打断该技能施放",
      // the switch happens immediately and overlaps the remaining skill
      // animation (it continues in the background). Rewind the nominal clock
      // used for auto-x CD checks; layoutMode applies the same overlap.
      const previousAction = actions[actions.length - 1]
      if (previousAction?.switchSafe) {
        timeFrames = actionStarts[actions.length - 1]
        formRuntime.gameFrame = actionGameStarts[actions.length - 1]
      }
      // The switch boundary points at the first action that begins at/after
      // the switch (which can be an auto exit/entry x).  Recording it before
      // the auto exit x lets the layout start that x (and everything after
      // the switch) at the switch-safe action's startFrame.
      switches.push(actions.length)
      const leaving = ROTATION_DATA[party[current]]
      // 离场式星携技：在角色切入下一人之前插入（如 x|2）。
      if (leaving.exitX && !lastWasX && xReady[current] <= timeFrames) {
        append('x', { autoX: true, notes: ['自动星携技（离场式，切换前）'] })
      }
      current = atom.slot
      chain = 0
      heavyChainPosition = 0
      lastKind = null
      lastWasX = false
      formRuntime.previous = null
      formRuntime.shortcutStage = null
      formRuntime.shortcutFormName = null
      // 入场式星携技：在角色切入之后插入（如 |2x）。
      const entering = ROTATION_DATA[party[current]]
      const nextAtom = atoms[ai + 1]
      const explicitX = nextAtom?.type === 'action' && nextAtom.kind === 'x'
      if (entering.entryX && !explicitX && xReady[current] <= timeFrames) {
        append('x', { autoX: true, notes: ['自动星携技（入场式，切换后）'] })
      }
      continue
    }
    const data = ROTATION_DATA[party[current]]
    if (atom.kind === 'q') {
      fail(`第 ${atom.pos} 位：${data.name}没有奇波特技`)
    }
    if (atom.kind !== 'z') heavyChainPosition = 0
    if (atom.kind === 'a') {
      // 诺诺：星鸣技/星决技后按普攻键由机制转化为最大蓄力重击 z。
      if (data.derivedZ && (lastKind === 'e' || lastKind === 'r')) {
        const maxStage = data.z.length
        if (atom.digit !== undefined && atom.digit !== maxStage) {
          fail(
            `第 ${atom.pos} 位：${data.name}的星鸣/星决技后按普攻键只能转化为 z（z${maxStage}），无法打出 a${atom.digit}`,
          )
        }
        append('z', {
          stage: maxStage,
          derived: true,
          display: 'z',
          notes: [`a→z（${lastKind === 'e' ? '星鸣技' : '星决技'}后由机制转化的最大蓄力重击）`],
        })
        continue
      }
      if (formRuntime.shortcutStage !== null) {
        const stage = formRuntime.shortcutStage
        const shortcutForm = formRuntime.shortcutFormName ?? '重击'
        if (atom.digit !== undefined && atom.digit !== stage) {
          fail(
            `第 ${atom.pos} 位：${data.name}的${shortcutForm}后只能直接接 a${stage}，无法打出 a${atom.digit}`,
          )
        }
        append('a', { stage, display: `a${stage}`, notes: [`${shortcutForm}后直接接 a${stage}`] })
        formRuntime.shortcutStage = null
        formRuntime.shortcutFormName = null
        continue
      }
      // Normal-attack derived forms (e.g. 199001/199002 thrust after their
      // derived heavy). They replace the next normal stage and may force a
      // later chain start via shortcutStage (thrust -> a3).
      const normalForm = selectRotationForm(data, 'a', formRuntime, grades[current] ?? 0)
      if (normalForm) {
        const maxStage = normalForm.stages.length
        const stage = atom.digit ?? maxStage
        if (stage < 1 || stage > maxStage) {
          fail(
            `第 ${atom.pos} 位：${data.name}的${normalForm.name}只有 ${maxStage} 段，无法打出 a${atom.digit}`,
          )
        }
        append('a', {
          stage,
          form: normalForm,
          display: atom.digit === undefined ? 'a' : `a${stage}`,
          notes: [normalForm.name],
        })
        continue
      }
      const nextStage = chain >= data.normal.length ? 1 : chain + 1
      if (atom.digit !== undefined) {
        if (atom.digit < 1 || atom.digit > data.normal.length) {
          fail(`第 ${atom.pos} 位：${data.name}没有 a${atom.digit}（普攻共 ${data.normal.length} 段）`)
        }
        if (atom.digit !== nextStage) {
          fail(
            `第 ${atom.pos} 位：${data.name}当前只能打出 a${nextStage}，无法打出 a${atom.digit}`,
          )
        }
      }
      const stage = atom.digit ?? nextStage
      append('a', { stage, display: `a${stage}` })
      continue
    }
    if (atom.kind === 'z') {
      const form = selectRotationForm(data, 'z', formRuntime, grades[current] ?? 0)
      const maxStage = form ? form.stages.length : data.z.length
      if (data.heavyChain && !form) {
        const expected = data.heavyChain[heavyChainPosition % data.heavyChain.length] ?? 1
        if (atom.digit !== undefined && atom.digit !== expected) {
          fail(
            `第 ${atom.pos} 位：${data.name}当前只能打出 z${expected}，无法打出 z${atom.digit}`,
          )
        }
        append('z', {
          stage: expected,
          display: atom.digit === undefined ? 'z' : `z${expected}`,
          notes: heavyChainPosition > 0 ? ['重击连段'] : [],
        })
        heavyChainPosition = (heavyChainPosition + 1) % data.heavyChain.length
        continue
      }
      const stage = atom.digit ?? maxStage
      if (stage < 1 || stage > maxStage) {
        fail(
          `第 ${atom.pos} 位：${data.name}没有 z${stage}（${form ? '当前形态共' : '重击共'} ${maxStage} 段）`,
        )
      }
      append('z', {
        stage,
        form,
        display: atom.digit === undefined ? 'z' : `z${stage}`,
        notes: form
          ? [form.name]
          : fastHeavy.get(data.id)
            ? ['快速蓄力重击']
            : [],
      })
      continue
    }
    if (atom.digit !== undefined) {
      fail(`第 ${atom.pos} 位：${atom.kind} 不接受段数数字`)
    }
    append(atom.kind, { display: atom.kind })
  }
  if (!actions.length) fail('循环中没有可执行的动作')
  validateTimelineCooldowns(actions, actionStarts, switches, actionGameStarts, grades)

  const parts: string[] = []
  let displaySlot = 0
  let nextBreak = 0
  const pushBreaks = (boundary: number) => {
    while (nextBreak < breaks.length && breaks[nextBreak] === boundary) {
      parts.push('^')
      nextBreak += 1
    }
  }
  for (let index = 0; index < actions.length; index += 1) {
    pushBreaks(index)
    const action = actions[index]
    if (action.slotIndex !== displaySlot) {
      parts.push(`|${action.slotIndex + 1}`)
      displaySlot = action.slotIndex
    }
    parts.push(action.display)
  }
  // A trailing switch with no following action is still part of the input.
  const lastAtom = atoms[atoms.length - 1]
  if (lastAtom?.type === 'switch' && lastAtom.slot !== displaySlot) {
    parts.push(`|${lastAtom.slot + 1}`)
  }
  while (nextBreak < breaks.length) {
    parts.push('^')
    nextBreak += 1
  }
  const notes = actions.flatMap((action, index) =>
    action.notes.map((note) => `${index + 1}. ${action.charName} ${action.display}：${note}`),
  )
  return {
    party: [...party],
    normalized: parts.join(' '),
    actions,
    notes,
    breaks,
    switches,
  }
}

export interface RotationTimedAction extends RotationNormalizedAction {
  startFrame: number
  endFrame: number
  startSeconds: number
  endSeconds: number
  lastHitFrame: number
  lastHitSeconds: number
  cancelled: boolean
  savedFrames: number
}

export interface RotationModeResult {
  mode: RotationTimelineMode
  actions: RotationTimedAction[]
  totalFrames: number
  totalSeconds: number
  /** Wall-frame spans where localTime is frozen (CullEntityTimeScale, curve=0). */
  timeStopWindows: Array<{ startFrame: number; endFrame: number }>
  /** Indexed by wall frame boundary 0..totalFrames; counts non-frozen frames elapsed. */
  gameTimeAt: number[]
  /** totalFrames minus paused frames: the game-clock (buff/break) duration. */
  gameFrames: number
  gameSeconds: number
  pausedFrames: number
  breakStarts: number[]
  breakWindows: Array<{ startFrame: number; endFrame: number }>
}

export interface RotationTimelineResult {
  normalized: string
  notes: string[]
  breaks: number[]
  switches: number[]
  modes: Record<RotationTimelineMode, RotationModeResult>
}

function layoutMode(
  normalized: NormalizedRotation,
  mode: RotationTimelineMode,
  grades: number[] = [],
): RotationModeResult {
  const actions: RotationTimedAction[] = []
  const switchBoundaries = new Set(normalized.switches)
  let totalEnd = 0
  let previous: RotationTimedAction | null = null
  for (let index = 0; index < normalized.actions.length; index += 1) {
    const action = normalized.actions[index]
    // A switch right after a switch-safe action starts immediately: the old
    // skill keeps running off-field so the next slot can begin at the same
    // frame.  Other switches still wait for the previous action's natural
    // all-actions-allowed point (its endFrame).
    let baselineStart = previous?.endFrame ?? 0
    if (previous && switchBoundaries.has(index) && previous.switchSafe) {
      baselineStart = previous.startFrame
    }
    let startFrame = baselineStart
    let cancelled = false
    if (
      previous &&
      previous.slotIndex === action.slotIndex &&
      mode !== 'full'
    ) {
      if (!(action.kind === 's' && mode !== 'dodge')) {
        const earlyDodge =
          mode === 'dodge' && action.kind === 's'
            ? previous.dodgeCancelFrom
            : undefined
        const allowed = previous.cancels[action.kind]
        if (allowed !== undefined || earlyDodge !== undefined) {
          const at =
            earlyDodge !== undefined
              ? Math.min(previous.ready, earlyDodge)
              : Math.min(previous.ready, Math.max(previous.lastHit, allowed!))
          const candidate = previous.startFrame + at
          if (candidate < startFrame) {
            startFrame = candidate
            cancelled = true
          }
        }
      }
    }
    // Even in full mode an action only occupies the field until the first
    // frame where every action is allowed; the rest is recovery animation.
    const endFrame = startFrame + action.ready
    const timed: RotationTimedAction = {
      ...action,
      startFrame,
      endFrame,
      startSeconds: startFrame / ROTATION_FPS,
      endSeconds: endFrame / ROTATION_FPS,
      lastHitFrame: startFrame + action.lastHit,
      lastHitSeconds: (startFrame + action.lastHit) / ROTATION_FPS,
      cancelled,
      savedFrames: baselineStart - startFrame,
    }
    actions.push(timed)
    previous = timed
    totalEnd = Math.max(totalEnd, endFrame)
  }
  const breakStarts = [...new Set(normalized.breaks)].map((boundary) => {
    if (boundary <= 0) return 0
    if (boundary >= actions.length) return totalEnd
    return actions[boundary].startFrame
  })
  const rawStops: Array<{ startFrame: number; endFrame: number }> = []
  for (const action of actions) {
    for (const stop of action.timeStops ?? []) {
      const from = Math.max(action.startFrame, action.startFrame + stop.start)
      const to = Math.min(action.endFrame, action.startFrame + stop.start + stop.frames)
      if (to > from) rawStops.push({ startFrame: from, endFrame: to })
    }
  }
  rawStops.sort(
    (left, right) => left.startFrame - right.startFrame || left.endFrame - right.endFrame,
  )
  const timeStopWindows: Array<{ startFrame: number; endFrame: number }> = []
  for (const stop of rawStops) {
    const previousStop = timeStopWindows[timeStopWindows.length - 1]
    if (previousStop && stop.startFrame <= previousStop.endFrame) {
      previousStop.endFrame = Math.max(previousStop.endFrame, stop.endFrame)
    } else {
      timeStopWindows.push({ ...stop })
    }
  }
  const gameTimeAt = new Array<number>(totalEnd + 1).fill(0)
  let stopIndex = 0
  for (let frame = 0; frame < totalEnd; frame += 1) {
    while (
      stopIndex < timeStopWindows.length &&
      timeStopWindows[stopIndex].endFrame <= frame
    ) {
      stopIndex += 1
    }
    const paused =
      stopIndex < timeStopWindows.length &&
      timeStopWindows[stopIndex].startFrame <= frame
    gameTimeAt[frame + 1] = gameTimeAt[frame] + (paused ? 0 : 1)
  }
  validateTimelineCooldowns(
    actions,
    actions.map((action) => action.startFrame),
    normalized.switches,
    actions.map((action) => gameTimeAt[action.startFrame] ?? 0),
    grades,
  )
  const totalGameFrames = gameTimeAt[totalEnd]
  const pausedFrames = totalEnd - totalGameFrames
  const wallFrameForGame = (target: number): number => {
    if (target <= totalGameFrames) {
      let low = 0
      let high = totalEnd
      while (low < high) {
        const middle = (low + high) >> 1
        if (gameTimeAt[middle] >= target) high = middle
        else low = middle + 1
      }
      return low
    }
    // No future time-stop behavior is known beyond the entered cycle.
    return totalEnd + (target - totalGameFrames)
  }
  return {
    mode,
    actions,
    totalFrames: totalEnd,
    totalSeconds: totalEnd / ROTATION_FPS,
    timeStopWindows,
    gameTimeAt,
    gameFrames: totalGameFrames,
    gameSeconds: totalGameFrames / ROTATION_FPS,
    pausedFrames,
    breakStarts,
    breakWindows: breakStarts.map((startFrame) => ({
      startFrame,
      endFrame: wallFrameForGame(gameTimeAt[startFrame] + ROTATION_BREAK_WINDOW_FRAMES),
    })),
  }
}

export function computeRotationTimelines(
  party: string[],
  notation: string,
  grades: number[] = [],
): RotationTimelineResult {
  const normalized = normalizeRotation(party, notation, grades)
  return {
    normalized: normalized.normalized,
    notes: normalized.notes,
    breaks: normalized.breaks,
    switches: normalized.switches,
    modes: {
      full: layoutMode(normalized, 'full', grades),
      interrupt: layoutMode(normalized, 'interrupt', grades),
      dodge: layoutMode(normalized, 'dodge', grades),
    },
  }
}
