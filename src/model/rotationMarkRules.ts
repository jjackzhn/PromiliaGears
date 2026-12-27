/**
 * Executable mark gain/spend/refund rules for the rotation characters that do
 * not have a bespoke simulator in `rotationCombat.ts`.
 *
 * The original three characters (104001 / 199003 / 108002) keep their
 * hand-written branches there.  Every other character is described by an
 * ordered list of event rules below; `applyRotationMarkRules` executes the
 * matching rules for one action.  Rules are evaluated in array order, which is
 * how "gain before spend" (107002 r), "spend before gain" (108005 e) and G4's
 * gain-then-extra-spend (107001 r) are expressed.
 *
 * The `ROTATION_MARK_AUDIT_EVENTS` table is a compact coverage ledger for the
 * markEvents of `_research/audit/marks-resources.json` (105 rows across 24
 * characters).  It records whether each audited event is modelled for the
 * currently executable action vocabulary, only partially covered, or still
 * unmodelled.  The ledger is deliberately self-contained so the repository
 * does not depend on the git-ignored research directory.
 */

import type { RotationNormalizedAction } from './rotationTimeline'

/** Every held mark element is capped at five in the client rules. */
export const ROTATION_MARK_CAP = 5

/** One element's resolved overload damage for a single action. */
export interface RotationMarkOverload {
  element: string
  /** Number of overload damage instances (each is 40% ATK in the current model). */
  count: number
  /** Marks of this element actually consumed to produce those instances. */
  marks: number
}

/** Per-character runtime state for the generic mark rules. */
export interface RotationMarkState {
  marks: Record<string, number>
  /** Absolute game-frame expiry of timed states. */
  timers: Record<string, number>
  /** Gauges, stack counters and form levels. Keys starting with `_` are internal. */
  counters: Record<string, number>
  /** One-shot pending effects. */
  pending: Record<string, number>
}

/** Party-wide state needed by the 星临者 "上次" mark rules. */
export interface RotationMarkTeamState {
  /** Element of the most recently gained mark by any party member. */
  lastMarkElement?: string
}

export interface RotationMarkSimulationOptions {
  /**
   * Treat the whole input party (1-3 members) as one shared mark pool.  This
   * is the game rule and the default.  Pass `false` only when a caller
   * intentionally wants isolated per-character pools (for example a focused
   * unit test); the rotation UI always uses the shared pool.
   */
  sharedMarks?: boolean
}

export function createRotationMarkState(): RotationMarkState {
  return { marks: {}, timers: {}, counters: {}, pending: {} }
}

/**
 * Snapshot of the tracked class states after an action.  Timers hold the
 * remaining game frames (`-1` means permanent); gauges/counters hold their raw
 * value.  Internal bookkeeping keys (`_...`) are omitted.
 */
export function rotationMarkStateSnapshot(
  state: RotationMarkState,
  time: number,
): Record<string, number> {
  const snapshot: Record<string, number> = {}
  for (const [name, expiry] of Object.entries(state.timers)) {
    if (expiry === Number.POSITIVE_INFINITY) snapshot[name] = -1
    else if (expiry > time) snapshot[name] = Math.round(expiry - time)
  }
  for (const [name, value] of Object.entries(state.counters)) {
    if (name.startsWith('_') || value === 0) continue
    snapshot[name] = value
  }
  return snapshot
}

export interface RotationMarkRuleContext {
  characterId: string
  grade: number
  action: RotationNormalizedAction
  /** Game-frame timestamp of this action's final hit. */
  time: number
  /** Number of hits delivered by the action (used for per-hit gauges). */
  hits: number
  state: RotationMarkState
  held(element: string): number
  gain(element: string, amount?: number): number
  spend(element: string, amount: number): number
  /**
   * Record overload damage instances for an element.  `count` is the number of
   * 40%-ATK overload hits, `marksSpent` the marks consumed to produce them.
   */
  overload(element: string, count: number, marksSpent?: number): void
  isActive(state: string): boolean
  setTimer(state: string, seconds: number): void
  clearTimer(state: string): void
  count(state: string): number
  setCount(state: string, value: number): void
  pending(state: string): number
  setPending(state: string, value: number): void
  /** Re-gain one mark of the team's last obtained element; 0 when still unknown. */
  gainLastMark(): number
}

export interface RotationMarkRule {
  /**
   * Action patterns: `a` (any normal stage), `a5`, `z` (any heavy stage),
   * `z2`/`z3` (that heavy stage), `z_derived` (`derived` heavy), `e`, `r`,
   * `x`, `s`, or `*` (any action).  Omit to match every action.
   */
  action?: string | string[]
  /** Require the normalized action to use one of these automatic form ids. */
  form?: string | string[]
  minGrade?: number
  when?: (ctx: RotationMarkRuleContext) => boolean
  apply: (ctx: RotationMarkRuleContext) => void
}

function actionMatches(pattern: string, action: RotationNormalizedAction): boolean {
  if (pattern === '*') return true
  if (pattern === 'z_derived') return action.kind === 'z' && Boolean(action.derived)
  const matched = /^([azrxse])(\d*)$/.exec(pattern)
  if (!matched) return false
  const [, kind, stage] = matched
  if (action.kind !== kind) return false
  if (stage === '') return true
  return (action.stage ?? 0) === Number(stage)
}

function matchesRuleAction(rule: RotationMarkRule, action: RotationNormalizedAction): boolean {
  if (rule.form !== undefined) {
    const forms = Array.isArray(rule.form) ? rule.form : [rule.form]
    if (!forms.some((form) => action.form === form)) return false
  }
  if (rule.action === undefined) return true
  const patterns = Array.isArray(rule.action) ? rule.action : [rule.action]
  return patterns.some((pattern) => actionMatches(pattern, action))
}

export interface RotationMarkRuleRuntime {
  characterId: string
  grade: number
  action: RotationNormalizedAction
  time: number
  hits: number
  state: RotationMarkState
  team: RotationMarkTeamState
  overloads: Map<string, RotationMarkOverload>
  /** Per-action overflow discarded by the five-mark cap, keyed by element. */
  markOverflow?: Record<string, number>
}

