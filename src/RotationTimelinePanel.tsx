import { useEffect, useState } from 'react'
import {
  computeRotationCombat,
  type RotationCombatResult,
  type RotationDamageAction,
  type RotationDamageSegment,
} from './model/rotationCombat'
import { formatPercentNumber } from './model/comboFormat'
import { ROTATION_MARK_CAP } from './model/rotationMarkRules'
import { ROTATION_FPS, type RotationTimelineMode } from './model/rotationTimeline'
import type { Dataset, TeamSolution } from './model/types'
import { elementStyle } from './elementPalette'

interface RotationTimelinePanelProps {
  dataset: Dataset
  solution: TeamSolution
  initialNotation?: string
  onClose: () => void
}

const MODES: Array<{ key: RotationTimelineMode; label: string }> = [
  { key: 'full', label: '① 不额外取消' },
  { key: 'interrupt', label: '② 允许技能取消' },
  { key: 'dodge', label: '③ 允许闪避取消' },
]

const MODE_LABELS: Record<RotationTimelineMode, string> = {
  full: '① 不额外取消',
  interrupt: '② 允许技能取消',
  dodge: '③ 允许闪避取消',
}

const seconds = (frames: number) => `${(frames / 60).toFixed(2)}s`
const formatDamage = (value: number) => Math.round(value).toLocaleString('zh-CN')

function ActionCell({ action }: { action: RotationDamageAction }) {
  const tags: string[] = []
  if (action.autoX) tags.push('自动 x')
  if (action.derived) tags.push('a→z')
  if (action.switchSafe) tags.push('切换不打断')
  if (action.notes.some((note) => note.includes('快速最大蓄力'))) tags.push('快速重击')
  const timeStopFrames =
    action.timeStops?.reduce((sum, stop) => sum + stop.frames, 0) ?? 0
  if (timeStopFrames > 0) tags.push(`停时 ${timeStopFrames} 帧`)
  return (
    <>
      <div className="rotation-action">
        <span>
          {action.charName} · <b>{action.display}</b>
        </span>
        {tags.map((tag) => (
          <i className="rotation-tag" key={tag}>
            {tag}
          </i>
        ))}
      </div>
      {action.notes.map((note) => (
        <div className="rotation-action-note" key={note}>
          {note}
        </div>
      ))}
    </>
  )
}

function TimeCell({ action }: { action: RotationDamageAction }) {
  const effectiveFrames = action.endFrame - action.startFrame
  const coveragePercent = action.breakCoverage * 100
  const coverageLabel = coveragePercent.toFixed(
    Math.abs(coveragePercent - Math.round(coveragePercent)) < 0.05 ? 0 : 1,
  )
  const partialBreak = action.breakCoverage > 0 && action.breakCoverage < 1
  const groups = partialBreak ? groupDamageSegments(action.damageSegments) : []
  return (
    <td className={action.cancelled ? 'rotation-time is-cancelled' : 'rotation-time'}>
      <span>
        {action.startFrame}→{action.endFrame}
        <i className="rotation-duration">（{effectiveFrames} 帧）</i>
      </span>
      <small>
        {seconds(action.startFrame)}→{seconds(action.endFrame)}
        <i className="rotation-duration">（{seconds(effectiveFrames)}）</i>
      </small>
      {action.cancelled ? (
        <em>提前 {action.savedFrames} 帧</em>
      ) : null}
      {action.breakCoverage > 0 ? (
        <i className="rotation-break-flag">
          破坏覆盖 {coverageLabel}%
        </i>
      ) : null}
      {partialBreak && action.damageSegments.length > 0 ? (
        <div
          className="rotation-segments"
          aria-label={`伤害段破韧覆盖（按倍率加权 ${coverageLabel}%）`}
        >
          <span className="rotation-segments-label">伤害段：</span>
          {groups.map((group, index) => [
            index > 0 ? (
              <span className="rotation-segment-plus" key={`plus-${group.firstIndex}`}>
                {' + '}
              </span>
            ) : null,
            <span
              key={`group-${group.firstIndex}`}
              className={`rotation-segment ${group.covered ? 'is-covered' : 'is-uncovered'}`}
              data-covered={group.covered ? 'true' : 'false'}
              title={
                group.count === 1
                  ? `第 ${group.firstIndex} 段 · ${formatPercentNumber(group.multiplier)}% · 帧 ${group.frame} · ${
                      group.covered ? '已覆盖' : '未覆盖'
                    }`
                  : `第 ${group.firstIndex}–${group.lastIndex} 段 · ${formatPercentNumber(group.multiplier)}%×${group.count} · 帧 ${group.frames.join('、')} · ${
                      group.covered ? '已覆盖' : '未覆盖'
                    }`
              }
            >
              {formatPercentNumber(group.multiplier)}%
              {group.count > 1 ? (
                <small className="rotation-hit-count">×{group.count}</small>
              ) : null}
            </span>,
          ])}
        </div>
      ) : null}
    </td>
  )
}

