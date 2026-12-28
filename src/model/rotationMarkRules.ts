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

import actionData from '../../public/data/actiondata.json'
import type { RotationNormalizedAction } from './rotationTimeline'

/** Every held mark element is capped at five in the client rules. */
export const ROTATION_MARK_CAP = actionData.constants.markCap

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
      action: 'z',
      apply: (ctx) => {
        // 重击：补 1 发弹药并叠 1 层「红温」（G4 起上限 9 层）。
        ctx.setCount('弹药', Math.min(12, ctx.count('弹药') + 1))
        ctx.setCount('红温', Math.min(ctx.grade >= 4 ? 9 : 6, ctx.count('红温') + 1))
      },
    },
    {
      action: 'e',
      apply: (ctx) => {
        const count = ctx.spend('火', 1)
        if (count > 0) {
          ctx.overload('火', count, count)
          // 每消耗 1 枚印记补充 12 发弹药。
          ctx.setCount('弹药', Math.min(12, ctx.count('弹药') + count * 12))
        }
      },
    },
    {
      action: 'r',
      apply: (ctx) => {
        // 可消耗 1 雷与 1 火；each element is spent independently when held.
        const spent = spendEach(ctx, ['雷', '火'], 1)
        overloadPerMark(ctx, spent)
        const marks = spent.reduce((sum, entry) => sum + entry.count, 0)
        if (marks > 0) {
          ctx.setCount('弹药', Math.min(12, ctx.count('弹药') + marks * 12))
          // 无限弹药：基础 5 秒/枚，G2 起每枚 +2 秒，至多 10 秒。
          ctx.setTimer('无限弹药', Math.min(10, marks * (5 + (ctx.grade >= 2 ? 2 : 0))))
        }
        // 6 层红温；G4 额外 3 层且上限 9 层。
        const cap = ctx.grade >= 4 ? 9 : 6
        ctx.setCount('红温', Math.min(cap, ctx.count('红温') + 6 + (ctx.grade >= 4 ? 3 : 0)))
      },
    },
    {
      action: 'x',
      apply: (ctx) => {
        const count = ctx.spend('雷', 1)
        if (count > 0) {
          ctx.overload('雷', count, count)
          ctx.setCount('弹药', Math.min(12, ctx.count('弹药') + count * 12))
        }
      },
    },
    {
      action: 'a',
      when: (ctx) => Boolean(ctx.action.form?.startsWith('103002-normal-enhanced-')),
      apply: (ctx) => {
        // 强化普攻消耗 1 发弹药；「无限弹药」期间不消耗。每段叠 1 层红温。
        if (!ctx.isActive('无限弹药')) {
          const ammo = ctx.count('弹药')
          if (ammo > 0) ctx.setCount('弹药', ammo - 1)
        }
        ctx.setCount('红温', Math.min(ctx.grade >= 4 ? 9 : 6, ctx.count('红温') + 1))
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
export const ROTATION_MARK_ELEMENTS = actionData.markElements as unknown as Record<
  string,
  string[]
>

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

export const ROTATION_MARK_AUDIT_EVENTS =
  actionData.markAuditEvents as unknown as Record<string, RotationMarkAuditEvent[]>