/** Apply every matching rule for one character action, in declaration order. */
export function applyRotationMarkRules(runtime: RotationMarkRuleRuntime): void {
  const { state, team, overloads } = runtime
  const ctx: RotationMarkRuleContext = {
    characterId: runtime.characterId,
    grade: runtime.grade,
    action: runtime.action,
    time: runtime.time,
    hits: runtime.hits,
    state,
    held(element) {
      return state.marks[element] ?? 0
    },
    gain(element, amount = 1) {
      if (!(amount > 0)) return 0
      const current = state.marks[element] ?? 0
      const added = Math.min(amount, Math.max(0, ROTATION_MARK_CAP - current))
      const overflow = amount - added
      if (overflow > 0) {
        const sink = (runtime.markOverflow ??= {})
        sink[element] = (sink[element] ?? 0) + overflow
      }
      state.marks[element] = current + added
      team.lastMarkElement = element
      return added
    },
    spend(element, amount) {
      const take = Math.min(state.marks[element] ?? 0, Math.max(0, amount))
      if (take <= 0) return 0
      state.marks[element] = (state.marks[element] ?? 0) - take
      return take
    },
    overload(element, count, marksSpent = count) {
      if (!(count > 0)) return
      const existing = overloads.get(element)
      if (existing) {
        existing.count += count
        existing.marks += marksSpent
      } else {
        overloads.set(element, { element, count, marks: marksSpent })
      }
    },
    isActive(name) {
      return (state.timers[name] ?? 0) > runtime.time
    },
    setTimer(name, seconds) {
      state.timers[name] = runtime.time + seconds * 60
    },
    clearTimer(name) {
      delete state.timers[name]
    },
    count(name) {
      return state.counters[name] ?? 0
    },
    setCount(name, value) {
      state.counters[name] = value
    },
    pending(name) {
      return state.pending[name] ?? 0
    },
    setPending(name, value) {
      state.pending[name] = value
    },
    gainLastMark() {
      const element = team.lastMarkElement
      if (!element) return 0
      return ctx.gain(element, 1)
    },
  }
  for (const rule of ROTATION_MARK_RULES[runtime.characterId] ?? []) {
    if (rule.minGrade !== undefined && runtime.grade < rule.minGrade) continue
    if (!matchesRuleAction(rule, runtime.action)) continue
    if (rule.when && !rule.when(ctx)) continue
    rule.apply(ctx)
  }
}

/** Spend up to `max` marks of every listed element (in element order). */
function spendEach(
  ctx: RotationMarkRuleContext,
  elements: string[],
  max: number,
): Array<{ element: string; count: number }> {
  const spent: Array<{ element: string; count: number }> = []
  for (const element of elements) {
    const count = ctx.spend(element, max)
    if (count > 0) spent.push({ element, count })
  }
  return spent
}

/** Spend up to `max` marks from the first element that has any. */
function spendFirst(
  ctx: RotationMarkRuleContext,
  elements: string[],
  max: number,
  minHeld = 1,
): { element: string; count: number } | undefined {
  for (const element of elements) {
    if (ctx.held(element) < minHeld) continue
    const count = ctx.spend(element, max)
    if (count > 0) return { element, count }
  }
  return undefined
}

/** `per-mark` overload: every consumed mark produces one overload instance. */
function overloadPerMark(
  ctx: RotationMarkRuleContext,
  spent: Array<{ element: string; count: number }>,
): void {
  for (const { element, count } of spent) ctx.overload(element, count, count)
}

/** 101010 G6: special heavy may spend up to 2 风; spending 2 refunds 1 风. */
function spendSpecialWind(ctx: RotationMarkRuleContext): void {
  const count = ctx.spend('风', ctx.grade >= 6 ? 2 : 1)
  if (count <= 0) return
  ctx.overload('风', count, count)
  if (ctx.grade >= 6 && count >= 2) ctx.gain('风', 1)
}

/** `per-element` overload: one instance per element whose marks were spent. */
function overloadPerElement(
  ctx: RotationMarkRuleContext,
  spent: Array<{ element: string; count: number }>,
): void {
  for (const { element, count } of spent) ctx.overload(element, 1, count)
}

// ---------------------------------------------------------------------------
// 101014 兰香子 — 木棺
// ---------------------------------------------------------------------------

const COFFIN_TICK_FRAMES = 180
const COFFIN_LIFETIME_SECONDS = 18

function resetCoffin(ctx: RotationMarkRuleContext): void {
  ctx.setCount('木棺等级', 0)
  ctx.setCount('_木棺下次冲击', 0)
  ctx.setCount('_木棺冲击', 0)
  ctx.clearTimer('木棺')
}

function placeCoffin(ctx: RotationMarkRuleContext, level: number): void {
  ctx.setCount('木棺等级', level)
  ctx.setCount('_木棺下次冲击', ctx.time + COFFIN_TICK_FRAMES)
  ctx.setCount('_木棺冲击', 0)
  ctx.setTimer('木棺', COFFIN_LIFETIME_SECONDS)
}

/**
 * Summoned-coffin approximation: one impact every 3s from summon, advanced in
 * game time; at the third type every second impact grants +1 冰.  The summon's
 * independent damage itself is not part of the rotation damage model.
 */
function advanceCoffin(ctx: RotationMarkRuleContext): void {
  const level = ctx.count('木棺等级')
  if (level <= 0) return
  if (!ctx.isActive('木棺')) {
    resetCoffin(ctx)
    return
  }
  let next = ctx.count('_木棺下次冲击')
  while (next > 0 && next <= ctx.time) {
    if (level >= 3) {
      const impact = ctx.count('_木棺冲击') + 1
      if (impact >= 2) {
        ctx.setCount('_木棺冲击', 0)
        ctx.gain('冰', 1)
      } else {
        ctx.setCount('_木棺冲击', impact)
      }
    }
    next += COFFIN_TICK_FRAMES
  }
  ctx.setCount('_木棺下次冲击', next)
}

// ---------------------------------------------------------------------------
// 107001 西芙莉雅 — 风语 / 风息 / 绽放
// ---------------------------------------------------------------------------

const WIND_WHISPER_THRESHOLD = 10
const WIND_BREATH_SECONDS = 15
const BLOOM_THRESHOLD = 4