interface DamageSegmentGroup {
  firstIndex: number
  lastIndex: number
  multiplier: number
  count: number
  covered: boolean
  frame: number
  frames: number[]
}

/**
 * Fold consecutive hits with the same multiplier only when they also share a
 * hit frame (and therefore the same break coverage).  This matches the
 * simplified 「技能倍率」 expression, except hits with different frames stay
 * separate so every segment can carry its own coverage colour.
 */
function groupDamageSegments(segments: RotationDamageSegment[]): DamageSegmentGroup[] {
  const groups: DamageSegmentGroup[] = []
  for (const segment of segments) {
    const previous = groups[groups.length - 1]
    if (
      previous &&
      previous.covered === segment.covered &&
      previous.multiplier === segment.multiplier &&
      previous.frame === segment.frame
    ) {
      previous.lastIndex = segment.index
      previous.count += 1
      previous.frames.push(segment.frame)
    } else {
      groups.push({
        firstIndex: segment.index,
        lastIndex: segment.index,
        multiplier: segment.multiplier,
        count: 1,
        covered: segment.covered,
        frame: segment.frame,
        frames: [segment.frame],
      })
    }
  }
  return groups
}

function MarksCell({ action }: { action: RotationDamageAction }) {
  const marks = action.marks.filter(
    (mark) => mark.before > 0 || mark.after > 0 || (mark.overflow ?? 0) > 0,
  )
  return (
    <td className="rotation-marks">
      {marks.length === 0
        ? '—'
        : marks.map((mark) => (
            <div className="rotation-mark-row" key={mark.element}>
              <span
                className="character-element rotation-mark-badge"
                style={elementStyle(mark.element)}
                title={`${mark.element}印记（持有上限 ${ROTATION_MARK_CAP}）`}
              >
                {mark.element}
              </span>
              <span className="rotation-mark-count">
                {mark.before === mark.after ? mark.after : `${mark.before}→${mark.after}`}
              </span>
              {mark.overflow && mark.overflow > 0 ? (
                <span
                  className="rotation-mark-overflow"
                  title={`已达到 ${mark.element}印记上限 ${ROTATION_MARK_CAP}，本动作溢出 ${mark.overflow} 枚`}
                >
                  溢出 {mark.overflow}
                </span>
              ) : null}
            </div>
          ))}
    </td>
  )
}

