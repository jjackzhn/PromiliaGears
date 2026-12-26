/**
 * Hand-authored combat rotation (action timeline) model for the three
 * characters whose attack chains are covered here.
 *
 * Frame numbers come from the client `skill_control_*` dumps:
 *   - `duration` = frameCountDict[0] (60 fps)
 *   - `lastHit` = the latest damage-element frame in that control; actions
 *     whose damage is delivered by bullets / summons have no keyframe hit and
 *     fall back to `duration` (no early cancellation is inferred for them).
 *
 * The parser only accepts the compact notation documented in the README.
 */

export type RotationTimelineMode = 'full' | 'interrupt' | 'dodge'
export type RotationActionKind = 'a' | 'z' | 'e' | 'r' | 'x' | 's'
type RawActionKind = RotationActionKind | 'q'

interface ActionDef {
  control: string
  duration: number
  lastHit: number
}

interface CharacterRotationData {
  id: string
  name: string
  normal: ActionDef[]
  e: ActionDef
  r: ActionDef
  x: ActionDef
  s: ActionDef
  /** z1..zN (index 0 is z1); the last entry is the max-charge z. */
  z: ActionDef[]
  /** Faster max-charge branch, when the client has separate players. */
  fastZ?: ActionDef[]
  /** Derived max-charge heavy after e/r (Nono only). */
  derivedZ?: ActionDef
  entryX: boolean
  exitX: boolean
  dodgeKeepsCombo: boolean
  xCooldownSeconds: number
  heavyFastAfterKinds: RotationActionKind[]
  heavyFastAfterAStages: number[]
  /**
   * key = current action (a1, a2, ..., z, e, r, x, s)
   * value = which next kind may interrupt -> relative frame in the current action.
   * Only rows we actually read from EventBridge allow windows are listed.
   */
  cancels: Record<string, Partial<Record<RotationActionKind, number>>>
}

const a = (
  control: string,
  duration: number,
  lastHit: number,
): ActionDef => ({ control, duration, lastHit })
const hit = { duration: 30, lastHit: 30 }

/** 源千代 (104001). Hit frames from 104001_timeline_events.json. */
const YUAN: CharacterRotationData = {
  id: '104001',
  name: '源千代',
  normal: [
    a('10400101', 330, 9),
    a('10400102', 308, 34),
    a('10400103', 270, 36),
    a('10400104', 300, 50),
    a('10400105', 330, 102),
  ],
  e: a('10400112', 195, 86),
  r: a('10400113', 362, 281),
  x: a('10400121', 317, 159),
  s: { ...hit, control: '10400114' },
  z: [
    a('104001101', 197, 24),
    a('10400110', 376, 216),
  ],
  fastZ: [
    a('104001101', 197, 24),
    a('104001103', 376, 154),
  ],
  entryX: true,
  exitX: false,
  dodgeKeepsCombo: true,
  xCooldownSeconds: 24,
  heavyFastAfterKinds: ['e', 'r'],
  heavyFastAfterAStages: [5],
  cancels: {
    a3: { e: 36, z: 36, r: 36, s: 36 },
    e: { z: 86, r: 86, s: 86 },
    x: { z: 159, e: 159, r: 159 },
    s: { z: 30, e: 30, r: 30 },
  },
}

/** 诺诺 (199003). Normal chain = 01..05; heavy = 19900310 (max stage 43). */
const NONO: CharacterRotationData = {
  id: '199003',
  name: '诺诺',
  normal: [
    a('19900301', 185, 16),
    a('19900302', 115, 26),
    a('19900303', 190, 50),
    a('19900304', 256, 24),
    a('19900305', 207, 59),
  ],
  e: a('19900312', 244, 123),
  r: a('19900313', 503, 217),
  x: a('19900321', 243, 104),
  s: { ...hit, control: '19900314' },
  z: [
    a('19900341', 216, 42),
    a('19900342', 162, 74),
    a('19900343', 231, 96),
  ],
  derivedZ: a('19900343', 231, 96),
  entryX: true,
  exitX: false,
  dodgeKeepsCombo: false,
  xCooldownSeconds: 24,
  heavyFastAfterKinds: [],
  heavyFastAfterAStages: [],
  cancels: {
    x: { e: 118, r: 104, z: 118 },
    e: { z: 125, r: 123 },
    r: { z: 217 },
    z: { e: 96, r: 96, s: 96 },
  },
}

/** 璐璐卡 (108002). Normal chain = 01..03; heavy = 10800210. */
const LULU: CharacterRotationData = {
  id: '108002',
  name: '璐璐卡',
  normal: [
    a('10800201', 207, 207),
    a('10800202', 222, 222),
    a('10800203', 151, 87),
  ],
  e: a('10800212', 232, 232),
  r: a('10800213', 390, 198),
  x: a('10800222', 79, 79),
  s: { ...hit, control: '10800214' },
  z: [
    a('10800210#1', 151, 151),
    a('10800210#2', 162, 162),
    a('10800210#0', 340, 340),
  ],
  fastZ: [
    a('10800210#1', 151, 151),
    a('10800210#2', 162, 162),
    a('10800210#4', 271, 271),
  ],
  entryX: false,
  exitX: true,
  dodgeKeepsCombo: false,
  xCooldownSeconds: 24,
  heavyFastAfterKinds: ['e'],
  heavyFastAfterAStages: [3],
  cancels: {
    e: { z: 232 },
    a3: { z: 87 },
  },
}

const ROTATION_DATA: Record<string, CharacterRotationData> = {
  [YUAN.id]: YUAN,
  [NONO.id]: NONO,
  [LULU.id]: LULU,
}