/** Add `hits` wind-whisper stacks; a full 10 grants 风息 (15s) +1 风. */
function addWindWhisper(ctx: RotationMarkRuleContext, hits: number): void {
  for (let hit = 0; hit < hits; hit += 1) {
    if (ctx.isActive('风息')) continue
    const next = ctx.count('风语') + 1
    if (next >= WIND_WHISPER_THRESHOLD) {
      ctx.setCount('风语', 0)
      ctx.setCount('绽放', 0)
      ctx.setTimer('风息', WIND_BREATH_SECONDS)
      ctx.gain('风', 1)
    } else {
      ctx.setCount('风语', next)
    }
  }
}

/**
 * Heavy handling: while 风息 is active each hit adds one 绽放 stack; a hit that
 * starts with 4 stacks consumes the bloom and unlocks the optional 1 风/木
 * mark spend.  Spending marks on any other heavy hit is intentionally left
 * out because the text attaches the sentence to the 4-stack trigger.
 */
function applyWindHeavy(ctx: RotationMarkRuleContext): void {
  if (!ctx.isActive('风息')) {
    // 风息 expiry resets the bloom (text does not specify; conservative).
    if (ctx.count('绽放') > 0) ctx.setCount('绽放', 0)
    return
  }
  let bloomTriggered = false
  for (let hit = 0; hit < ctx.hits; hit += 1) {
    if (ctx.count('绽放') >= BLOOM_THRESHOLD) {
      ctx.setCount('绽放', 0)
      bloomTriggered = true
    } else {
      ctx.setCount('绽放', ctx.count('绽放') + 1)
    }
  }
  if (!bloomTriggered) return
  // One-frame event flag consumed by rotationCombat: the bloom also deals
  // 168% wood damage in addition to enabling the optional mark spend.
  ctx.setTimer('107001-bloom-burst', 1 / 60)
  const spent = spendFirst(ctx, ['风', '木'], 1)
  if (spent) overloadPerMark(ctx, [spent])
}

// ---------------------------------------------------------------------------
// Executable rules (ordered; rule order is execution order per action)
// ---------------------------------------------------------------------------