export default function RotationTimelinePanel({
  dataset,
  solution,
  initialNotation = '',
  onClose,
}: RotationTimelinePanelProps) {
  const [notation, setNotation] = useState(initialNotation)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<RotationTimelineMode>('full')
  const [computed, setComputed] = useState<{
    key: string
    result: RotationCombatResult
  } | null>(null)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const partyIds = solution.members.map((member) => member.characterId)
  const partyNames = partyIds.map(
    (id) => dataset.characters.find((character) => character.id === id)?.name ?? id,
  )
  const computeKey = `${partyIds.join(',')}::${notation.replace(/\s+/g, '')}`
  const result = computed?.key === computeKey ? computed.result : null

  const compute = () => {
    setError(null)
    if (!notation.trim()) {
      setComputed(null)
      setError('请输入循环表达式')
      return
    }
    try {
      const next = computeRotationCombat(dataset, solution.members, notation)
      setComputed({ key: computeKey, result: next })
    } catch (reason: unknown) {
      setComputed(null)
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }

  const selected = result?.modes[mode] ?? null
  const longestBreakWallSeconds = selected?.breakWindows.length
    ? Math.max(
        ...selected.breakWindows.map(
          (window) => (window.endFrame - window.startFrame) / ROTATION_FPS,
        ),
      )
    : 0
  return (
    <div
      className="rotation-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="rotation-panel rotation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rotation-title"
      >
        <div className="rotation-head">
          <div>
            <span className="eyebrow">ROTATION</span>
            <h2 id="rotation-title">循环排轴</h2>
          </div>
          <div className="rotation-head-actions">
            <div className="rotation-party" aria-label="当前编队顺序">
              {partyNames.map((name, index) => (
                <span key={`${partyIds[index]}-${index}`}>
                  {index + 1} {name}
                </span>
              ))}
            </div>
            <button type="button" className="rotation-close" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <p className="rotation-intro">
          用 <code>a</code> 普攻、<code>z</code> 最大蓄力重击、<code>e</code> 星鸣技、
          <code>r</code> 星决技、<code>x</code> 星携技、<code>s</code> 闪避，
          <code>|数字</code> 切换角色；<code>^</code> 标记架势破坏点（破坏后 11 秒）。
          <code>a3</code>/<code>z3</code> 可指定段数。星携技在冷却就绪时按入场/离场规范自动插入。
          切换有 24 帧冷却；闪避最多连续 3 次，用尽后 1 秒冷却，超出会报错。
          计算时按实际动作序列重算“可永续”和“条件”buff 的触发与覆盖，并应用本方案的配装。
          当前支持数据集中全部 24 名角色；缺少专属派生/资源规则的角色按基础动作结算。
        </p>
        <div className="rotation-input-row">
          <textarea
            className="rotation-input"
            value={notation}
            onChange={(event) => setNotation(event.target.value)}
            rows={2}
            spellCheck={false}
            aria-label="循环表达式"
            placeholder="例如 e|3ez|2eara|1raaaeszaaa"
          />
          <button type="button" className="rotation-calc" onClick={compute}>
            计算循环
          </button>
        </div>
        <div className="rotation-mode-row" role="group" aria-label="时间轴口径">
          <span>时间轴口径</span>
          {MODES.map((item) => (
            <button
              type="button"
              key={item.key}
              className={`rotation-mode ${mode === item.key ? 'is-active' : ''}`}
              aria-pressed={mode === item.key}
              onClick={() => setMode(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {error ? (
          <p className="rotation-error" role="alert">
            {error}
          </p>
        ) : null}
        {result && selected ? (
          <div className="rotation-result">
            <div className="rotation-normalized">
              <span>规范化输出</span>
              <code>{result.normalized}</code>
            </div>
            <div className="rotation-totals">
              <div className="rotation-total">
                <span>{MODE_LABELS[mode]} · 循环总时长</span>
                <b>{seconds(selected.totalFrames)}</b>
                <small>
                  {selected.totalFrames} 帧
                  {selected.pausedFrames > 0
                    ? ` · 停时 ${selected.pausedFrames} 帧 · 游戏计时 ${seconds(selected.gameFrames)}`
                    : ''}
                </small>
              </div>
              <div className="rotation-total">
                <span>循环总伤</span>
                <b>{formatDamage(selected.totalDamage)}</b>
                <small>本方案配装 · 实际动作序列 buff 覆盖</small>
              </div>
              <div className="rotation-total">
                <span>架势破坏窗口</span>
                <b>{selected.breakWindows.length ? `${selected.breakWindows.length} 段` : '未破坏'}</b>
                <small>
                  {selected.breakWindows.length
                    ? `游戏计时 11 秒 · wall 最长 ${longestBreakWallSeconds.toFixed(2)} 秒；伤害 ×1.5 并按窗口计入 break 类效果`
                    : '未标记 ^ 时整段循环视为未破坏'}
                </small>
              </div>
            </div>
            <div className="rotation-table-wrap">
              <table className="rotation-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>动作</th>
                    <th>时间（帧 / 秒）</th>
                    <th>印记</th>
                    <th>伤害</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.actions.map((action, index) => (
                    <tr key={`${index}-${action.display}`}>
                      <td>{index + 1}</td>
                      <td>
                        <ActionCell action={action} />
                      </td>
                      <TimeCell action={action} />
                      <MarksCell action={action} />
                      <td className="rotation-damage">{formatDamage(action.damage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rotation-footnote">
              {MODE_LABELS[mode]}：所有口径都以“允许执行任何操作”的时间点作为动作的自然可接续点
              （位于末次命中后、早于完整动画结束）；① 不额外取消；② 忽略 s，允许非普攻技能在同一
              角色内按 EventBridge 允许窗更早接续；③ 在②基础上允许 s 按 allowDodge 提前取消。
              括号内为该动作有效耗帧/耗时（被取消时仍显示动作完整占用，节省帧数见“提前”标注）。
              <br />
              <code>^</code> 标记的架势破坏持续 11 秒；存在时伤害 ×1.5，并计入 break 类效果，不存在时
              整段循环视为未破坏。伤害按本方案配装、以实际动作序列的 buff 触发与覆盖率计算；印记列
              以带颜色的元素圆标显示各类印记的前后数量（每种上限 5，溢出时当行标「溢出 N」）。源千代
              鬼手协击并入对应普攻段并注明消耗业火层数，诺诺与璐璐卡消耗印记时计入对应超限伤害。
              破坏覆盖率按各伤害段的倍率加权计算，不是段数占比；只被部分覆盖的动作会以简化分段表达式
              列出逐段倍率（同倍率且同帧命中折叠为 ×N），紫色为已覆盖段、灰色为未覆盖段；无命中帧的
              数据按末次命中帧等距插值。
              <br />
              源千代/诺诺/璐璐卡的部分动作（如星决技）有客户端“大招时停”：动画与 wall 时间继续，但
              localTimeScale 归零，破坏状态和 buff 持续时间按游戏计时暂停；切换/闪避/星携技的冷却
              走 globalTime，不受停时影响。
            </p>
          </div>
        ) : null}
      </section>
    </div>
  )
}