export const ROTATION_SUPPORTED_IDS = Object.keys(ROTATION_DATA)
export const ROTATION_FPS = 60

type RawAtom =
  | { type: 'switch'; slot: number; pos: number }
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
  control: string
  duration: number
  lastHit: number
  notes: string[]
  cancels: Partial<Record<RotationActionKind, number>>
}

export interface NormalizedRotation {
  party: string[]
  normalized: string
  actions: RotationNormalizedAction[]
  notes: string[]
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

export function normalizeRotation(party: string[], notation: string): NormalizedRotation {
  if (party.length < 1 || party.length > 3) {
    fail('循环排轴需要 1–3 名角色')
  }
  for (const id of party) {
    if (!ROTATION_DATA[id]) {
      fail(
        `循环排轴目前只支持源千代、诺诺、璐璐卡；编队中包含不支持的角色（${id}）。`,
      )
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
  let lastKind: RotationActionKind | null = null
  let lastWasX = false
  /** Per-character heavy speed-up state; dodge does not clear it. */
  const fastHeavy = new Map<string, boolean>(party.map((id) => [id, false]))
  const xReady = party.map(() => 0)

  const append = (
    kind: RotationActionKind,
    options: {
      stage?: number
      derived?: boolean
      autoX?: boolean
      notes?: string[]
      display?: string
    } = {},
  ) => {
    const data = ROTATION_DATA[party[current]]
    const def = actionDefFor(data, { kind, stage: options.stage, derived: options.derived }, fastHeavy.get(data.id) ?? false)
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
      lastHit: def.lastHit,
      notes: options.notes ?? [],
      cancels: data.cancels[canonicalCancelKey(kind, options.stage)] ?? {},
    }
    const startedAt = timeFrames
    actions.push(action)
    timeFrames += def.duration
    if (kind === 'a') {
      chain = options.stage ?? 1
    } else if (kind === 's' && data.dodgeKeepsCombo) {
      // Yuan's dodge keeps the current normal-attack stage.
    } else {
      chain = 0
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
    if (atom.type === 'switch') {
      if (atom.slot === current) {
        fail(`第 ${atom.pos} 位：当前已在第 ${atom.slot + 1} 位角色`)
      }
      const leaving = ROTATION_DATA[party[current]]
      // 离场式星携技：在角色切入下一人之前插入（如 x|2）。
      if (leaving.exitX && !lastWasX && xReady[current] <= timeFrames) {
        append('x', { autoX: true, notes: ['自动星携技（离场式，切换前）'] })
      }
      current = atom.slot
      chain = 0
      lastKind = null
      lastWasX = false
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
      const maxStage = data.z.length
      const stage = atom.digit ?? maxStage
      if (stage < 1 || stage > maxStage) {
        fail(`第 ${atom.pos} 位：${data.name}没有 z${stage}（重击共 ${maxStage} 段）`)
      }
      append('z', {
        stage,
        display: atom.digit === undefined ? 'z' : `z${stage}`,
        notes:
          stage === maxStage && fastHeavy.get(data.id)
            ? ['条件允许的快速最大蓄力重击']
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

  const parts: string[] = []
  let displaySlot = 0
  for (const action of actions) {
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
  const notes = actions.flatMap((action, index) =>
    action.notes.map((note) => `${index + 1}. ${action.charName} ${action.display}：${note}`),
  )
  return { party: [...party], normalized: parts.join(' '), actions, notes }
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
}

export interface RotationTimelineResult {
  normalized: string
  notes: string[]
  modes: Record<RotationTimelineMode, RotationModeResult>
}

function layoutMode(
  normalized: NormalizedRotation,
  mode: RotationTimelineMode,
): RotationModeResult {
  const actions: RotationTimedAction[] = []
  let sequentialEnd = 0
  let previous: RotationTimedAction | null = null
  for (const action of normalized.actions) {
    let startFrame = sequentialEnd
    let cancelled = false
    if (
      previous &&
      previous.slotIndex === action.slotIndex &&
      mode !== 'full' &&
      action.kind !== 'a'
    ) {
      if (!(action.kind === 's' && mode !== 'dodge')) {
        const allowed = previous.cancels[action.kind]
        if (allowed !== undefined) {
          const at = Math.min(
            previous.duration,
            Math.max(previous.lastHit, allowed),
          )
          const candidate = previous.startFrame + at
          if (candidate < startFrame) {
            startFrame = candidate
            cancelled = true
          }
        }
      }
    }
    const endFrame = startFrame + action.duration
    const timed: RotationTimedAction = {
      ...action,
      startFrame,
      endFrame,
      startSeconds: startFrame / ROTATION_FPS,
      endSeconds: endFrame / ROTATION_FPS,
      lastHitFrame: startFrame + action.lastHit,
      lastHitSeconds: (startFrame + action.lastHit) / ROTATION_FPS,
      cancelled,
      savedFrames: sequentialEnd - startFrame,
    }
    actions.push(timed)
    sequentialEnd = endFrame
    previous = timed
  }
  return {
    mode,
    actions,
    totalFrames: sequentialEnd,
    totalSeconds: sequentialEnd / ROTATION_FPS,
  }
}

export function computeRotationTimelines(
  party: string[],
  notation: string,
): RotationTimelineResult {
  const normalized = normalizeRotation(party, notation)
  return {
    normalized: normalized.normalized,
    notes: normalized.notes,
    modes: {
      full: layoutMode(normalized, 'full'),
      interrupt: layoutMode(normalized, 'interrupt'),
      dodge: layoutMode(normalized, 'dodge'),
    },
  }
}