export const ROTATION_MARK_RULES: Record<string, RotationMarkRule[]> = {
  '101003': [
    {
      action: 'e',
      apply: (ctx) => {
        ctx.gain('火', 1)
        // 星鸣技 arms the next second-stage heavy for one extra 火印记 and
        // applies 焰火 for 10 seconds (heavy hits then detonate for 5x32%).
        ctx.setPending('z2-fire', 1)
        ctx.setTimer('焰火', 10)
      },
    },
    {
      action: 'z2',
      when: (ctx) => ctx.pending('z2-fire') > 0,
      apply: (ctx) => {
        ctx.setPending('z2-fire', 0)
        ctx.gain('火', 1)
      },
    },
    { action: 'r', apply: (ctx) => ctx.gain('火', 3) },
    { action: 'x', apply: (ctx) => ctx.gain('火', 1) },
  ],
  '101007': [
    { action: 'e', apply: (ctx) => ctx.gain('地', 1) },
    {
      action: 'e',
      when: (ctx) => ctx.pending('enhanced-e') > 0,
      apply: (ctx) => {
        // 派生重击后的强化星鸣技额外获得 1 枚地印记（共 2 枚）。
        ctx.setPending('enhanced-e', 0)
        ctx.gain('地', 1)
      },
    },
    { action: 'r', apply: (ctx) => ctx.gain('地', 3) },
    { action: 'r', minGrade: 6, apply: (ctx) => ctx.gain('地', 1) },
    { action: 'x', apply: (ctx) => ctx.gain('地', 1) },
    {
      action: 'z',
      form: '101007-heavy-derived',
      apply: (ctx) => ctx.setPending('enhanced-e', 1),
    },
  ],
  '101008': [
    { action: 'e', apply: (ctx) => ctx.gain('地', 1) },
    { action: 'r', apply: (ctx) => ctx.gain('地', 1) },
    { action: 'x', apply: (ctx) => ctx.gain('地', 1) },
  ],
  '101010': [
    { action: 'a5', apply: (ctx) => ctx.gain('风', 1) },
    {
      action: 'z',
      when: (ctx) => !ctx.action.form?.startsWith('101010-heavy-'),
      apply: (ctx) => {
        // 每击命中 +5 缘结值；G1 每击再 +3。满 100 立刻获得 10 秒
        // 「与君结缘」并 +2 风（触发时清零缘结值）。强化/特殊重击不吃
        // 这段重击回能规则（文本：强化重击不再获得缘结值；特殊重击另有
        // 至多 40 点的独立规则，尚未纳入事件账本）。
        for (let hit = 0; hit < ctx.hits; hit += 1) {
          if (ctx.isActive('与君结缘')) continue
          const next = ctx.count('缘结值') + 5 + (ctx.grade >= 1 ? 3 : 0)
          if (next >= 100) {
            ctx.setCount('缘结值', 0)
            ctx.setTimer('与君结缘', 10)
            ctx.gain('风', 2)
          } else {
            ctx.setCount('缘结值', next)
          }
        }
      },
    },
    {
      action: 'e',
      apply: (ctx) => {
        const count = ctx.spend('光', 1)
        if (count > 0) ctx.overload('光', count, count)
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        // G4 gains 1 光 on cast; the text places the gain before the same-cast
        // consume (audit 101010-M10 notes this as the likely reading).
        if (ctx.grade >= 4) ctx.gain('光', 1)
        overloadPerMark(ctx, spendEach(ctx, ['风', '光'], 3))
        // r immediately (re)applies 与君结缘.  The +2 风 is tied to the
        // 缘结值-full acquisition above, not to every r refresh.
        ctx.setTimer('与君结缘', 10)
      },
    },
    {
      action: 'x',
      apply: (ctx) => {
        if (ctx.grade >= 2) ctx.gain('风', 1)
        const count = ctx.spend('风', 1)
        if (count > 0) ctx.overload('风', count, count)
      },
    },
    {
      action: 'z',
      form: '101010-heavy-special',
      apply: (ctx) => spendSpecialWind(ctx),
    },
    {
      action: 'z',
      form: '101010-heavy-special-enhanced',
      apply: (ctx) => spendSpecialWind(ctx),
    },
  ],
  '101014': [
    { apply: (ctx) => advanceCoffin(ctx) },
    {
      action: 'e',
      apply: (ctx) => {
        ctx.gain('冰', 1)
        if (ctx.grade >= 4) ctx.gain('冰', 1)
        const level = ctx.count('木棺等级')
        if (level <= 0) placeCoffin(ctx, ctx.grade >= 4 ? 2 : 1)
        else ctx.setCount('木棺等级', Math.min(3, level + 1))
      },
    },
    {
      action: 'a4',
      when: (ctx) => ctx.count('木棺等级') > 0,
      apply: (ctx) => ctx.setCount('木棺等级', Math.min(3, ctx.count('木棺等级') + 1)),
    },
    {
      action: 'x',
      apply: (ctx) => {
        ctx.gain('冰', 1)
        if (ctx.count('木棺等级') > 0) {
          ctx.setCount('木棺等级', Math.min(3, ctx.count('木棺等级') + 1))
        }
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        ctx.gain('暗', 2)
        if (ctx.count('木棺等级') <= 0) {
          ctx.setTimer('101014-r-direct', 1 / 60)
          placeCoffin(ctx, 2)
        } else {
          ctx.setCount('木棺等级', 3)
        }
      },
    },
  ],
  '102001': [
    { action: 'e', apply: (ctx) => ctx.gain('风', 1) },
    { action: 'r', apply: (ctx) => ctx.gain('风', 3) },
  ],
  '103002': [
    {
      action: 'z',
      when: (ctx) => !ctx.isActive('火印冷却'),
      apply: (ctx) => {
        ctx.gain('火', 1)
        ctx.setTimer('火印冷却', 10)
      },
    },
    {
      action: 'e',
      apply: (ctx) => {
        const count = ctx.spend('火', 1)
        if (count > 0) ctx.overload('火', count, count)
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        // 可消耗 1 雷与 1 火；each element is spent independently when held.
        overloadPerMark(ctx, spendEach(ctx, ['雷', '火'], 1))
      },
    },
    {
      action: 'x',
      apply: (ctx) => {
        const count = ctx.spend('雷', 1)
        if (count > 0) ctx.overload('雷', count, count)
      },
    },
  ],
  '107001': [
    { action: 'a', apply: (ctx) => addWindWhisper(ctx, ctx.hits) },
    { action: 'z', apply: (ctx) => applyWindHeavy(ctx) },
    {
      action: 'e',
      apply: (ctx) => {
        if (ctx.grade >= 1) ctx.gain('风', 1)
        const count = ctx.spend('木', 1)
        if (count > 0) ctx.overload('木', count, count)
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        const windSpent = ctx.spend('风', 2)
        if (windSpent > 0) ctx.overload('风', 1, windSpent)
        const woodSpent = ctx.spend('木', 2)
        if (woodSpent > 0) ctx.overload('木', 1, woodSpent)
        if (ctx.grade >= 4 && windSpent > 0) {
          ctx.gain('木', 1)
          const extra = ctx.spend('木', 1)
          if (extra > 0) ctx.overload('木', extra, extra)
        }
      },
    },
    { action: 'x', apply: (ctx) => ctx.gain('木', 1) },
  ],
  '107002': [
    { action: 'e', apply: (ctx) => ctx.gain('风', 1) },
    {
      action: 'r',
      apply: (ctx) => {
        // Gains resolve before the optional spend; the new marks may be spent.
        ctx.gain('木', 1)
        ctx.gain('风', 1)
        const spent = spendFirst(ctx, ['木', '风'], 1)
        if (spent) overloadPerMark(ctx, [spent])
      },
    },
  ],
  '107003': [
    { action: 'e', apply: (ctx) => ctx.gain('水', 2) },
    {
      action: 'z',
      form: '107003-heavy-第三型',
      apply: (ctx) => {
        // 重击第三型 needs 2 of one element.  It is entered by a3/a4 → z and
        // uses one aggregate stage (the form stage number is 1, not z3).
        const spent = spendFirst(ctx, ['水', '木'], 2, 2)
        if (spent) overloadPerElement(ctx, [spent])
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        // 至多 2 of one chosen element, consumed in full (up to the cap) for
        // one overload instance.
        const spent = spendFirst(ctx, ['水', '木'], 2)
        if (spent) overloadPerElement(ctx, [spent])
      },
    },
  ],
  '108001': [
    {
      action: 'e',
      apply: (ctx) => {
        ctx.gain('火', 1)
        if (ctx.grade >= 2) ctx.gain('风', 1)
        // 炽腾 also comes from e/r/x (15s is the explicit r duration; the
        // same 15s is assumed for e/x/perfect defense per the audit notes).
        ctx.setTimer('炽腾', 15)
      },
    },
    {
      action: 'x',
      apply: (ctx) => {
        ctx.gain('火', 1)
        ctx.setTimer('炽腾', 15)
      },
    },
    {
      action: 'a5',
      apply: (ctx) => {
        const count = ctx.spend('火', 1)
        if (count > 0) {
          ctx.overload('火', count, count)
          ctx.setTimer('炽腾', 15)
        }
      },
    },
    {
      action: 'z',
      form: '108001-heavy-derived',
      when: (ctx) => ctx.isActive('炽腾'),
      apply: (ctx) => {
        const count = ctx.spend('火', 1)
        if (count > 0) ctx.overload('火', count, count)
        // The derived heavy consumes 炽腾 whether or not a mark was spent.
        ctx.clearTimer('炽腾')
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        overloadPerElement(ctx, spendEach(ctx, ['火', '风'], 2))
        ctx.setTimer('炽腾', 15)
      },
    },
  ],
  '108003': [
    {
      action: 'e',
      apply: (ctx) => {
        ctx.gain('雷', 1)
        ctx.setTimer('蓄电', 24)
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        ctx.gain('雷', 3)
        ctx.setTimer('蓄电', 24)
      },
    },
    { action: 'x', apply: (ctx) => ctx.gain('雷', 1) },
    {
      action: 'z3',
      when: (ctx) => ctx.isActive('蓄电'),
      apply: (ctx) => {
        ctx.gain('雷', 1)
        ctx.setTimer('108003-xudian-arrows', 1 / 60)
        ctx.clearTimer('蓄电')
      },
    },
  ],
  '108005': [
    {
      action: 'z',
      apply: (ctx) => ctx.setTimer('护盾', ctx.grade >= 1 ? Number.POSITIVE_INFINITY : 24),
    },
    {
      action: 'r',
      apply: (ctx) => {
        ctx.gain('地', 1)
        ctx.setTimer('护盾', ctx.grade >= 1 ? Number.POSITIVE_INFINITY : 24)
      },
    },
    {
      action: 'e',
      apply: (ctx) => {
        if (ctx.isActive('护盾')) {
          const spent = spendFirst(ctx, ['火', '地'], 1)
          if (spent) overloadPerMark(ctx, [spent])
        }
        // 施放星鸣技后获得 1 地，after the shield-gated final-hit spend.
        ctx.gain('地', 1)
      },
    },
  ],
  '109001': [
    { action: 'a5', apply: (ctx) => ctx.gain('雷', 1) },
    {
      action: 'a4',
      when: (ctx) => ctx.isActive('璀璨'),
      apply: (ctx) => {
        const count = ctx.spend('雷', 1)
        if (count > 0) ctx.overload('雷', count, count)
      },
    },
    {
      action: 'e',
      apply: (ctx) => {
        // The e cost is attached to the derived chase hit (no 璀璨 prerequisite).
        const count = ctx.spend('雷', 1)
        if (count > 0) ctx.overload('雷', count, count)
        ctx.setTimer('璀璨', 8)
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        overloadPerElement(ctx, spendEach(ctx, ['雷', '风'], 2))
      },
    },
    {
      action: 'x',
      when: (ctx) => ctx.isActive('璀璨'),
      apply: (ctx) => {
        const count = ctx.spend('雷', 1)
        if (count > 0) ctx.overload('雷', count, count)
      },
    },
    {
      action: 'a',
      form: '109001-chase',
      apply: (ctx) => ctx.setTimer('璀璨', 8),
    },
  ],
  '109002': [
    { action: ['e', 'r'], apply: (ctx) => ctx.setTimer('勇毅', 8) },
    {
      action: 'a6',
      apply: (ctx) => {
        ctx.gain('水', 1)
        ctx.setTimer('勇毅', 8)
      },
    },
    { action: 'r', apply: (ctx) => ctx.gain('光', 1) },
  ],
  '111001': [
    { action: 'e', apply: (ctx) => ctx.gain('风', 2) },
    {
      action: 'r',
      apply: (ctx) => {
        // Fixed 2 of a single element ("2 风 or 2 雷", not 1+1).
        const spent = spendFirst(ctx, ['风', '雷'], 2, 2)
        if (spent) overloadPerElement(ctx, [spent])
      },
    },
    {
      action: 'a',
      form: '111001-chase-2',
      apply: (ctx) => {
        const spent = spendFirst(ctx, ['风', '雷'], 1)
        if (spent) overloadPerMark(ctx, [spent])
      },
    },
    {
      action: 'a',
      form: '111001-chase-3',
      apply: (ctx) => {
        const spent = spendFirst(ctx, ['风', '雷'], 1)
        if (spent) overloadPerMark(ctx, [spent])
      },
    },
  ],
  '112001': [
    {
      action: 'e',
      apply: (ctx) => {
        ctx.gain('雷', 1)
        ctx.gain('暗', 1)
      },
    },
    {
      action: 'z',
      form: '112001-heavy-type2',
      apply: (ctx) => {
        const spent = spendFirst(ctx, ['雷', '暗'], 1)
        if (spent) overloadPerMark(ctx, [spent])
      },
    },
    {
      action: 'z',
      form: '112001-heavy-type3',
      apply: (ctx) => {
        const spent = spendFirst(ctx, ['雷', '暗'], 2)
        if (spent) overloadPerMark(ctx, [spent])
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        // Up to 2 of one element; each mark is one overload instance.
        const spent = spendFirst(ctx, ['雷', '暗'], 2)
        if (spent) overloadPerMark(ctx, [spent])
      },
    },
  ],
  '112002': [
    { action: 'e', apply: (ctx) => ctx.gain('光', 1) },
    {
      action: 'r',
      apply: (ctx) => {
        // Consumes one mark for the team heavy-damage buff; no overload damage.
        spendFirst(ctx, ['光', '地'], 1)
      },
    },
  ],
  '199001': [
    {
      action: ['e', 'r', 'x'],
      apply: (ctx) => {
        ctx.gainLastMark()
      },
    },
  ],
  '199002': [
    {
      action: ['e', 'r', 'x'],
      apply: (ctx) => {
        ctx.gainLastMark()
      },
    },
  ],
  '199008': [
    {
      action: 'z',
      apply: (ctx) => ctx.setTimer('喵喵连击', ctx.grade >= 1 ? 24 : 10),
    },
    {
      action: 'e',
      apply: (ctx) => {
        ctx.gain('光', 1)
        // Second stage is available inside 喵喵连击 (10s; 24s at G1).
        if (ctx.isActive('喵喵连击')) ctx.gain('光', 1)
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        ctx.gain('光', 2)
        ctx.gain('木', 1)
        ctx.setTimer('喵喵连击', ctx.grade >= 1 ? 24 : 10)
      },
    },
    {
      action: 'x',
      apply: (ctx) => {
        ctx.gain('光', 1)
        ctx.setTimer('喵喵连击', ctx.grade >= 1 ? 24 : 10)
      },
    },
  ],
}

