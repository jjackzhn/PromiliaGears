import { useState } from 'react'
import {
  computeRotationTimelines,
  ROTATION_FPS,
  type RotationModeResult,
  type RotationTimedAction,
} from './model/rotationTimeline'

export interface RotationPartySlot {
  id: string
  name: string
}

interface RotationTimelinePanelProps {
  slots: Array<RotationPartySlot | null>
}

const SAMPLE_NOTATION = 'e|3ez|2eara|1raaaeszaaa'
const MODES: Array<{ key: 'full' | 'interrupt' | 'dodge'; label: string }> = [
  { key: 'full', label: '① 完整动画' },
  { key: 'interrupt', label: '② 允许技能取消' },
  { key: 'dodge', label: '③ 允许闪避取消' },
]

const seconds = (frames: number) => `${(frames / ROTATION_FPS).toFixed(2)}s`

function ActionCell({ action }: { action: RotationTimedAction }) {
  const tags: string[] = []
  if (action.autoX) tags.push('自动 x')
  if (action.derived) tags.push('a→z')
  if (action.notes.some((note) => note.includes('快速最大蓄力'))) tags.push('快速重击')
  return (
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
  )
}

function TimeCell({ action, mode }: { action: RotationTimedAction; mode: string }) {
  return (
    <td className={action.cancelled ? 'rotation-time is-cancelled' : 'rotation-time'}>
      <span>
        {action.startFrame}→{action.endFrame}
      </span>
      <small>
        {seconds(action.startFrame)}→{seconds(action.endFrame)}
      </small>
      {action.cancelled ? (
        <em>
          {mode} 提前 {action.savedFrames} 帧
        </em>
      ) : null}
    </td>
  )
}

function ModeSummary({ mode }: { mode: RotationModeResult }) {
  const labels: Record<string, string> = {
    full: '① 完整动画',
    interrupt: '② 允许技能取消',
    dodge: '③ 允许闪避取消',
  }
  return (
    <div className="rotation-total">
      <span>{labels[mode.mode]}</span>
      <b>{seconds(mode.totalFrames)}</b>
      <small>{mode.totalFrames} 帧</small>
    </div>
  )
}

export default function RotationTimelinePanel({ slots }: RotationTimelinePanelProps) {
  const [notation, setNotation] = useState(SAMPLE_NOTATION)
  const [error, setError] = useState<string | null>(null)
  const [computed, setComputed] = useState<{
    key: string
    result: ReturnType<typeof computeRotationTimelines>
  } | null>(null)
  const partyIds = slots.map((slot) => slot?.id ?? '')
  const partyKey = partyIds.join(',')
  // Changing either the party or the expression must invalidate an old result.
  const computeKey = `${partyKey}::${notation.replace(/\s+/g, '')}`

  const compute = () => {
    setError(null)
    if (slots.some((slot) => !slot)) {
      setComputed(null)
      setError('请先在编队中选满 3 名角色（顺序：源千代、诺诺、璐璐卡），| 后的数字对应编队位置。')
      return
    }
    try {
      const result = computeRotationTimelines(partyIds, notation)
      setComputed({ key: computeKey, result })
    } catch (reason: unknown) {
      setComputed(null)
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }

  const result = computed?.key === computeKey ? computed.result : null
  return (
    <section className="rotation-panel" aria-labelledby="rotation-title">
      <div className="rotation-head">
        <div>
          <span className="eyebrow">ROTATION</span>
          <h2 id="rotation-title">循环排轴</h2>
        </div>
        <div className="rotation-party" aria-label="当前编队顺序">
          {[0, 1, 2].map((index) => (
            <span key={index}>
              {index + 1} {slots[index]?.name ?? '未选择'}
            </span>
          ))}
        </div>
      </div>
      <p className="rotation-intro">
        用 <code>a</code> 普攻、<code>z</code> 最大蓄力重击、<code>e</code> 星鸣技、
        <code>r</code> 星决技、<code>x</code> 星携技、<code>s</code> 闪避，
        <code>|数字</code> 切换角色；按当前编队顺序（1–3）切换。循环排轴目前只支持源千代、诺诺、璐璐卡；
        <code>a3</code>/<code>z3</code> 可指定段数。星携技在冷却就绪时按入场/离场规范自动插入。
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
          计算时间轴
        </button>
      </div>
      {error ? (
        <p className="rotation-error" role="alert">
          {error}
        </p>
      ) : null}
      {result ? (
        <div className="rotation-result">
          <div className="rotation-normalized">
            <span>规范化输出</span>
            <code>{result.normalized}</code>
          </div>
          <div className="rotation-totals">
            {MODES.map((mode) => (
              <ModeSummary key={mode.key} mode={result.modes[mode.key]} />
            ))}
          </div>
          {result.notes.length ? (
            <ul className="rotation-notes">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
          <div className="rotation-table-wrap">
            <table className="rotation-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>动作</th>
                  <th>① 完整动画（帧 / 秒）</th>
                  <th>② 允许技能取消</th>
                  <th>③ 允许闪避取消</th>
                </tr>
              </thead>
              <tbody>
                {result.modes.full.actions.map((action, index) => (
                  <tr key={`${index}-${action.display}`}>
                    <td>{index + 1}</td>
                    <td>
                      <ActionCell action={action} />
                    </td>
                    {MODES.map((mode) => (
                      <TimeCell
                        key={mode.key}
                        action={result.modes[mode.key].actions[index]}
                        mode={mode.label}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="rotation-footnote">
            ① 每个动作（含自动 x 与 s）完整播完；② 忽略 s，允许非普攻技能在同一角色内按
            EventBridge 允许窗取消上一动作的剩余动画，取消点取 max(末次出伤帧, 允许窗起点)；
            ③ 在②的基础上允许 s 按 allowDodge 取消。带 ✂ 的单元格显示被提前结束的帧数；
            未列出的窗口按不能取消处理。
          </p>
        </div>
      ) : null}
    </section>
  )
}
