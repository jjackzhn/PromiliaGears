import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import { MarqueeText } from './MarqueeText'
import RotationTimelinePanel from './RotationTimelinePanel'
import { hasDefaultNonFullCoverageTag } from './model/buffTags'
import {
  comboMultiplierDisplay,
  comboMultiplierLabel,
  fullComboMultiplierDisplay,
} from './model/comboFormat'
import type { ComboMultiplierDisplay } from './model/comboFormat'
import { loadDataset } from './model/dataset'
import {
  compatibleSouls,
  fixedStats,
  skillLevelsAtRank,
  soulElementCompatible,
} from './model/loadout'
import { characterIntrinsicBuffs } from './model/optimize'
import {
  componentShares,
  finalStats,
  multiplierZoneRows,
  targetDefense,
} from './model/stats'
import { providedBuffViews } from './model/team'
import type {
  BuffTag,
  Candidate,
  Character,
  ComboDamageResult,
  ComboElementDamage,
  ComboMarkDamage,
  ComboMarkPart,
  Dataset,
  MultiplierZoneRow,
  OptimizeMode,
  OptimizeRequest,
  OptimizeResponse,
  Soul,
  TeamBuffView,
  TeamSolveResponse,
} from './model/types'

const BASE = import.meta.env.BASE_URL

// Sampled from the in-game element marks.
const ELEMENT_COLOR: Record<string, string> = {
  火: '#ff6363',
  风: '#ff9637',
  地: '#ce875a',
  木: '#a2db52',
  冰: '#5ad7d3',
  水: '#68beff',
  雷: '#708bff',
  光: '#e1ca29',
  暗: '#8b64d9',
  无: '#cbd5e1',
}

const RARITY_LABEL: Record<number, string> = { 4: '四星', 5: '五星' }

// 大月卡（付费战令）灵子，按名称固定标记。
const DELUXE_SOUL_IDS = new Set(['10237', '10238', '10239', '10240', '10241'])

// Fixed level stops.  Rank IX stops before the three level-100 ascensions;
// rank XII includes all twelve ranks.
const LEVEL_STOPS = [
  { level: 60, rankLimit: 5, rankLabel: 'V', label: 'Lv.60', valueLabel: 'Lv.60' },
  { level: 70, rankLimit: 6, rankLabel: 'VI', label: 'Lv.70', valueLabel: 'Lv.70' },
  { level: 80, rankLimit: 7, rankLabel: 'VII', label: 'Lv.80', valueLabel: 'Lv.80' },
  { level: 90, rankLimit: 8, rankLabel: 'VIII', label: 'Lv.90', valueLabel: 'Lv.90' },
  { level: 100, rankLimit: 9, rankLabel: 'IX', label: 'Lv.100', valueLabel: 'Lv.100' },
  { level: 100, rankLimit: 12, rankLabel: 'XII', label: 'Lv.100', valueLabel: 'Lv.100+' },
] as const

interface TeamSlotState {
  characterId: string
  levelIndex: number
  grade: number
  soulId: string | null
  soulStar: number
  forceFourPiece: boolean
  /** Per-character "计入条件buff": yellow-tagged buffs count when enabled. */
  includeConditionalBuffs: boolean
  /** Keys of yellow-tagged buffs explicitly treated as full coverage. */
  fullCoverageBuffKeys: string[]
  result: OptimizeResponse | null
}

interface ConditionalBuffOption {
  key: string
  label: string
  value: string
  source: string
  tags?: BuffTag[]
}

function emptySlot(): TeamSlotState {
  return {
    characterId: '',
    levelIndex: LEVEL_STOPS.length - 1,
    grade: 0,
    soulId: null,
    soulStar: 0,
    forceFourPiece: false,
    includeConditionalBuffs: false,
    fullCoverageBuffKeys: [],
    result: null,
  }
}

function formatInt(value: number): string {
  return Math.round(value).toLocaleString('zh-CN')
}

function formatPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`
}

function comboLabel(name: string, category: string): string {
  const prefix = `${category} · `
  return name.startsWith(prefix) ? name.slice(prefix.length) : name
}

function markPlanLabel(plans: ComboMarkPart[][]): string {
  return plans
    .map((plan) => plan.map((part) => `${part.count}${part.element}`).join('+'))
    .join(' / ')
}

function markGainLabel(parts: ComboMarkPart[]): string {
  return parts
    .map((part) =>
      part.element === '上次' ? `${part.count}枚上次印记` : `${part.count}${part.element}`,
    )
    .join('+')
}

function comboMarkLabel(combo: ComboDamageResult): string {
  const parts: string[] = []
  if (combo.conditionals.length > 0) parts.push('条件')
  if (combo.markMax > 0) {
    parts.push(
      `消耗 ${
        combo.markPlans.length > 0 ? markPlanLabel(combo.markPlans) : combo.markMax
      }`,
    )
  }
  if (combo.markGainParts.length > 0) {
    parts.push(`生成 ${markGainLabel(combo.markGainParts)}`)
  } else if (combo.markGain > 0) {
    parts.push(`生成 ${combo.markGain}`)
  }
  return parts.length > 0 ? parts.join(' · ') : '—'
}

function ComboElements({ elements }: { elements: ComboElementDamage[] }) {
  return (
    <span className="combo-elements">
      {elements.map((entry) => (
        <span
          className="combo-element"
          key={entry.element}
          style={elementStyle(entry.element)}
          title={`${entry.element}属性 ${(entry.share * 100).toFixed(0)}%`}
        >
          {entry.element}
          {entry.share < 0.999 ? <i>{Math.round(entry.share * 100)}%</i> : null}
        </span>
      ))}
    </span>
  )
}

function ComboElementTable({
  elements,
  marks = [],
  totalDamage,
}: {
  elements: ComboElementDamage[]
  marks?: ComboMarkDamage[]
  /** When set, every row's share is computed against this total (direct + overload). */
  totalDamage?: number
}) {
  const shareOf = (damage: number, fallback: number) =>
    totalDamage && totalDamage > 0 ? damage / totalDamage : fallback
  return (
    <table className="skill-element-table">
      <thead>
        <tr>
          <th>元素</th>
          <th>占比</th>
          <th>倍率</th>
          <th>属性系数</th>
          <th>伤害</th>
        </tr>
      </thead>
      <tbody>
        {elements.map((entry) => (
          <tr key={`direct-${entry.element}`}>
            <td>
              <span className="combo-element" style={elementStyle(entry.element)}>
                {entry.element}
              </span>
              <i className="damage-kind is-direct">直伤</i>
            </td>
            <td>{(shareOf(entry.damage, entry.share) * 100).toFixed(0)}%</td>
            <td>{entry.multiplier.toFixed(1)}%</td>
            <td>
              ×{entry.elementFactor.toFixed(3)}
              {entry.elementBonus !== 0 ? (
                <small>（{entry.elementBonus > 0 ? '+' : ''}{entry.elementBonus.toFixed(0)}%）</small>
              ) : null}
            </td>
            <td>{formatInt(entry.damage)}</td>
          </tr>
        ))}
        {marks.map((entry, index) => {
          const share =
            totalDamage && totalDamage > 0 ? entry.damage / totalDamage : null
          return (
            <tr key={`mark-${entry.element}-${entry.count}-${index}`} className="is-overload-row">
              <td>
                <span className="combo-element" style={elementStyle(entry.element)}>
                  {entry.element}
                </span>
                <i className="damage-kind is-overload">超限</i>
              </td>
              <td>{share === null ? '—' : `${(share * 100).toFixed(0)}%`}</td>
              <td>{entry.multiplier.toFixed(1)}%</td>
              <td>
                ×{entry.elementFactor.toFixed(3)}
                {entry.elementBonus !== 0 ? (
                  <small>（{entry.elementBonus > 0 ? '+' : ''}{entry.elementBonus.toFixed(0)}%）</small>
                ) : null}
              </td>
              <td>{formatInt(entry.damage)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function BuffTags({ tags }: { tags?: BuffTag[] }) {
  if (!tags?.length) return null
  return (
    <span className="buff-tags">
      {tags.map((tag, index) => (
        <i className={`buff-tag is-${tag.kind}`} key={`${tag.kind}-${tag.label}-${index}`}>
          {tag.label}
        </i>
      ))}
    </span>
  )
}

const BREAK_BUFF_NOTE = '失衡期buff当前未计算'

function hasBreakTag(buffs: Array<{ tags?: BuffTag[] }>): boolean {
  return buffs.some((buff) => buff.tags?.some((tag) => tag.kind === 'break'))
}

function BreakNote() {
  return <small className="break-note">{BREAK_BUFF_NOTE}</small>
}

function ComboMultiplierValue({ display }: { display: ComboMultiplierDisplay }) {
  return (
    <span className="combo-multiplier-display">
      {display.tokens.map((token, index) =>
        token.muted ? (
          <small className="hit-count" key={`count-${index}`}>
            {token.text}
          </small>
        ) : (
          token.text
        ),
      )}
      <span className="combo-multiplier-arrow"> → </span>
      <b className="combo-multiplier-total">{display.total}</b>
    </span>
  )
}

function SkillTooltip({
  combo,
  maxHeight,
}: {
  combo: ComboDamageResult
  maxHeight?: number
}) {
  const factors = combo.factors
  const fullChanged =
    combo.fullMultiplier !== combo.multiplier ||
    combo.conditionals.length > 0 ||
    combo.markDamage > 0
  const baseBuffs = combo.buffs.filter((buff) => buff.scope === 'base')
  const fullBuffs = combo.buffs.filter((buff) => buff.scope === 'full')
  const showEffectiveBreakNote = !combo.breakBurst && hasBreakTag(combo.buffs)
  const showTeamBreakNote = !combo.breakBurst

  return (
    <div className="skill-tooltip" role="tooltip" style={maxHeight ? { maxHeight } : undefined}>
      <div className="skill-tooltip-head">
        <div>
          <span className="skill-tooltip-category">{combo.category}</span>
          <b>{comboLabel(combo.name, combo.category)}</b>
        </div>
        <strong>{combo.multiplier.toFixed(1)}%</strong>
      </div>
      <ComboElements elements={combo.elements} />
      {combo.markGain > 0 ? (
        <div className="skill-gain-line">
          <span>生成印记</span>
          <b>
            {combo.markGainParts.length > 0
              ? markGainLabel(combo.markGainParts)
              : combo.markGain}
          </b>
        </div>
      ) : null}

      <h5>乘区明细</h5>
      <div className="skill-factor-list">
        <div>
          <span>基础属性</span>
          <b>
            {factors.basis} {formatInt(factors.basisValue)}
          </b>
        </div>
        <div>
          <span>{comboMultiplierLabel(combo.hitCount)}</span>
          <ComboMultiplierValue display={comboMultiplierDisplay(combo)} />
        </div>
        <div>
          <span>防御系数</span>
          <b>×{factors.defenseFactor.toFixed(3)}</b>
        </div>
        <div>
          <span>等级压制</span>
          <b>×{factors.levelFactor.toFixed(3)}</b>
        </div>
        {factors.breakFactor !== 1 ? (
          <div>
            <span>架势破坏</span>
            <b>×{factors.breakFactor.toFixed(3)}</b>
          </div>
        ) : null}
        <div>
          <span>属性系数</span>
          <b>×{factors.elementFactor.toFixed(3)}</b>
        </div>
        <div>
          <span>通用系数</span>
          <b>×{factors.generalFactor.toFixed(3)}</b>
        </div>
        <div>
          <span>超限强度系数</span>
          <b>×{factors.strengthFactor.toFixed(3)}</b>
        </div>
        <div>
          <span>暴击期望</span>
          <b>
            ×{factors.critFactor.toFixed(3)}
            <small>
              （{(factors.critRate * 100).toFixed(1)}% /{' '}
              {(factors.critMult * 100).toFixed(0)}%）
            </small>
          </b>
        </div>
        <div className="is-total is-expected">
          <span>期望伤害</span>
          <b>{formatInt(combo.baseDamage)}</b>
        </div>
      </div>

      <h5>元素构成</h5>
      <ComboElementTable elements={combo.elements} />

      {fullChanged ? (
        <>
          <h5>满印记 / 条件触发</h5>
          <div className="skill-factor-list">
            <div>
              <span>满印记倍率</span>
              <ComboMultiplierValue display={fullComboMultiplierDisplay(combo)} />
            </div>
            {combo.markDamage > 0 ? (
              <>
                <div>
                  <span>超限会心期望</span>
                  <b>
                    ×{combo.overloadCritFactor.toFixed(3)}
                    <small>
                      （{(combo.overloadCritRate * 100).toFixed(1)}% /{' '}
                      {(combo.overloadCritMult * 100).toFixed(0)}%）
                    </small>
                  </b>
                </div>
                <div>
                  <span>消耗印记</span>
                  <b>
                    {combo.markPlan
                      .map((part) => `${part.count}枚${part.element}`)
                      .join(' + ')}
                  </b>
                </div>
                <div>
                  <span>超限伤害</span>
                  <b>{formatInt(combo.markDamage)}</b>
                </div>
              </>
            ) : null}
            {combo.conditionals.map((condition) => (
              <div key={condition} className="is-condition">
                <span>条件</span>
                <b>{condition}</b>
              </div>
            ))}
            <div className="is-total is-full-damage">
              <span>满印记伤害</span>
              <b>{formatInt(combo.fullDamage)}</b>
            </div>
          </div>
          <ComboElementTable
            elements={combo.fullElements}
            marks={combo.markBreakdown}
            totalDamage={combo.fullDamage}
          />
        </>
      ) : null}

      <h5 className="skill-tooltip-heading">
        <span>有效 buff</span>
        {showEffectiveBreakNote ? <BreakNote /> : null}
      </h5>
      {combo.buffs.length === 0 ? (
        <p className="skill-tooltip-empty">当前装备没有可展示的增益效果。</p>
      ) : (
        <div className="skill-buff-list">
          {[...baseBuffs, ...fullBuffs].map((buff, index) => (
            <div className="skill-buff-card" key={`${buff.label}-${buff.source}-${index}`}>
              <MarqueeText className="skill-buff-card-name" title={buff.label}>
                {buff.scope === 'full' ? <i className="is-full">满</i> : null}
                {buff.label}
              </MarqueeText>
              <b className="skill-buff-card-value">{buff.value}</b>
              <MarqueeText className="skill-buff-card-source" title={buff.source}>
                {buff.source}
              </MarqueeText>
              <BuffTags tags={buff.tags} />
            </div>
          ))}
        </div>
      )}
      {combo.teamBuffs?.length ? (
        <>
          <h5 className="skill-tooltip-heading">
            <span>队友拐力</span>
            {showTeamBreakNote ? <BreakNote /> : null}
          </h5>
          <div className="skill-buff-list">
            {combo.teamBuffs.map((buff, index) => (
              <div
                className="skill-buff-card is-team"
                key={`team-${buff.label}-${buff.source}-${index}`}
              >
                <MarqueeText className="skill-buff-card-name" title={buff.label}>
                  {buff.label}
                </MarqueeText>
                <b className="skill-buff-card-value">{buff.value}</b>
                <MarqueeText className="skill-buff-card-source" title={buff.source}>
                  {buff.source}
                </MarqueeText>
                <BuffTags tags={buff.tags} />
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}


function elementStyle(element: string): CSSProperties {
  const color = ELEMENT_COLOR[element] ?? '#cbd5e1'
  return { color, borderColor: `${color}55`, background: `${color}14` }
}

function avatarUrl(character: Character): string {
  return `${BASE}avatars/${character.id}.webp`
}

function CharacterElementBadges({
  character,
  className = '',
}: {
  character: Character
  className?: string
}) {
  const elements = [character.mainElement, character.subElement].filter(
    (element, index, list): element is string =>
      Boolean(element) && list.indexOf(element) === index,
  )
  return (
    <span className={`character-elements ${className}`} title={elements.join('·')}>
      {elements.map((element) => (
        <span className="character-element" style={elementStyle(element)} key={element}>
          {element}
        </span>
      ))}
    </span>
  )
}

function equipmentUrl(id: string): string {
  return `${BASE}equipment/${id}.webp`
}

function soulUrl(soul: Soul): string {
  return `${BASE}souls/${soul.id}.webp`
}

function soulTags(soul: Soul, character: Character): string[] {
  const tags: string[] = []
  if (character.signatureSoulId === soul.id) tags.push('专武')
  if (character.fourStarSignatureSoulId === soul.id) tags.push('四星专武')
  if (DELUXE_SOUL_IDS.has(soul.id)) tags.push('大月卡')
  return tags
}

/** 专武 > 大月卡 > 其他五星 > 四星专武 > 其他四星 */
function soulPriority(soul: Soul, character: Character): number {
  if (character.signatureSoulId === soul.id) return 0
  if (DELUXE_SOUL_IDS.has(soul.id)) return 1
  if (soul.rarity >= 5) return 2
  if (character.fourStarSignatureSoulId === soul.id) return 3
  return 4
}

type WorkerMessage =
  | { type: 'progress'; done: number; total: number; seq?: number }
  | { type: 'result'; result: OptimizeResponse; seq?: number }
  | { type: 'team-progress'; slot: number; done: number; total: number; seq?: number }
  | { type: 'team-result'; result: TeamSolveResponse; seq?: number }
  | { type: 'error'; message: string; seq?: number }

interface AffixHoverPayload {
  id: string
  level: number
  scope: '单件' | '合计'
}

interface AffixTooltipState {
  name: string
  level: number
  maxLevel: number
  desc: string
  scope: '单件' | '合计'
  hasLv10Passive: boolean
  x: number
  y: number
}

interface SkillTooltipState {
  combo: ComboDamageResult
  x: number
  y: number
}

interface ResultCardProps {
  candidate: Candidate
  rank: number
  bestScore: number
  character: Character
  dataset: Dataset
  scoreCaption?: string
  teamBuffs?: TeamBuffView[]
  providedBuffs?: TeamBuffView[]
  breakBurst?: boolean
  customRotationActive?: boolean
  onOpenRotation?: () => void
  expanded: boolean
  onToggle: () => void
  onEntryHover: (entry: AffixHoverPayload, event: ReactMouseEvent<HTMLElement>) => void
  onEntryLeave: () => void
  onSkillHover: (combo: ComboDamageResult, event: ReactMouseEvent<HTMLElement>) => void
  onSkillLeave: () => void
}

function ResultCard({
  candidate,
  rank,
  bestScore,
  character,
  dataset,
  scoreCaption = '伤害指数',
  teamBuffs = [],
  providedBuffs = [],
  breakBurst = false,
  customRotationActive = false,
  onOpenRotation,
  expanded,
  onToggle,
  onEntryHover,
  onEntryLeave,
  onSkillHover,
  onSkillLeave,
}: ResultCardProps) {
  const [detailsOpen, setDetailsOpen] = useState(true)
  const displayScore = candidate.teamScore ?? candidate.score
  const relative = bestScore > 0 ? (displayScore / bestScore) * 100 : 100
  const compositionShares = componentShares(candidate.components)
  const hasComposition = compositionShares.some((share) => share > 0)
  const panelStats = candidate.baseStats ?? candidate.stats
  const teamStats = candidate.stats
  const statCell = (
    label: string,
    baseValue: number,
    currentValue: number,
    format: (value: number) => string,
  ) => {
    const delta = Math.max(0, currentValue - baseValue)
    return (
      <div>
        <span>{label}</span>
        <b>
          {format(currentValue)}
          {delta > 0.00001 ? (
            <em className="team-delta">(+{format(delta)})</em>
          ) : null}
        </b>
      </div>
    )
  }
  const baseAllElement = panelStats.allElement ?? 0
  const currentAllElement = teamStats.allElement ?? 0
  const elementNames = [character.mainElement, character.subElement]
    .filter((element): element is string => Boolean(element))
    .filter((element, index, list) => list.indexOf(element) === index)
  const equipmentBuffs = (candidate.buffs ?? []).filter(
    (buff) =>
      buff.kind !== 'main' &&
      !(
        Number.isFinite(Number.parseFloat(buff.value)) &&
        Number.parseFloat(buff.value) === 0
      ),
  )
  const showTeamBreakNote = !breakBurst
  const showProvidedBreakNote = !breakBurst
  const setDetails = candidate.setBonuses.map((bonus) => {
    const set = dataset.sets.find((entry) => entry.id === bonus.setId)
    return {
      ...bonus,
      descriptions: set ? set.effects.filter((effect) => effect.pieces <= bonus.pieces) : [],
    }
  })
  const equippedSets = [...candidate.equippedSets].sort((left, right) => {
    const activeDelta = Number(right.pieces >= 2) - Number(left.pieces >= 2)
    return activeDelta || right.pieces - left.pieces
  })
  const zoneSelfRaw = candidate.baseRawStats ?? candidate.rawStats ?? []
  const zoneTotalRaw = candidate.rawStats ?? zoneSelfRaw
  const zoneRows =
    zoneSelfRaw.length && zoneTotalRaw.length
      ? multiplierZoneRows(character, zoneSelfRaw, zoneTotalRaw)
      : []
  const formatZoneValue = (row: MultiplierZoneRow, value: number) =>
    row.format === 'number' ? formatInt(value) : `${value.toFixed(1)}%`

  return (
    <article
      className={`result-card ${rank === 1 ? 'is-best' : ''} ${
        expanded ? 'is-open' : 'is-collapsed'
      }`}
      onClick={expanded ? undefined : onToggle}
      role={expanded ? undefined : 'button'}
      tabIndex={expanded ? undefined : 0}
      onKeyDown={
        expanded
          ? undefined
          : (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onToggle()
              }
            }
      }
    >
      <header
        className={`result-head ${expanded ? 'is-clickable' : ''}`}
        onClick={expanded ? onToggle : undefined}
        role={expanded ? 'button' : undefined}
        tabIndex={expanded ? 0 : undefined}
        onKeyDown={
          expanded
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onToggle()
                }
              }
            : undefined
        }
        title={expanded ? '点击标题栏收起' : undefined}
      >
        <div className="rank-badge">
          <span className="rank-hash">#</span>
          <span>{rank}</span>
        </div>
        <div className="result-title">
          <h3>{rank === 1 ? '最高期望组合' : `备选方案 ${rank}`}</h3>
          <div className="set-badges">
            {equippedSets.length === 0 ? (
              <span className="set-badge muted">无套装联动</span>
            ) : (
              equippedSets.map((bonus) => (
                <span
                  className={`set-badge ${bonus.pieces < 2 ? 'is-inactive' : ''}`}
                  key={bonus.setId}
                >
                  {bonus.name}
                  <b>{bonus.pieces}件</b>
                </span>
              ))
            )}
          </div>
          {!expanded ? (
            <div className="head-equipment">
              {candidate.items.map(({ slot, slotName, item }) => (
                <span
                  className="head-equipment-icon"
                  key={`${slot}-${item.id}`}
                  title={`${slotName}·${item.name}`}
                >
                  <img src={equipmentUrl(item.id)} alt="" loading="lazy" />
                </span>
              ))}
              <span className="head-expand-hint">点击任意处展开</span>
            </div>
          ) : null}
        </div>
        <div className="result-head-actions">
          {onOpenRotation ? (
            <button
              type="button"
              className="rotation-open"
              onKeyDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation()
                onOpenRotation()
              }}
            >
              试算自定义循环
            </button>
          ) : null}
          <div className="score-block">
            <div className="score-value">{formatInt(displayScore)}</div>
            <div className="score-caption">
              {scoreCaption} · {relative.toFixed(2)}%
            </div>
          </div>
        </div>
      </header>

      <div className="equipment-list">
        {candidate.items.map(({ slot, slotName, item }) => (
          <div className="equipment-row" key={`${slot}-${item.id}`}>
            <div className="slot-label">{slotName}</div>
            <div className="item-icon">
              <img src={equipmentUrl(item.id)} alt="" loading="lazy" />
            </div>
            <div className="item-main">
              <div className="item-name">
                {item.name}
                {item.setName ? <span className="item-set">{item.setName}</span> : null}
              </div>
              <div className="item-sub">
                {item.main.map((main) => (
                  <span key={main.stat}>
                    {main.name}{' '}
                    {main.stat === '1' || main.stat === '3' || main.stat === '5' || main.stat.startsWith('2')
                      ? formatInt(main.value)
                      : `${(main.value / 100).toFixed(1)}%`}
                  </span>
                ))}
              </div>
            </div>
            <div className="item-entries">
              {item.entries.slice(0, 3).map((entry) => (
                <span
                  key={`${entry.id}-${entry.star}`}
                  onMouseEnter={(event) =>
                    onEntryHover(
                      { id: entry.id, level: entry.level, scope: '单件' },
                      event,
                    )
                  }
                  onMouseLeave={onEntryLeave}
                >
                  {entry.name}
                  <b>Lv{entry.level}</b>
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="stat-heading">
        <b>满buff面板</b>
        <span>括号内为队友提供部分</span>
      </div>

      <div className="stat-strip">
        {statCell('攻击', panelStats.atk, teamStats.atk, formatInt)}
        {statCell('生命', panelStats.hp, teamStats.hp, formatInt)}
        {statCell('防御', panelStats.def, teamStats.def, formatInt)}
        {statCell(
          '暴击率',
          panelStats.critRate,
          teamStats.critRate,
          formatPercent,
        )}
        {statCell(
          '暴击伤害',
          panelStats.critDmg,
          teamStats.critDmg,
          (value) => formatPercent(value, 0),
        )}
        {statCell('超限强度', panelStats.overload, teamStats.overload, formatInt)}
        {statCell(
          '超限会心',
          panelStats.overloadCrit,
          teamStats.overloadCrit,
          formatPercent,
        )}
        {statCell('通用增伤', panelStats.damageBonus, teamStats.damageBonus, formatPercent)}
        {statCell(
          '能量回复增幅',
          panelStats.energyRecharge,
          teamStats.energyRecharge,
          formatPercent,
        )}
        {statCell(
          '冷却缩减',
          panelStats.cooldownReduction,
          teamStats.cooldownReduction,
          formatPercent,
        )}
      </div>

      <div className="element-line">
        {baseAllElement > 0 || currentAllElement > 0 ? (
          <span className="element-chip is-all">
            全属性增伤{' '}
            <b>
              {formatPercent(currentAllElement)}
              {currentAllElement - baseAllElement > 0.00001 ? (
                <em className="team-delta">
                  (+{formatPercent(currentAllElement - baseAllElement)})
                </em>
              ) : null}
            </b>
          </span>
        ) : null}
        {elementNames.map((element) => {
          const baseSingle = Math.max(
            0,
            (panelStats.elements[element] ?? 0) - baseAllElement,
          )
          const currentSingle = Math.max(
            0,
            (teamStats.elements[element] ?? 0) - currentAllElement,
          )
          const delta = Math.max(0, currentSingle - baseSingle)
          if (currentSingle <= 0.00001) return null
          return (
            <span
              key={element}
              className="element-chip"
              style={elementStyle(element)}
            >
              {element}属性增伤{' '}
              <b>
                {formatPercent(currentSingle)}
                {delta > 0.00001 ? (
                  <em className="team-delta">(+{formatPercent(delta)})</em>
                ) : null}
              </b>
            </span>
          )
        })}
        {teamStats.pen > 0 ? (
          <span className="muted-chip">防御穿透 {formatPercent(teamStats.pen)}</span>
        ) : null}
        {teamStats.flatPen > 0 ? (
          <span className="muted-chip">固定穿透 {formatInt(teamStats.flatPen)}</span>
        ) : null}
        {teamStats.overloadDmg > 0 ? (
          <span className="muted-chip">超限增伤 {formatPercent(teamStats.overloadDmg)}</span>
        ) : null}
      </div>

      <div className="buff-sections">
        <section className="buff-section">
          <div className="buff-section-head">
            <b>自身装备</b>
            <span>{equipmentBuffs.length} 条</span>
          </div>
          {equipmentBuffs.length ? (
            <div className="buff-card-grid">
              {equipmentBuffs.map((buff, index) => (
                <div className="buff-card" key={`${buff.label}-${buff.source}-${index}`}>
                  <MarqueeText className="buff-card-name" title={buff.label}>
                    {buff.label}
                  </MarqueeText>
                  <b>{buff.value}</b>
                  <MarqueeText className="buff-card-source" title={buff.source}>
                    {buff.source}
                  </MarqueeText>
                  <BuffTags tags={buff.tags} />
                </div>
              ))}
            </div>
          ) : (
            <p className="buff-empty">无自身装备增益</p>
          )}
        </section>
        {teamBuffs.length ? (
          <section className="buff-section">
            <div className="buff-section-head">
              <div className="buff-section-title">
                <b>队友拐力</b>
                {showTeamBreakNote ? <BreakNote /> : null}
              </div>
              <span className="buff-section-meta">{teamBuffs.length} 条</span>
            </div>
            <div className="buff-card-grid">
              {teamBuffs.map((buff, index) => (
                <div className="buff-card is-team" key={`${buff.label}-${buff.source}-${index}`}>
                  <MarqueeText className="buff-card-name" title={buff.label}>
                    {buff.label}
                  </MarqueeText>
                  <b>{buff.value}</b>
                  <MarqueeText className="buff-card-source" title={buff.source}>
                    {buff.source}
                  </MarqueeText>
                  <BuffTags tags={buff.tags} />
                </div>
              ))}
            </div>
          </section>
        ) : null}
        {providedBuffs.length ? (
          <section className="buff-section is-provided">
            <div className="buff-section-head">
              <div className="buff-section-title">
                <b>提供拐力</b>
                {showProvidedBreakNote ? <BreakNote /> : null}
              </div>
              <span className="buff-section-meta">{providedBuffs.length} 条</span>
            </div>
            <div className="buff-card-grid">
              {providedBuffs.map((buff, index) => (
                <div className="buff-card is-provided" key={`${buff.label}-${buff.source}-${index}`}>
                  <MarqueeText className="buff-card-name" title={buff.label}>
                    {buff.label}
                  </MarqueeText>
                  <b>{buff.value}</b>
                  <MarqueeText className="buff-card-source" title={buff.source}>
                    {buff.source}
                  </MarqueeText>
                  <BuffTags tags={buff.tags} />
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <button
        className="details-toggle"
        onClick={(event) => {
          event.stopPropagation()
          setDetailsOpen((open) => !open)
        }}
        aria-expanded={detailsOpen}
      >
        {detailsOpen ? '收起细节' : '查看伤害、技能与套装'}
        <span>{detailsOpen ? '−' : '+'}</span>
      </button>

      {expanded && detailsOpen ? (
        <div className="details-grid">
          <div className="details-panel">
            <h4>伤害构成</h4>
            <table>
              <thead>
                <tr>
                  <th>来源</th>
                  <th>倍率</th>
                  <th>期望伤害</th>
                  <th>占比</th>
                </tr>
              </thead>
              <tbody>
                {candidate.components.map((component, index) => (
                  <tr key={component.category}>
                    <td>{component.category}</td>
                    <td>{component.ratio.toFixed(1)}%</td>
                    <td>{formatInt(component.damage)}</td>
                    <td>
                      {hasComposition
                        ? `${(compositionShares[index] * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="formula-note">
              {customRotationActive
                ? '按自定义循环推导的动作倍率分布计分（倍率为该来源在循环内的倍率合计，含定弦加成）；'
                : '默认按 3000% 名义倍率归一化；'}
              超限伤害按消耗印记次数单独计入，暴击率与暴伤按期望折算。
            </p>
          </div>
          <div className="details-panel">
            <h4>乘区一览</h4>
            <table className="multiplier-zone-table">
              <thead>
                <tr>
                  <th>乘区</th>
                  <th>自身</th>
                  <th>队友</th>
                  <th>总计</th>
                </tr>
              </thead>
              <tbody>
                {zoneRows.map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td>{formatZoneValue(row, row.self)}</td>
                    <td>{formatZoneValue(row, row.team)}</td>
                    <td>{formatZoneValue(row, row.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="formula-note">
              表中为各乘区加算总值的自身/队友拆分；通用增伤含通用、技能类别、超限增伤与易伤；属性增伤为全属性与各单属性增伤之和；局内攻击仅计战斗内攻击%，暴击率按加算总值显示。
            </p>
          </div>
          <div className="details-panel">
            <h4>套装效果</h4>
            {setDetails.length === 0 ? (
              <p className="formula-note">当前组合没有激活 2 件套效果。</p>
            ) : (
              setDetails.map((bonus) => (
                <div className="set-detail" key={bonus.setId}>
                  <div className="set-detail-title">
                    {bonus.name} <span>{bonus.pieces} 件</span>
                  </div>
                  {bonus.descriptions.map((effect) => (
                    <p key={effect.pieces}>
                      <b>{effect.pieces}件</b> {effect.desc}
                    </p>
                  ))}
                </div>
              ))
            )}
          </div>
          <div className="details-panel">
            <h4>装备词条总等级</h4>
            <div className="entry-level-list">
              {candidate.entries.map((entry) => (
                <div
                  className="entry-level"
                  key={entry.id}
                  onMouseEnter={(event) =>
                    onEntryHover(
                      { id: entry.id, level: entry.level, scope: '合计' },
                      event,
                    )
                  }
                  onMouseLeave={onEntryLeave}
                >
                  <span>{entry.name}</span>
                  <b className={entry.hasLv10Passive && entry.level >= 10 ? 'is-special' : ''}>
                    Lv{entry.level}
                    <i>/{entry.maxLevel}</i>
                  </b>
                </div>
              ))}
            </div>
            <p className="formula-note">
              同名装备词条跨五件装备累加等级，Lv10 起解锁额外被动；倍率与增伤均按累计等级结算。
            </p>
          </div>
          <div className="details-panel skill-panel">
            <div className="skill-panel-head">
              <h4>技能明细</h4>
              <span title="重击、跃击等派生招式随普攻技能等级">
                {['普攻', '星鸣技', '星决技', '星携技']
                  .map((kind) => `${kind} Lv${candidate.skillLevels[kind] ?? 1}`)
                  .join(' · ')}
              </span>
            </div>
            {candidate.combos.length === 0 ? (
              <p className="formula-note">当前角色没有可拆分的主动技能数据。</p>
            ) : (
              <table className="skill-table">
                <thead>
                  <tr>
                    <th>技能 / 连段</th>
                    <th>倍率</th>
                    <th>无印记</th>
                    <th>满印记</th>
                    <th>印记</th>
                  </tr>
                </thead>
                <tbody>
                  {candidate.combos.map((combo) => {
                    const hasFullScenario =
                      combo.markDamage > 0 || combo.conditionals.length > 0
                    return (
                      <tr
                        key={combo.id}
                        onMouseEnter={(event) => onSkillHover(combo, event)}
                        onMouseLeave={onSkillLeave}
                      >
                        <td>
                          <span className="combo-category">{combo.category}</span>
                          <span className="combo-name">{comboLabel(combo.name, combo.category)}</span>
                          <ComboElements elements={combo.elements} />
                          {combo.note ? <small className="combo-note">{combo.note}</small> : null}
                        </td>
                        <td>{combo.multiplier.toFixed(1)}%</td>
                        <td>{formatInt(combo.baseDamage)}</td>
                        <td>{hasFullScenario ? formatInt(combo.fullDamage) : '—'}</td>
                        <td>{comboMarkLabel(combo)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            <p className="formula-note">
              连段按技能文本判定：打完一套回到初始连段状态才合并；强化、派生与多形态招式单独分列。
              受印记影响的技能按“无印记 / 满印记”分别计算，每枚印记按自身属性结算 40% 攻击力的超限伤害。
            </p>
          </div>
        </div>
      ) : null}
    </article>
  )
}

export default function App() {
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [team, setTeam] = useState<TeamSlotState[]>(() => [emptySlot(), emptySlot(), emptySlot()])
  const [activeSlot, setActiveSlot] = useState(0)
  const [resultSlot, setResultSlot] = useState(0)
  const [pickerSlot, setPickerSlot] = useState<number | null>(null)
  const [teamResult, setTeamResult] = useState<TeamSolveResponse | null>(null)
  const [activeSolution, setActiveSolution] = useState(0)
  const [rotationSolution, setRotationSolution] = useState<number | null>(null)
  const [solving, setSolving] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressSlot, setProgressSlot] = useState(0)
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set([0]))
  const [mode, setMode] = useState<OptimizeMode>('max')
  const [breakBurst, setBreakBurst] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [customRotation, setCustomRotation] = useState('')
  const [dirty, setDirty] = useState(false)
  const [affixTip, setAffixTip] = useState<AffixTooltipState | null>(null)
  const [skillTip, setSkillTip] = useState<SkillTooltipState | null>(null)
  const [skillTipSize, setSkillTipSize] = useState({ width: 0, height: 0 })
  const workerRef = useRef<Worker | null>(null)
  const resultsRef = useRef<HTMLElement | null>(null)
  const bannerRef = useRef<HTMLDivElement | null>(null)
  const skillTipTimer = useRef<number | null>(null)
  const skillTipRef = useRef<HTMLDivElement | null>(null)
  const seqRef = useRef(0)
  const busyRef = useRef(false)
  const solveMeta = useRef<{ slots: number[]; count: number }>({ slots: [], count: 1 })

  const active = team[activeSlot] ?? emptySlot()
  const characterId = active.characterId
  const levelIndex = active.levelIndex
  const grade = active.grade
  const soulId = active.soulId
  const soulStar = active.soulStar
  const forceFourPiece = active.forceFourPiece
  const includeConditionalBuffs = active.includeConditionalBuffs
  const fullCoverageBuffKeys = active.fullCoverageBuffKeys
  const activeResult = active.result
  const levelStage = LEVEL_STOPS[levelIndex]
  const level = levelStage.level
  // The target is shared by the whole party and uses the highest selected
  // character level, modelling the account's current level cap.
  const teamLevel = team.reduce(
    (highest, slot) =>
      slot.characterId
        ? Math.max(highest, LEVEL_STOPS[slot.levelIndex].level)
        : highest,
    0,
  )
  const targetLevel = teamLevel || level
  const resourceVersion = dataset?.meta.sourceVersion ?? dataset?.meta.version ?? '—'

  const resultActive = team[resultSlot] ?? emptySlot()
  const result = resultActive.result
  const resultLevelStage = LEVEL_STOPS[resultActive.levelIndex]

  useEffect(() => {
    loadDataset()
      .then(setDataset)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
  }, [])

  const spawnWorker = useCallback((): Worker => {
    const worker = new Worker(new URL('./worker/optimizer.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data
      if (message.seq !== undefined && message.seq !== seqRef.current) return
      if (message.type === 'team-progress') {
        const total = Math.max(1, message.total)
        setProgressSlot(message.slot)
        const next =
          (message.slot + Math.min(1, message.done / total)) /
          Math.max(1, solveMeta.current.count)
        setProgress((current) => Math.min(0.99, Math.max(current, next)))
      } else if (message.type === 'team-result') {
        const meta = solveMeta.current
        setTeam((previous) =>
          previous.map((slot, index) => {
            const memberIndex = meta.slots.indexOf(index)
            if (memberIndex < 0) return slot
            const member = message.result.members[memberIndex]
            return member ? { ...slot, result: member.result } : slot
          }),
        )
        setTeamResult(message.result)
        setActiveSolution(0)
        setActiveSlot(meta.slots[0] ?? 0)
        setResultSlot(meta.slots[0] ?? 0)
        busyRef.current = false
        setSolving(false)
        setDirty(false)
        setProgress(1)
        setExpanded(new Set([0]))
        window.requestAnimationFrame(() => {
          const narrow = window.matchMedia('(max-width: 1000px)').matches
          if (narrow && resultsRef.current) {
            const top =
              resultsRef.current.getBoundingClientRect().top + window.scrollY - 72
            window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
            return
          }
          window.scrollTo({ top: 0, behavior: 'smooth' })
        })
      } else if (message.type === 'progress') {
        setProgress(message.total > 0 ? message.done / message.total : 0)
      } else if (message.type === 'error') {
        setError(message.message)
        busyRef.current = false
        setSolving(false)
      }
    }
    worker.onerror = (event) => {
      busyRef.current = false
      setError(event.message || '求解线程发生错误')
      setSolving(false)
    }
    workerRef.current = worker
    return worker
  }, [])

  // Terminate the in-flight computation so cancelled work stops using CPU.
  // The next solve lazily creates a fresh worker; sequential solves reuse the
  // idle worker and never accumulate worker instances.
  const cancelInFlight = useCallback(() => {
    seqRef.current += 1
    busyRef.current = false
    const worker = workerRef.current
    workerRef.current = null
    if (worker) {
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
    }
    setSolving(false)
    setProgress(0)
  }, [])

  const runSolve = useCallback(
    (requests: OptimizeRequest[], slots: number[], customRotation?: string) => {
      let worker = workerRef.current
      if (busyRef.current && worker) {
        worker.onmessage = null
        worker.onerror = null
        worker.terminate()
        workerRef.current = null
        worker = null
      }
      if (!worker) {
        try {
          worker = spawnWorker()
        } catch (reason) {
          busyRef.current = false
          setSolving(false)
          setError(reason instanceof Error ? reason.message : String(reason))
          return
        }
      }
      const seq = ++seqRef.current
      busyRef.current = true
      solveMeta.current = { slots, count: Math.max(1, requests.length) }
      setSolving(true)
      setError(null)
      setProgress(0)
      setProgressSlot(0)
      worker.postMessage({ members: requests, seq, customRotation })
    },
    [spawnWorker],
  )

  useEffect(
    () => () => {
      const worker = workerRef.current
      workerRef.current = null
      busyRef.current = false
      if (worker) {
        worker.onmessage = null
        worker.onerror = null
        worker.terminate()
      }
    },
    [],
  )

  useLayoutEffect(() => {
    if (!dirty || !result) return
    const updateBannerPosition = () => {
      const panel = resultsRef.current
      const banner = bannerRef.current
      if (!panel || !banner) return
      const rect = panel.getBoundingClientRect()
      const header = document.querySelector<HTMLElement>('.site-header')
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0
      // The desktop header's right side is empty at the top; a full-width
      // single-column layout would put the banner over the brand instead.
      const top =
        window.innerWidth <= 1000 ? Math.max(12, headerBottom + 12) : 12
      banner.style.left = `${rect.left}px`
      banner.style.width = `${rect.width}px`
      banner.style.top = `${top}px`
    }
    updateBannerPosition()
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(updateBannerPosition)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', updateBannerPosition)
    const observer = new ResizeObserver(updateBannerPosition)
    if (resultsRef.current) observer.observe(resultsRef.current)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', updateBannerPosition)
      observer.disconnect()
    }
  }, [dirty, result])

  const character = useMemo(
    () => dataset?.characters.find((entry) => entry.id === characterId) ?? null,
    [dataset, characterId],
  )
  const resultCharacter = useMemo(
    () =>
      dataset?.characters.find((entry) => entry.id === resultActive.characterId) ?? null,
    [dataset, resultActive.characterId],
  )
  const resultSouls = useMemo(
    () => (dataset && resultCharacter ? compatibleSouls(dataset, resultCharacter) : []),
    [dataset, resultCharacter],
  )
  const resultSelectedSoul =
    resultSouls.find((entry) => entry.id === resultActive.soulId) ?? null
  const sortedCharacters = useMemo(
    () =>
      dataset
        ? [...dataset.characters].sort((a, b) => b.rarity - a.rarity)
        : [],
    [dataset],
  )
  const souls = useMemo(
    () => (dataset && character ? compatibleSouls(dataset, character) : []),
    [dataset, character],
  )
  const sortedSouls = useMemo(() => {
    if (!character) return souls
    // Array.prototype.sort is stable, so same-priority entries keep dataset order.
    return [...souls].sort((a, b) => soulPriority(a, character) - soulPriority(b, character))
  }, [souls, character])
  const selectedSoul = useMemo(
    () => souls.find((entry) => entry.id === soulId) ?? null,
    [souls, soulId],
  )
  const selectedGrade = character?.grades.find((entry) => entry.grade === grade)
  const selectedSoulGrade = selectedSoul
    ? selectedSoul.grades.find((entry) => entry.grade === soulStar)
    : null
  const selectedSoulTags =
    selectedSoul && character ? soulTags(selectedSoul, character) : []

  const updateSlot = (index: number, patch: Partial<TeamSlotState>) => {
    setTeam((previous) =>
      previous.map((slot, position) => (position === index ? { ...slot, ...patch } : slot)),
    )
  }

  const markDirty = () => {
    setDirty(true)
    setRotationSolution(null)
    // Changing an input while the worker is running makes the in-flight
    // result stale; terminate the worker so the obsolete search stops.
    if (busyRef.current) cancelInFlight()
  }

  const updateCustomRotation = (value: string) => {
    setCustomRotation(value)
    if (value.trim() === customRotation.trim()) return
    setTeam((previous) =>
      previous.map((slot) =>
        slot.result ? { ...slot, result: null } : slot,
      ),
    )
    setTeamResult(null)
    setActiveSolution(0)
    markDirty()
  }

  const setActive = (patch: Partial<TeamSlotState>) => {
    updateSlot(activeSlot, patch)
    setTeamResult(null)
    setActiveSolution(0)
    markDirty()
  }

  const toggleBreakBurst = () => {
    setBreakBurst((value) => !value)
    setTeamResult(null)
    setActiveSolution(0)
    markDirty()
  }

  const toggleConditionalBuffs = () => {
    setActive({ includeConditionalBuffs: !includeConditionalBuffs })
  }

  const toggleConditionalBuffKey = (key: string) => {
    setActive({
      fullCoverageBuffKeys: fullCoverageBuffKeys.includes(key)
        ? fullCoverageBuffKeys.filter((item) => item !== key)
        : [...fullCoverageBuffKeys, key],
    })
  }

  const setScoringMode = (next: OptimizeMode) => {
    if (next === mode) return
    setMode(next)
    setTeamResult(null)
    setActiveSolution(0)
    markDirty()
  }

  const chooseCharacter = (next: Character, slotIndex = activeSlot) => {
    if (busyRef.current) cancelInFlight()
    const nextSouls = dataset ? compatibleSouls(dataset, next) : []
    const preferred =
      nextSouls.find((entry) => entry.id === next.signatureSoulId) ??
      nextSouls.find((entry) => entry.rarity === 5 && soulElementCompatible(entry, next)) ??
      nextSouls.find((entry) => entry.rarity === 5) ??
      nextSouls[0] ??
      null
    updateSlot(slotIndex, {
      characterId: next.id,
      soulId: preferred?.id ?? null,
      soulStar: preferred ? (preferred.rarity >= 5 ? 0 : 4) : 0,
      includeConditionalBuffs: false,
      fullCoverageBuffKeys: [],
      result: null,
    })
    setActiveSlot(slotIndex)
    setPickerSlot(null)
    setTeamResult(null)
    setRotationSolution(null)
    setActiveSolution(0)
    setDirty(true)
  }

  const clearCharacter = (slotIndex: number) => {
    if (!team[slotIndex]?.characterId) {
      setActiveSlot(slotIndex)
      setPickerSlot(null)
      return
    }
    if (busyRef.current) cancelInFlight()
    updateSlot(slotIndex, {
      characterId: '',
      includeConditionalBuffs: false,
      fullCoverageBuffKeys: [],
      result: null,
    })
    setActiveSlot(slotIndex)
    setPickerSlot(null)
    setTeamResult(null)
    setActiveSolution(0)
    markDirty()
  }

  const solve = () => {
    setRotationSolution(null)
    const requests: OptimizeRequest[] = []
    const slots: number[] = []
    team.forEach((slot, index) => {
      if (!slot.characterId) return
      const stage = LEVEL_STOPS[slot.levelIndex]
      slots.push(index)
      requests.push({
        characterId: slot.characterId,
        grade: slot.grade,
        soulId: slot.soulId,
        soulStar: slot.soulStar,
        level: stage.level,
        rankLimit: stage.rankLimit,
        mode,
        breakBurst,
        forceFourPiece: slot.forceFourPiece,
        includeConditionalBuffs: slot.includeConditionalBuffs,
        fullCoverageBuffKeys: slot.fullCoverageBuffKeys,
      })
    })
    if (!requests.length) return
    runSolve(requests, slots, customRotation.trim() || undefined)
  }

  const solutions = teamResult?.solutions ?? []
  const activeSolutionData = solutions[activeSolution] ?? solutions[0] ?? null
  const bestScore = solutions[0]?.damage ?? (result?.candidates[0]
    ? (result.candidates[0].teamScore ?? result.candidates[0].score)
    : 0)
  const isSupportCharacter =
    character?.profession === '增幅' || character?.profession === '赋予'
  const bestSupportCandidate = activeResult?.candidates[0] ?? null
  const previewSupportRaw =
    dataset && character
      ? fixedStats(
          character,
          selectedSoul,
          grade,
          level,
          mode,
          soulStar,
          levelStage.rankLimit,
          breakBurst,
        )
      : null
  const supportPanelStats =
    bestSupportCandidate?.stats ?? (previewSupportRaw ? finalStats(previewSupportRaw) : null)
  const activeSkillLevels =
    character && skillLevelsAtRank(character, level, levelStage.rankLimit)
  const providedViews =
    dataset && character && supportPanelStats
      ? providedBuffViews(dataset, character, supportPanelStats, {
          grade,
          soulId,
          soulStar,
          sets: bestSupportCandidate?.equippedSets,
          skillLevels: activeSkillLevels ?? undefined,
        })
      : []
  const providedBuffs = isSupportCharacter ? providedViews : []
  // The "计入条件buff" list is intentionally static: only buffs determined by
  // the input panel (character / soul / grade) are listed. Equipment affixes
  // and set effects are excluded for now; do not read the solved result here.
  const previewProvidedViews =
    dataset && character && previewSupportRaw
      ? providedBuffViews(dataset, character, finalStats(previewSupportRaw), {
          grade,
          soulId,
          soulStar,
          skillLevels: activeSkillLevels ?? undefined,
        })
      : []
  const conditionalBuffOptions: ConditionalBuffOption[] = []
  if (dataset && character) {
    const options = new Map<string, ConditionalBuffOption>()
    const add = (buff: {
      key?: string
      label: string
      value: string
      source: string
      tags?: BuffTag[]
    }) => {
      if (!buff.key || !hasDefaultNonFullCoverageTag(buff.tags ?? [])) return
      if (options.has(buff.key)) return
      options.set(buff.key, {
        key: buff.key,
        label: buff.label,
        value: buff.value,
        source: buff.source,
        tags: buff.tags,
      })
    }
    for (const buff of characterIntrinsicBuffs(
      dataset,
      character,
      selectedSoul,
      grade,
      soulStar,
      'max',
      breakBurst,
      activeSkillLevels ?? undefined,
    )) {
      add(buff)
    }
    for (const buff of previewProvidedViews) add(buff)
    conditionalBuffOptions.push(...options.values())
  }
  const hasConditionalBuffOptions = conditionalBuffOptions.length > 0
  const conditionalBuffsActive = hasConditionalBuffOptions && includeConditionalBuffs
  const showAffixTip = useCallback(
    (entry: AffixHoverPayload, event: ReactMouseEvent<HTMLElement>) => {
      if (!dataset) return
      const table = dataset.entryTables.find((item) => item.id === entry.id)
      const maxLevel = table?.maxLevel ?? entry.level
      const level = Math.max(1, Math.min(entry.level, maxLevel))
      setAffixTip({
        name: table?.name ?? entry.id,
        level,
        maxLevel,
        desc: table?.levels[level - 1]?.desc ?? '暂无该等级描述',
        scope: entry.scope,
        hasLv10Passive: table?.hasLv10Passive ?? false,
        x: event.clientX,
        y: event.clientY,
      })
    },
    [dataset],
  )
  const hideAffixTip = useCallback(() => setAffixTip(null), [])
  const cancelSkillTipHide = useCallback(() => {
    if (skillTipTimer.current !== null) {
      window.clearTimeout(skillTipTimer.current)
      skillTipTimer.current = null
    }
  }, [])
  const showSkillTip = useCallback(
    (combo: ComboDamageResult, event: ReactMouseEvent<HTMLElement>) => {
      cancelSkillTipHide()
      setAffixTip(null)
      setSkillTip({ combo, x: event.clientX, y: event.clientY })
    },
    [cancelSkillTipHide],
  )
  const scheduleSkillTipHide = useCallback(() => {
    cancelSkillTipHide()
    skillTipTimer.current = window.setTimeout(() => {
      skillTipTimer.current = null
      setSkillTip(null)
    }, 160)
  }, [cancelSkillTipHide])
  useLayoutEffect(() => {
    if (!skillTip) return
    const rect = skillTipRef.current?.getBoundingClientRect()
    if (!rect) return
    setSkillTipSize((previous) =>
      Math.abs(previous.width - rect.width) < 0.5 &&
      Math.abs(previous.height - rect.height) < 0.5
        ? previous
        : { width: rect.width, height: rect.height },
    )
  }, [skillTip])
  const tipLeft = affixTip
    ? Math.min(affixTip.x + 14, Math.max(8, window.innerWidth - 330))
    : 0
  const tipTop = affixTip
    ? affixTip.y > window.innerHeight - 220
      ? Math.max(8, affixTip.y - 180)
      : affixTip.y + 16
    : 0
  const tooltipWidth = skillTipSize.width || 430
  const tooltipHeight = skillTipSize.height || 420
  const tooltipGap = 18
  const spaceRight = skillTip ? window.innerWidth - skillTip.x - tooltipGap : 0
  const spaceLeft = skillTip ? skillTip.x - tooltipGap : 0
  const placeRight = spaceRight >= tooltipWidth || spaceRight >= spaceLeft
  const skillTipLeft = skillTip
    ? placeRight
      ? Math.min(
          skillTip.x + tooltipGap,
          Math.max(8, window.innerWidth - tooltipWidth - 8),
        )
      : Math.max(8, skillTip.x - tooltipWidth - tooltipGap)
    : 0
  const skillTipTop = skillTip
    ? Math.max(
        8,
        Math.min(
          skillTip.y - Math.min(96, tooltipHeight * 0.35),
          window.innerHeight - Math.min(tooltipHeight, window.innerHeight - 16) - 8,
        ),
      )
    : 0
  const skillTipMaxHeight = skillTip ? Math.min(640, window.innerHeight - 16) : undefined

  if (error && !dataset) {
    return (
      <div className="app-shell">
        <div className="fatal-error">
          <h1>数据未能加载</h1>
          <p>{error}</p>
          <p className="muted">请确认 public/data/dataset.json 存在，并通过本地服务器打开页面。</p>
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <div className="backdrop" aria-hidden="true" />
      <header className="site-header">
        <div className="brand">
          <div className="brand-mark">
            <span />
          </div>
          <div>
            <h1>星原装备求解器</h1>
            <p>AZUR PROMILIA · GEAR OPTIMIZER</p>
          </div>
        </div>
        <div className="header-note">
          <span>五星装备</span>
          <span className="dot" />
          <span>四 / 五星灵子</span>
          <span className="dot" />
          <span>{targetLevel}级无抗靶标</span>
          <span className="dot" />
          <span title={`全队最高等级 Lv.${targetLevel} 的同级靶标防御`}>
            {targetDefense(targetLevel)}防御
          </span>
          <span title="当前资源版本">资源版本：{resourceVersion}</span>
        </div>
      </header>

      <main className="layout">
        <aside className="control-panel">
          <fieldset className="control-fieldset" disabled={solving}>
          <section className="control-section">
            <div className="section-heading">
              <span className="eyebrow">01</span>
              <h2>选择角色</h2>
            </div>
            <div className="team-bar">
              {team.map((slot, index) => {
                const member = dataset?.characters.find((entry) => entry.id === slot.characterId)
                return (
                  <button
                    key={index}
                    className={`team-slot ${index === activeSlot ? 'active' : ''} ${member ? '' : 'is-empty'}`}
                    onClick={() => {
                      const occupied = Boolean(slot.characterId)
                      if (occupied && index !== activeSlot) {
                        // First click on another occupied slot only selects it
                        // for editing; a second click on the now-active slot
                        // opens (or closes) the picker.
                        setActiveSlot(index)
                        setPickerSlot(null)
                        return
                      }
                      setActiveSlot(index)
                      setPickerSlot((current) => (current === index ? null : index))
                    }}
                    aria-pressed={index === activeSlot}
                  >
                    {member ? (
                      <img src={avatarUrl(member)} alt={member.name} loading="lazy" />
                    ) : (
                      <span className="team-slot-plus">+</span>
                    )}
                    <span className="team-slot-copy">
                      <b>{member?.name ?? '空位'}</b>
                      <small>{member ? member.profession : '点击选择'}</small>
                    </span>
                    {member ? <CharacterElementBadges character={member} /> : null}
                  </button>
                )
              })}
            </div>
            {pickerSlot !== null ? (
              <div className="character-picker">
                <div className="character-picker-head">
                  <b>选择第 {pickerSlot + 1} 位角色</b>
                </div>
                <button
                  className="character-clear"
                  onClick={() => clearCharacter(pickerSlot)}
                >
                  <span className="character-clear-mark">×</span>
                  <span>
                    <b>清空当前位置</b>
                    <small>{team[pickerSlot]?.characterId ? '移除该角色' : '当前为空位'}</small>
                  </span>
                </button>
                <div className="character-grid team-picker-grid">
                  {sortedCharacters.map((entry) => {
                    const used = team.some(
                      (slot, index) => index !== pickerSlot && slot.characterId === entry.id,
                    )
                    return (
                      <button
                        key={entry.id}
                        className={`character-card ${entry.id === characterId ? 'active' : ''}`}
                        disabled={used}
                        onClick={() => chooseCharacter(entry, pickerSlot)}
                      >
                        <img src={avatarUrl(entry)} alt={entry.name} loading="lazy" />
                        <span className="character-name">{entry.name}</span>
                        <CharacterElementBadges character={entry} />
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </section>

          <section className="control-section">
            <div className="section-heading">
              <span className="eyebrow">02</span>
              <h2>角色练度</h2>
            </div>
            <div className="level-row">
              <span className="control-label">等级</span>
              <input
                className="level-range"
                type="range"
                min={0}
                max={LEVEL_STOPS.length - 1}
                step={1}
                value={levelIndex}
                aria-valuetext={`${levelStage.label}，临阶${levelStage.rankLabel}`}
                style={
                  {
                    '--level-progress': `${(levelIndex / (LEVEL_STOPS.length - 1)) * 100}%`,
                  } as CSSProperties
                }
                onChange={(event) => {
                  setActive({ levelIndex: Number(event.target.value) })
                }}
              />
              <b className="level-value">{levelStage.valueLabel}</b>
            </div>
            <p className="level-rank-note">
              角色星赐与临阶按当前等级计入。目前临阶{levelStage.rankLabel}。
            </p>
            <div className="grade-row">
              <span className="control-label">定弦</span>
              {[0, 1, 2, 3, 4, 5, 6].map((value) => (
                <button
                  key={value}
                  className={`grade-chip ${grade === value ? 'active' : ''}`}
                  onClick={() => setActive({ grade: value })}
                  title={value === 0 ? '未定弦' : character?.grades.find((g) => g.grade === value)?.name}
                >
                  {value === 0 ? '0' : value}
                </button>
              ))}
            </div>
            <p className="field-hint">
              {grade === 0
                ? '未定弦。'
                : `${selectedGrade?.name ?? `定弦 ${grade}`}：${selectedGrade?.desc || '已计入定弦属性与效果。'}`}
            </p>
          </section>

          <section className="control-section">
            <div className="section-heading">
              <span className="eyebrow">03</span>
              <h2>灵子</h2>
            </div>
            <div className="soul-select">
              <select
                value={character ? (soulId ?? '') : ''}
                disabled={!character}
                onChange={(event) => {
                  const value = event.target.value
                  const next = souls.find((entry) => entry.id === value) ?? null
                  setActive({
                    soulId: value || null,
                    soulStar: next ? (next.rarity >= 5 ? 0 : 4) : 0,
                  })
                }}
              >
                {character ? (
                  <>
                    {soulId ? null : (
                      <option value="" disabled>
                        请选择灵子
                      </option>
                    )}
                    {sortedSouls.map((soul) => {
                      const tags = soulTags(soul, character)
                      return (
                        <option value={soul.id} key={soul.id}>
                          {RARITY_LABEL[soul.rarity] ?? `${soul.rarity}星`} · {soul.name} ·{' '}
                          {soul.profession}
                          {tags.length ? ` · ${tags.join(' · ')}` : ''}
                        </option>
                      )
                    })}
                  </>
                ) : (
                  <option value="">请选择角色</option>
                )}
              </select>
              {selectedSoul ? (
                <>
                  <div className="soul-preview">
                    <img src={soulUrl(selectedSoul)} alt={selectedSoul.name} />
                    <div>
                      <div className="soul-name">
                        {selectedSoul.name}
                        <span>
                          {RARITY_LABEL[selectedSoul.rarity]} · Lv.{level} · ★{soulStar}
                          {selectedSoulTags.length ? ` · ${selectedSoulTags.join(' · ')}` : ''}
                        </span>
                      </div>
                      <p>{selectedSoulGrade?.desc ?? selectedSoul.text}</p>
                    </div>
                  </div>
                  <div className="soul-star-row">
                    <span className="control-label">升星</span>
                    <input
                      className="level-range soul-star-range"
                      type="range"
                      min={0}
                      max={4}
                      step={1}
                      value={soulStar}
                      style={{ '--level-progress': `${(soulStar / 4) * 100}%` } as CSSProperties}
                      onChange={(event) => {
                        setActive({ soulStar: Number(event.target.value) })
                      }}
                    />
                    <b>★{soulStar}</b>
                  </div>
                  <p className="field-hint">
                    四星灵子默认满星（★4），五星灵子默认 0 星（★0）；可拖动调整当前技能阶段。
                  </p>
                </>
              ) : (
                <p className="field-hint">
                  {character ? '未找到可用的灵子。' : '请先选择角色。'}
                </p>
              )}
            </div>
          </section>

          {isSupportCharacter ? (
            <section className="control-section support-provided">
              <div className="section-heading">
                <span className="eyebrow">拐</span>
                <h2>提供拐力</h2>
                {!breakBurst ? <BreakNote /> : null}
              </div>
              <p className="field-hint">
                {bestSupportCandidate
                  ? '按当前最优装备计算；自身装备与灵子的团队效果已计入。'
                  : '解算前按本体 + 灵子预估，解算后按最优装备刷新。'}
              </p>
              {providedBuffs.length ? (
                <div className="provided-buff-list">
                  {providedBuffs.map((buff, index) => (
                    <div className="provided-buff" key={`${buff.label}-${buff.source}-${index}`}>
                      <MarqueeText className="provided-buff-name" title={buff.label}>
                        {buff.label}
                      </MarqueeText>
                      {buff.maxValue ? (
                        <b>至多{buff.maxValue}</b>
                      ) : buff.dynamic ? null : (
                        <b>{buff.value}</b>
                      )}
                      <MarqueeText className="provided-buff-source" title={buff.source}>
                        {buff.source}
                      </MarqueeText>
                      <BuffTags tags={buff.tags} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="field-hint">未识别到明确的团队增益。</p>
              )}
            </section>
          ) : null}

          <section
            className={`control-section settings-section ${
              settingsOpen ? 'is-open' : 'is-collapsed'
            }`}
          >
            <button
              type="button"
              className="section-heading section-toggle"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-expanded={settingsOpen}
            >
              <span className="eyebrow">04</span>
              <h2>详细设置</h2>
              <span className="section-toggle-mark" aria-hidden="true">
                {settingsOpen ? '−' : '+'}
              </span>
            </button>
            {settingsOpen ? (
              <div className="settings-body">
                <div className="settings-group-label">全局设置</div>
                <h3 className="settings-subheading">评分模式</h3>
                <div className="mode-row">
                  <button
                    type="button"
                    className={`mode-card ${mode === 'max' ? 'active' : ''}`}
                    onClick={() => setScoringMode('max')}
                  >
                    <b>满层期望</b>
                    <span>触发型效果按满层、持续覆盖计入</span>
                  </button>
                  <button
                    type="button"
                    className={`mode-card ${mode === 'stable' ? 'active' : ''}`}
                    onClick={() => setScoringMode('stable')}
                  >
                    <b>仅常驻</b>
                    <span>只计无触发条件的稳定面板</span>
                  </button>
                </div>
                <button
                  type="button"
                  className={`break-card ${breakBurst ? 'active' : ''}`}
                  onClick={toggleBreakBurst}
                  aria-pressed={breakBurst}
                >
                  <span
                    className={`switch-track ${breakBurst ? 'on' : ''}`}
                    aria-hidden="true"
                  >
                    <i />
                  </span>
                  <span className="break-card-copy">
                    <b>计算架势破坏期间爆发</b>
                    <small>
                      开启时计入默认基础破韧易伤 ×1.5（超限同样享受，未计非超限破韧易伤）；装备计算中失衡类
                      buff 按 11 秒失衡窗口折算，技能明细一律按 100% 覆盖计算。时长标签 ≥11 秒为绿色，&lt;11
                      秒为黄色。
                    </small>
                  </span>
                </button>
                <div className="custom-rotation-field">
                  <label htmlFor="custom-rotation-input">自定义循环</label>
                  <textarea
                    id="custom-rotation-input"
                    className="custom-rotation-input"
                    value={customRotation}
                    onChange={(event) => updateCustomRotation(event.target.value)}
                    rows={2}
                    maxLength={512}
                    spellCheck={false}
                    placeholder="留空使用默认 3000% 名义倍率；例如 e|3ez|2eara|1raaaeszaaa"
                  />
                  <p className="field-hint">
                    填写后，配装按该循环推导的每动作倍率分布评分；「试算自定义循环」弹窗会预填同一表达式。留空时沿用默认 3000% 名义循环。其余角色只计基础倍率与定弦加成，专属资源与特殊形态未纳入。
                  </p>
                </div>
                <hr className="settings-divider" aria-hidden="true" />
                <div className="settings-group-label">
                  <span>当前角色设置</span>
                  {character ? <b>{character.name}</b> : null}
                </div>
                <button
                  type="button"
                  className={`break-card ${forceFourPiece ? 'active' : ''}`}
                  onClick={() => setActive({ forceFourPiece: !forceFourPiece })}
                  aria-pressed={forceFourPiece}
                >
                  <span
                    className={`switch-track ${forceFourPiece ? 'on' : ''}`}
                    aria-hidden="true"
                  >
                    <i />
                  </span>
                  <span className="break-card-copy">
                    <b>强制四件套</b>
                    <small>仅展示激活四件套效果的搭配方案</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={`break-card ${conditionalBuffsActive ? 'active' : ''}`}
                  onClick={toggleConditionalBuffs}
                  aria-pressed={conditionalBuffsActive}
                  disabled={!hasConditionalBuffOptions}
                >
                  <span
                    className={`switch-track ${conditionalBuffsActive ? 'on' : ''}`}
                    aria-hidden="true"
                  >
                    <i />
                  </span>
                  <span className="break-card-copy">
                    <span className="conditional-buff-title">
                      <b>计入条件buff</b>
                      {!hasConditionalBuffOptions ? (
                        <span className="conditional-buff-empty-note">
                          该角色暂无黄色标签条件 buff
                        </span>
                      ) : null}
                    </span>
                    <small>
                      关闭时黄色标签 buff 不计入伤害；开启后逐个勾选「视为全覆盖」的 buff 才按 100% 覆盖计入。不改变 buff 标签。
                    </small>
                  </span>
                </button>
                {conditionalBuffsActive ? (
                  <div className="conditional-buff-panel">
                    {conditionalBuffOptions.length ? (
                      <>
                        <p className="conditional-buff-hint">
                          勾选后该 buff 视为全覆盖；未勾选的黄色标签 buff 仍不计入。列表仅含角色/灵子/定弦的增益，不含装备词条与套装效果。该开关仅在「满层期望」评分模式下生效。
                        </p>
                        <ul className="conditional-buff-list">
                          {conditionalBuffOptions.map((option) => {
                            const checked = fullCoverageBuffKeys.includes(option.key)
                            return (
                              <li key={option.key}>
                                <label
                                  className={`conditional-buff-row ${checked ? 'is-checked' : ''}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleConditionalBuffKey(option.key)}
                                  />
                                  <span className="conditional-buff-body">
                                    <span className="conditional-buff-head">
                                      <b>{option.label}</b>
                                      <span className="conditional-buff-value">{option.value}</span>
                                    </span>
                                    <span className="conditional-buff-source">{option.source}</span>
                                    <BuffTags tags={option.tags} />
                                  </span>
                                </label>
                              </li>
                            )
                          })}
                        </ul>
                      </>
                    ) : (
                      <p className="conditional-buff-hint">当前角色没有黄色标签的条件 buff。</p>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <button
            className={`solve-button ${solving ? 'solving' : ''}`}
            onClick={solve}
            disabled={solving || !dataset || !team.some((slot) => slot.characterId)}
          >
            {solving ? (
              <>
                <span>
                  {progress >= 0.99
                    ? '正在整理结果…'
                    : `正在枚举队伍组合 · 第 ${progressSlot + 1} / ${Math.max(1, solveMeta.current.count)} 位`}
                </span>
                <b>{(progress * 100).toFixed(0)}%</b>
              </>
            ) : (
              <>
                <span>解算队伍最优装备</span>
                <b>→</b>
              </>
            )}
            {solving ? <i className="progress-fill" style={{ width: `${progress * 100}%` }} /> : null}
          </button>
          {error ? <p className="error-note">{error}</p> : null}
          </fieldset>
        </aside>

        <section className="results-panel" ref={resultsRef}>
          {dirty && result ? (
            <div
              className="refresh-banner"
              ref={bannerRef}
              style={{ left: 0, top: 0, width: 0 }}
              role="status"
            >
              <div className="refresh-banner-copy">
                <b>{solving ? '正在重新计算' : '参数已变更'}</b>
                <span>
                  {solving
                    ? '计算完成后会自动更新结果。'
                    : '请重新计算当前条件下的最优装备。'}
                </span>
              </div>
              <button
                className="refresh-banner-button"
                onClick={solve}
                disabled={!dataset || solving}
              >
                {solving ? (
                  <>
                    <span className="refresh-spinner" aria-hidden="true" />
                    计算中…
                  </>
                ) : (
                  '重新计算'
                )}
              </button>
            </div>
          ) : null}
          <div className="results-heading">
            <div>
              <span className="eyebrow">SOLUTION</span>
              <h2>最优五套队伍方案</h2>
              <p>
                {resultCharacter
                  ? `${resultCharacter.name} · ${resultCharacter.profession} · ${resultLevelStage.label} · 临阶${resultLevelStage.rankLabel} · ${resultActive.grade === 0 ? '未定弦' : `定弦${resultActive.grade}`} · ${resultSelectedSoul?.name ?? '无灵子'}`
                  : '选择角色后开始解算'}
              </p>
              {solutions.length ? (
                <p className="solution-hint">
                  按全队总伤害排序；切换角色查看同一方案中该角色的配装。
                </p>
              ) : null}
            </div>
            {result ? (
              <div className="result-meta">
                <span>{result.combos.toLocaleString('zh-CN')} 组合</span>
                <span>{(result.elapsedMs / 1000).toFixed(2)} s</span>
                <span>{mode === 'max' ? '满层期望' : '仅常驻'}</span>
              </div>
            ) : null}
          </div>

          {teamResult && activeSolutionData ? (
            <div className="team-summary">
              <div className="team-summary-total">
                <span>队伍总伤害</span>
                <b>{formatInt(activeSolutionData.damage)}</b>
                <small>
                  方案 {Math.min(activeSolution, solutions.length - 1) + 1} / {solutions.length} ·{' '}
                  {(teamResult.elapsedMs / 1000).toFixed(2)} s · 已计入互拐
                </small>
              </div>
              <div className="team-summary-members">
                {activeSolutionData.members.map((member) => {
                  const memberCharacter = dataset?.characters.find(
                    (entry) => entry.id === member.characterId,
                  )
                  const slotIndex = team.findIndex(
                    (slot) => slot.characterId === member.characterId,
                  )
                  return (
                    <button
                      key={member.characterId}
                      className={`team-summary-member ${slotIndex === resultSlot ? 'active' : ''}`}
                      onClick={() => {
                        if (slotIndex >= 0) setResultSlot(slotIndex)
                      }}
                    >
                      {memberCharacter ? (
                        <img src={avatarUrl(memberCharacter)} alt={memberCharacter.name} />
                      ) : null}
                      <span>
                        <b>{memberCharacter?.name ?? member.characterId}</b>
                        <small>{memberCharacter?.profession}</small>
                      </span>
                      <strong>{formatInt(member.buffedDamage)}</strong>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {!result ? (
            <div className="empty-state">
              <div className="empty-mark">
                <span>✦</span>
              </div>
              <h3>等待解算</h3>
              <p>编入最多 3 名角色，分别设置等级、定弦与灵子后，按队伍总伤害求解。</p>
              <p>每名角色先按主/副元素筛掉错误元素的部件，再在可用部件中枚举五星装备组合；辅助与输出互相计入对方的拐力。</p>
            </div>
          ) : solutions.length ? (
            <div className="result-list">
              {solutions.map((solution, index) => {
                const member = solution.members.find(
                  (entry) => entry.characterId === resultCharacter?.id,
                )
                const candidate = member?.candidate
                if (!candidate) return null
                return (
                  <ResultCard
                    key={`${index}-${candidate.items.map((entry) => entry.item.id).join('-')}`}
                    candidate={candidate}
                    rank={index + 1}
                    bestScore={bestScore}
                    character={resultCharacter ?? dataset!.characters[0]}
                    dataset={dataset!}
                    scoreCaption="队伍总伤害"
                    teamBuffs={member?.teamBuffs ?? []}
                    providedBuffs={member?.providedBuffs ?? []}
                    breakBurst={breakBurst}
                    customRotationActive={Boolean(customRotation.trim())}
                    onOpenRotation={() => setRotationSolution(index)}
                    expanded={expanded.has(index)}
                    onToggle={() => {
                      setActiveSolution(index)
                      setExpanded((previous) => {
                        const next = new Set(previous)
                        if (next.has(index)) next.delete(index)
                        else next.add(index)
                        return next
                      })
                    }}
                    onEntryHover={showAffixTip}
                    onEntryLeave={hideAffixTip}
                    onSkillHover={showSkillTip}
                    onSkillLeave={scheduleSkillTipHide}
                  />
                )
              })}
            </div>
          ) : (
            <div className="result-list">
              {result.candidates.map((candidate, index) => (
                <ResultCard
                  key={candidate.items.map((entry) => entry.item.id).join('-')}
                  candidate={candidate}
                  rank={index + 1}
                  bestScore={bestScore}
                  character={character ?? dataset!.characters[0]}
                  dataset={dataset!}
                  scoreCaption="伤害指数"
                  breakBurst={breakBurst}
                  customRotationActive={Boolean(customRotation.trim())}
                  expanded={expanded.has(index)}
                  onToggle={() =>
                    setExpanded((previous) => {
                      const next = new Set(previous)
                      if (next.has(index)) next.delete(index)
                      else next.add(index)
                      return next
                    })
                  }
                  onEntryHover={showAffixTip}
                  onEntryLeave={hideAffixTip}
                  onSkillHover={showSkillTip}
                  onSkillLeave={scheduleSkillTipHide}
                />
              ))}
            </div>
          )}

          <section className="method-panel">
            <div className="method-head">
              <span className="eyebrow">METHOD</span>
              <h2>计算口径</h2>
            </div>
            <div className="method-grid">
              <div>
                <h3>面板与装备</h3>
                <p>
                  五星装备按 +15、6 星、传奇品阶计入，主属性取满值；每件只保留各词条的最终等级，同名跨装备累加并按 Lv10 质变表结算。装备固定攻防生与超限强度进入第二阶固定池，不吃局外百分比；装备主属性、纯数据词条与灵子副词条中的攻防生百分比属于第二阶局外百分比，不进入战斗内百分比池。
                </p>
              </div>
              <div>
                <h3>灵子</h3>
                <p>
                  仅计入职业匹配或全职业通用的灵子。四星灵子按满星、五星灵子按 0 星，等级跟随角色等级；灵子的元素触发条件按角色主/副属性与循环属性判定，不匹配的效果不计。
                </p>
              </div>
              <div>
                <h3>伤害模型</h3>
                <p>
                  与队伍最高等级同级的无抗、无弱点靶标；防御系数 S/(S+敌防)，S=500+5×攻击方等级；目标等级高于攻击方时每级 ×0.96 等级压制。暴击按期望折算；超限伤害单独按超限暴击率与 200% 暴伤计算。架势破坏默认不计，可在输入面板“详细设置”中开启：所有伤害计入默认基础破韧易伤 ×1.5（未计非超限破韧易伤）；装备计算中失衡类 buff 按 11 秒失衡窗口折算，技能明细中不论持续时间一律按 100% 覆盖计算。奇波、部位倍率与属性克制仍不计。
                </p>
              </div>
              <div>
                <h3>队伍与循环</h3>
                <p>
                  最多 3 人编队，按“辅助先、输出后”的坐标下降互相计拐：辅助的装备按“阈值上限 → 装备/套装拐力 → 充能 → 个人输出”排序，输出再吃辅助的增益；辅助自身携带的灵子、套装团队效果也计入队伍收益，结果卡把自身装备与队友拐力分列。默认按归一化到 3000% 的技能伤害份额表结算；在“详细设置”填写自定义循环时，改用该循环推导的每动作倍率份额参与排序（动态增益覆盖仍在排轴窗口中重算）。整队按总伤害取前 5 套方案；切换角色只改变当前方案中展示的配装，不改变方案排序。辅助增益按技能文本校准到满层/满星近似，元素拐默认队里有对应元素 C；装备充能数值只做近平局裁决。破坏角色暂按纯输出计算，架势击破后续再接。
                </p>
              </div>
            </div>
            <p className="disclaimer">
              游戏数据、文本、立绘与图标版权归《蓝色星原：旅谣》所有。当前资源版本{resourceVersion}。
            </p>
          </section>
        </section>
      </main>

      {affixTip ? (
        <div className="affix-tooltip" style={{ left: tipLeft, top: tipTop }} role="tooltip">
          <div className="affix-tooltip-name">
            <span>{affixTip.name}</span>
            <b>
              Lv{affixTip.level}
              <i>/{affixTip.maxLevel}</i> · {affixTip.scope}
            </b>
          </div>
          <div className="affix-tooltip-effect">{affixTip.desc}</div>
          {affixTip.hasLv10Passive ? (
            <div
              className={`affix-tooltip-note ${
                affixTip.scope === '合计' && affixTip.level >= 10 ? 'is-active' : ''
              }`}
            >
              {affixTip.scope === '合计' && affixTip.level >= 10
                ? 'Lv10 额外被动已生效'
                : 'Lv10 解锁额外被动'}
            </div>
          ) : null}
        </div>
      ) : null}
      {skillTip ? (
        <div
          ref={skillTipRef}
          className="skill-tooltip-position"
          style={{ left: skillTipLeft, top: skillTipTop }}
          onMouseEnter={cancelSkillTipHide}
          onMouseLeave={scheduleSkillTipHide}
        >
          <SkillTooltip combo={skillTip.combo} maxHeight={skillTipMaxHeight} />
        </div>
      ) : null}
      {rotationSolution !== null && teamResult?.solutions[rotationSolution] && dataset ? (
<RotationTimelinePanel
  key={rotationSolution}
  dataset={dataset}
  solution={teamResult.solutions[rotationSolution]}
  initialNotation={customRotation.trim()}
  onClose={() => setRotationSolution(null)}
/>
      ) : null}
    </div>
  )
}