/**
 * Elements tracked for the generic characters.  Order is stable so the mark
 * column and tests keep a predictable element order; elements that are only
 * consumed (e.g. 103002 雷, 108005 火) are included so teammates/shared pools
 * or future sources can be represented.
 */
export const ROTATION_MARK_ELEMENTS: Record<string, string[]> = {
  '101003': ['火'],
  '101007': ['地'],
  '101008': ['地', '光'],
  '101010': ['风', '光'],
  '101014': ['冰', '暗'],
  '102001': ['风'],
  '103002': ['火', '雷'],
  '107001': ['木', '风'],
  '107002': ['风', '木'],
  '107003': ['水', '木'],
  '108001': ['火', '风'],
  '108003': ['雷'],
  '108005': ['地', '火'],
  '109001': ['雷', '风'],
  '109002': ['水', '光'],
  '111001': ['风', '雷'],
  '112001': ['雷', '暗'],
  '112002': ['光', '地'],
  '199001': [],
  '199002': [],
  '199008': ['光', '木'],
}

/** Elements tracked for generic characters so unchanged marks stay visible. */
export function rotationMarkElements(characterId: string): string[] {
  return [...(ROTATION_MARK_ELEMENTS[characterId] ?? [])]
}

// ---------------------------------------------------------------------------
// Audit coverage ledger (all 105 markEvents of the 24-character audit)
// ---------------------------------------------------------------------------

export type RotationMarkEventStatus = 'modelled' | 'partial' | 'unmodelled' | 'bespoke'

export interface RotationMarkAuditEvent {
  id: string
  op: 'gain' | 'spend' | 'condition'
  action: string
  elements: string[]
  elementMode?: string
  threshold?: number
  amountMax?: number
  amountMin?: number
  optional?: boolean
  allOfElement?: boolean
  maxTriggers?: number
  status: RotationMarkEventStatus
  reason?: string
}

export const ROTATION_MARK_AUDIT_EVENTS: Record<string, RotationMarkAuditEvent[]> = {
  101003: [
    { id: '101003-M1', op: 'gain', action: 'e', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101003-M2', op: 'gain', action: 'z2', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "e 挂起 pending；名册现在有 z1/z2 两段（共享 10100310 时序，实际 126%/189%），下一次 z2 命中 +1 火" },
    { id: '101003-M3', op: 'gain', action: 'z2', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "同 101003-M2：z2 可输入并触发 +1 火" },
    { id: '101003-M4', op: 'gain', action: 'r', elements: ['火'], amountMin: 1, amountMax: 3, status: 'modelled', reason: "「至多获得 3 枚」按上限 3 计（偏乐观假设）" },
    { id: '101003-M5', op: 'gain', action: 'x', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled' },
  ],
  101007: [
    { id: '101007-M1', op: 'gain', action: 'e', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101007-M2', op: 'gain', action: 'e+', elements: ['地'], amountMin: 2, amountMax: 2, status: 'modelled', reason: "a4→z 派生重击（101007-heavy-derived）后挂 pending；下一次 e 基础 +1 再额外 +1（共 2 枚地印记）。全队火/地增伤状态未另建，不计入印记账本" },
    { id: '101007-M3', op: 'gain', action: 'r', elements: ['地'], amountMin: 3, amountMax: 3, status: 'modelled' },
    { id: '101007-M4', op: 'gain', action: 'x', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101007-M5', op: 'gain', action: 'r', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
  ],
  101008: [
    { id: '101008-M1', op: 'gain', action: 'e', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101008-M2', op: 'gain', action: 'r', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101008-M3', op: 'gain', action: 'x', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101008-M4', op: 'condition', action: 'z+', elements: ['地', '光'], threshold: 2, status: 'modelled', reason: "强化重击 101008-heavy-enhanced 已进入时间轴；多元素 OR 由 marksMeetCondition 按元素判断" },
    { id: '101008-M5', op: 'condition', action: 'r', elements: ['地', '光'], threshold: 2, status: 'modelled' },
  ],
  101010: [
    { id: '101010-M1', op: 'gain', action: 'a5', elements: ['风'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101010-M2', op: 'gain', action: 'z*', elements: ['风'], amountMin: 2, amountMax: 2, status: 'modelled', reason: "缘结值满 100 触发与君结缘时 +2 风；r 刷新不再重复 +2（触发点存疑，取此口径）" },
    { id: '101010-M3', op: 'spend', action: 'z', elements: ['风'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled', reason: "特殊重击（a5/e 后 z → 101010-heavy-special）耗 1 风 → 1 次超限；时序 10101042 P0 为近似，G6 的 2 印消耗仍见 M5" },
    { id: '101010-M4', op: 'spend', action: 'z', elements: ['风'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled', reason: "强化特殊重击（与君结缘下 a5/e/r 后 z → 101010-heavy-special-enhanced）耗 1 风 → 1 次超限；时序沿用 P0 近似" },
    { id: '101010-M5', op: 'spend', action: 'z', elements: ['风'], elementMode: 'single', amountMin: 1, amountMax: 2, optional: true, status: 'modelled', reason: "G6：特殊/强化特殊重击可耗至多 2 风；耗 2 时按每枚 1 次超限记 2 次并返还 1 风（净 -1；超限次数为假设）" },
    { id: '101010-M6', op: 'spend', action: 'e', elements: ['光'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '101010-M7', op: 'spend', action: 'r', elements: ['风', '光'], elementMode: 'each', amountMin: 1, amountMax: 6, optional: true, status: 'modelled' },
    { id: '101010-M8', op: 'spend', action: 'x', elements: ['风'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '101010-M9', op: 'gain', action: 'x', elements: ['风'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101010-M10', op: 'gain', action: 'r', elements: ['光'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "G4 r 先 +1 光，再参与同一动作的至多 3 光消耗" },
  ],
  101014: [
    { id: '101014-M1', op: 'gain', action: 'e', elements: ['冰'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101014-M2', op: 'gain', action: 'e', elements: ['冰'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '101014-M3', op: 'gain', action: '木棺(第三型)', elements: ['冰'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "木棺第三型按每 3 秒一次冲击、每 2 次冲击 +1 冰的近似（游戏时间推进；召唤物伤害本身不建模）" },
    { id: '101014-M4', op: 'gain', action: 'r', elements: ['暗'], amountMin: 2, amountMax: 2, status: 'modelled' },
    { id: '101014-M5', op: 'gain', action: 'x', elements: ['冰'], amountMin: 1, amountMax: 1, status: 'modelled' },
  ],
  102001: [
    { id: '102001-M1', op: 'gain', action: 'e', elements: ['风'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '102001-M2', op: 'gain', action: 'r', elements: ['风'], amountMin: 1, amountMax: 3, status: 'modelled' },
    { id: '102001-M3', op: 'gain', action: 'passive', elements: ['风'], amountMin: 2, amountMax: 2, status: 'unmodelled', reason: "「意志」受击触发，排轴无敌方攻击事件" },
  ],
  103002: [
    { id: '103002-M1', op: 'gain', action: 'z', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "10 秒冷却用计时器维护；首次重击可触发" },
    { id: '103002-M2', op: 'spend', action: 'e', elements: ['火'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '103002-M3', op: 'spend', action: 'r', elements: ['雷', '火'], elementMode: 'each', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '103002-M4', op: 'spend', action: 'x', elements: ['雷'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
  ],
  104001: [
    { id: '104001-M1', op: 'gain', action: 'e', elements: ['暗'], amountMin: 1, amountMax: 1, status: 'bespoke', reason: "由 rotationCombat 的 104001 硬编码分支覆盖（保持原行为）" },
    { id: '104001-M2', op: 'gain', action: 'r', elements: ['暗'], amountMin: 2, amountMax: 2, status: 'bespoke', reason: "由 rotationCombat 的 104001 硬编码分支覆盖（保持原行为）" },
    { id: '104001-M3', op: 'gain', action: 'z2', elements: ['暗'], amountMin: 1, amountMax: 1, status: 'bespoke', reason: "由 rotationCombat 的 104001 硬编码分支覆盖（保持原行为）" },
    { id: '104001-M4', op: 'condition', action: 'ghost3/4/5', elements: ['暗'], threshold: 2, status: 'bespoke', reason: "由 rotationCombat 的 104001 硬编码分支覆盖（保持原行为）" },
  ],
  107001: [
    { id: '107001-M1', op: 'gain', action: 'x', elements: ['木'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '107001-M2', op: 'spend', action: 'e', elements: ['木'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '107001-M3', op: 'gain', action: 'e', elements: ['风'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '107001-M4', op: 'gain', action: 'passive', elements: ['风'], amountMin: 1, amountMax: 1, status: 'partial', reason: "普攻逐击已建模；闪击/极限反击箭矢/移动射击来源未建模（时间轴无对应动作）" },
    { id: '107001-M5', op: 'spend', action: 'z', elements: ['风', '木'], elementMode: 'or', amountMin: 1, amountMax: 1, optional: true, status: 'modelled', reason: "按 4 层绽放触发的那次重击命中可消耗 1 风/木（文本歧义取此口径；其他重击不消耗）" },
    { id: '107001-M6', op: 'spend', action: 'r', elements: ['风', '木'], elementMode: 'each', amountMin: 1, amountMax: 4, optional: true, allOfElement: true, maxTriggers: 2, status: 'modelled' },
    { id: '107001-M7', op: 'gain', action: 'r', elements: ['木'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '107001-M8', op: 'spend', action: 'r', elements: ['木'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
  ],
  107002: [
    { id: '107002-M1', op: 'gain', action: 'e', elements: ['风'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '107002-M2', op: 'gain', action: 'r', elements: ['木', '风'], amountMin: 2, amountMax: 2, status: 'modelled' },
    { id: '107002-M3', op: 'spend', action: 'r', elements: ['木', '风'], elementMode: 'or', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
  ],
  107003: [
    { id: '107003-M1', op: 'gain', action: 'e', elements: ['水'], amountMin: 2, amountMax: 2, status: 'modelled' },
    { id: '107003-M2', op: 'spend', action: 'z3', elements: ['水', '木'], elementMode: 'or', amountMin: 2, amountMax: 2, optional: true, status: 'modelled', reason: "重击第三型形态 107003-heavy-第三型（a3/a4 后 z，聚合 1 段）；2 水或 2 木 → 1 次超限" },
    { id: '107003-M3', op: 'spend', action: 'r', elements: ['水', '木'], elementMode: 'or', amountMin: 1, amountMax: 2, optional: true, allOfElement: true, maxTriggers: 1, status: 'modelled' },
  ],
  108001: [
    { id: '108001-M1', op: 'gain', action: 'e', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '108001-M2', op: 'gain', action: 'x', elements: ['火'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '108001-M3', op: 'gain', action: 'e', elements: ['风'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '108001-M4', op: 'spend', action: 'a5', elements: ['火'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '108001-M5', op: 'spend', action: 'z', elements: ['火'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled', reason: "炽腾（15s，e/r/x/a5）状态下 z 使用 108001-heavy-derived（P1），耗 1 火并结束炽腾" },
    { id: '108001-M6', op: 'spend', action: 'r', elements: ['火', '风'], elementMode: 'each', amountMin: 1, amountMax: 4, optional: true, allOfElement: true, maxTriggers: 2, status: 'modelled' },
  ],
  108002: [
    { id: '108002-M1', op: 'gain', action: 'z2+', elements: ['水'], amountMin: 1, amountMax: 1, status: 'bespoke', reason: "由 rotationCombat 的 108002 硬编码分支覆盖：普通蓄力仅 z3 给 1 枚水；加速蓄力 z2 / z3 各给 1 枚" },
    { id: '108002-M2', op: 'gain', action: 'z3', elements: ['水'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "rotationCombat 108002 分支：普通 z3 给 1 枚水；加速 z3 同样给 1 枚水，不额外叠加" },
    { id: '108002-M3', op: 'gain', action: 'e后派生重击 z2+', elements: ['水'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "加速状态（e 或 a3 后）下 z2 / z3 各给 1 枚水；额外 +1 水已删除" },
    { id: '108002-M4', op: 'spend', action: 'r', elements: ['水', '冰'], elementMode: 'or', amountMin: 1, amountMax: 1, optional: true, status: 'bespoke', reason: "由 rotationCombat 的 108002 硬编码分支覆盖（保持原行为）" },
    { id: '108002-M5', op: 'gain', action: 'r', elements: ['冰'], amountMin: 1, amountMax: 1, status: 'bespoke', reason: "由 rotationCombat 的 108002 硬编码分支覆盖（保持原行为）" },
  ],
  108003: [
    { id: '108003-M1', op: 'gain', action: 'e', elements: ['雷'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '108003-M2', op: 'gain', action: 'r', elements: ['雷'], amountMin: 3, amountMax: 3, status: 'modelled' },
    { id: '108003-M3', op: 'gain', action: 'x', elements: ['雷'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '108003-M4', op: 'gain', action: 'z3', elements: ['雷'], amountMin: 1, amountMax: 1, status: 'modelled' },
  ],
  108005: [
    { id: '108005-M1', op: 'spend', action: 'e', elements: ['火', '地'], elementMode: 'or', amountMin: 1, amountMax: 1, optional: true, status: 'partial', reason: "已建模重击(z)与星决技(r)来源的护盾；精准防御来源及护盾数值/吸收未建模" },
    { id: '108005-M2', op: 'gain', action: 'e', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '108005-M3', op: 'gain', action: 'r', elements: ['地'], amountMin: 1, amountMax: 1, status: 'modelled' },
  ],
  109001: [
    { id: '109001-M1', op: 'gain', action: 'a5', elements: ['雷'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '109001-M2', op: 'spend', action: 'a4', elements: ['雷'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '109001-M3', op: 'spend', action: 'e', elements: ['雷'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '109001-M4', op: 'spend', action: 'r', elements: ['雷', '风'], elementMode: 'each', amountMin: 1, amountMax: 4, optional: true, allOfElement: true, maxTriggers: 2, status: 'modelled' },
    { id: '109001-M5', op: 'spend', action: 'x', elements: ['雷'], elementMode: 'single', amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '109001-M6', op: 'condition', action: 'z', elements: ['雷'], threshold: 1, status: 'unmodelled', reason: "能量回复未建模（重击每击回能，条件为持有雷印记）" },
  ],
  109002: [
    { id: '109002-M1', op: 'gain', action: 'a6', elements: ['水'], amountMin: 1, amountMax: 1, status: 'modelled', reason: "第六段 10900205（经 10900202#P1 连段）命中后 +1 水并挂 8 秒勇毅" },
    { id: '109002-M2', op: 'gain', action: 'r', elements: ['光'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '109002-M3', op: 'condition', action: 'heavy-second', elements: ['水', '光'], threshold: 2, status: 'modelled', reason: "多元素 OR 由 marksMeetCondition 处理；630% 升级档由 fullDamage−markDamage 在 109002-heavy-second 形态（仅 e/r 后 8 秒内存在）内计算" },
  ],
  111001: [
    { id: '111001-M1', op: 'gain', action: 'e', elements: ['风'], amountMin: 2, amountMax: 2, status: 'modelled' },
    { id: '111001-M2', op: 'spend', action: '追击2/3', elements: ['风', '雷'], elementMode: 'or', amountMin: 1, amountMax: 1, optional: true, status: 'modelled', reason: "追击第 2/3 段各可耗 1 枚（风优先）；追击第 1 段不耗印记" },
    { id: '111001-M3', op: 'spend', action: 'r', elements: ['风', '雷'], elementMode: 'or', amountMin: 2, amountMax: 2, optional: true, status: 'modelled' },
  ],
  112001: [
    { id: '112001-M1', op: 'gain', action: 'e', elements: ['雷', '暗'], amountMin: 2, amountMax: 2, status: 'modelled' },
    { id: '112001-M2', op: 'spend', action: 'z', elements: ['雷', '暗'], elementMode: 'or', amountMin: 1, amountMax: 1, optional: true, status: 'modelled', reason: "重击第二型（a2/a3/e/x 后 z → 112001-heavy-type2，P1 近似）耗 1 雷/暗 → 1 次超限" },
    { id: '112001-M3', op: 'spend', action: 'z', elements: ['雷', '暗'], elementMode: 'or', amountMin: 1, amountMax: 2, optional: true, status: 'modelled', reason: "重击第三型（a4/a5/r 后 z → 112001-heavy-type3，P3 近似）耗至多 2 枚单元素 → 对应超限" },
    { id: '112001-M4', op: 'spend', action: 'r', elements: ['雷', '暗'], elementMode: 'or', amountMin: 1, amountMax: 2, optional: true, status: 'modelled' },
  ],
  112002: [
    { id: '112002-M1', op: 'gain', action: 'e', elements: ['光'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '112002-M2', op: 'spend', action: 'r', elements: ['光', '地'], elementMode: 'or', amountMin: 1, amountMax: 1, status: 'modelled', reason: "仅消耗、不造成超限（markDealsDamage=false 保持）" },
  ],
  199001: [
  { id: '199001-M1', op: 'gain', action: 'e', elements: ['上次'], amountMin: 1, amountMax: 1, status: 'partial', reason: "已实现全队「上次」元素再获得（需队友或此前取得过印记）；随机改属性未建模" },
  { id: '199001-M2', op: 'gain', action: 'r', elements: ['上次'], amountMin: 1, amountMax: 1, status: 'partial', reason: "同 199001-M1：全队上次印记已实现；随机改属性未建模" },
  { id: '199001-M3', op: 'gain', action: 'x', elements: ['上次'], amountMin: 1, amountMax: 1, status: 'partial', reason: "同 199001-M1：x 再获得已实现；随机改属性未建模" },
  ],
  199002: [
  { id: '199002-M1', op: 'gain', action: 'e', elements: ['上次'], amountMin: 1, amountMax: 1, status: 'partial', reason: "已实现全队「上次」元素再获得（需队友或此前取得过印记）；随机改属性未建模" },
  { id: '199002-M2', op: 'gain', action: 'r', elements: ['上次'], amountMin: 1, amountMax: 1, status: 'partial', reason: "同 199002-M1：全队上次印记已实现；随机改属性未建模" },
  { id: '199002-M3', op: 'gain', action: 'x', elements: ['上次'], amountMin: 1, amountMax: 1, status: 'partial', reason: "同 199002-M1：x 再获得已实现；随机改属性未建模" },
  ],
  199003: [
    { id: '199003-M1', op: 'gain', action: 'e', elements: ['地'], amountMin: 1, amountMax: 1, status: 'bespoke', reason: "由 rotationCombat 的 199003 硬编码分支覆盖（保持原行为）" },
    { id: '199003-M2', op: 'spend', action: 'z3', elements: ['地'], elementMode: 'single', amountMin: 1, amountMax: 1, status: 'bespoke', reason: "由 rotationCombat 的 199003 硬编码分支覆盖（保持原行为）" },
    { id: '199003-M3', op: 'gain', action: 'x', elements: ['地'], amountMin: 2, amountMax: 2, status: 'bespoke', reason: "由 rotationCombat 的 199003 硬编码分支覆盖（保持原行为）" },
    { id: '199003-M4', op: 'spend', action: 'r', elements: ['地'], elementMode: 'single', amountMin: 1, amountMax: 3, optional: true, maxTriggers: 1, status: 'bespoke', reason: "由硬编码覆盖：r 消耗至多 3 枚地印记但只造成 1 次超限（overloads marks 记消耗枚数）" },
  ],
  199008: [
    { id: '199008-M1', op: 'gain', action: 'e(一段)', elements: ['光'], amountMin: 1, amountMax: 1, status: 'modelled' },
    { id: '199008-M2', op: 'gain', action: 'e(二段)', elements: ['光'], amountMin: 1, amountMax: 1, optional: true, status: 'modelled' },
    { id: '199008-M3', op: 'gain', action: 'r', elements: ['光', '木'], amountMin: 3, amountMax: 3, status: 'modelled' },
    { id: '199008-M4', op: 'gain', action: 'x', elements: ['光'], amountMin: 1, amountMax: 1, status: 'modelled' },
  ],
}
