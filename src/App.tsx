import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import { loadDataset } from './model/dataset'
import { compatibleSouls, soulElementCompatible } from './model/loadout'
import type {
  Candidate,
  Character,
  ComboDamageResult,
  ComboElementDamage,
  ComboMarkDamage,
  ComboMarkPart,
  Dataset,
  OptimizeMode,
  OptimizeRequest,
  OptimizeResponse,
  Soul,
} from './model/types'

const BASE = import.meta.env.BASE_URL

// Sampled from the in-game element marks (promilia.wiki /media/element-marks).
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

// 大月卡（付费战令）灵子，按名称固定标记；id 对照 promilia.wiki。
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
          <span>技能倍率</span>
          <b>
            {factors.multiplier.toFixed(1)}% → {factors.ratio.toFixed(1)}%
          </b>
        </div>
        <div>
          <span>防御系数</span>
          <b>×{factors.defenseFactor.toFixed(3)}</b>
        </div>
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
              <b>
                {combo.fullMultiplier.toFixed(1)}% → {combo.fullFactors.ratio.toFixed(1)}%
              </b>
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

      <h5>有效 buff</h5>
      {combo.buffs.length === 0 ? (
        <p className="skill-tooltip-empty">当前装备没有可展示的增益效果。</p>
      ) : (
        <div className="skill-buff-list">
          {[...baseBuffs, ...fullBuffs].map((buff, index) => (
            <div className="skill-buff-card" key={`${buff.label}-${buff.source}-${index}`}>
              <span className="skill-buff-card-name">
                {buff.scope === 'full' ? <i className="is-full">满</i> : null}
                {buff.label}
              </span>
              <b className="skill-buff-card-value">{buff.value}</b>
              <em className="skill-buff-card-source">{buff.source}</em>
            </div>
          ))}
        </div>
      )}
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
  expanded,
  onToggle,
  onEntryHover,
  onEntryLeave,
  onSkillHover,
  onSkillLeave,
}: ResultCardProps) {
  const relative = bestScore > 0 ? (candidate.score / bestScore) * 100 : 100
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

  return (
    <article className={`result-card ${rank === 1 ? 'is-best' : ''}`}>
      <header className="result-head">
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
        </div>
        <div className="score-block">
          <div className="score-value">{formatInt(candidate.score)}</div>
          <div className="score-caption">
            伤害指数 · {relative.toFixed(2)}%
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

      <div className="stat-strip">
        <div>
          <span>攻击</span>
          <b>{formatInt(candidate.stats.atk)}</b>
        </div>
        <div>
          <span>生命</span>
          <b>{formatInt(candidate.stats.hp)}</b>
        </div>
        <div>
          <span>防御</span>
          <b>{formatInt(candidate.stats.def)}</b>
        </div>
        <div>
          <span>暴击率</span>
          <b>{formatPercent(candidate.stats.critRate)}</b>
        </div>
        <div>
          <span>暴击伤害</span>
          <b>{formatPercent(candidate.stats.critDmg, 0)}</b>
        </div>
        <div>
          <span>超限强度</span>
          <b>{formatInt(candidate.stats.overload)}</b>
        </div>
        <div>
          <span>超限会心</span>
          <b>{formatPercent(candidate.stats.overloadCrit)}</b>
        </div>
        <div>
          <span>增伤</span>
          <b>{formatPercent(candidate.stats.damageBonus)}</b>
        </div>
      </div>

      <div className="element-line">
        {[character.mainElement, character.subElement]
          .filter((element): element is string => Boolean(element))
          .filter(
            (element, index, list) =>
              list.indexOf(element) === index &&
              (index === 0 || (candidate.stats.elements[element] ?? 0) > 0),
          )
          .map((element) => (
            <span key={element} style={elementStyle(element)}>
              {element}属性增伤 +{formatPercent(candidate.stats.elements[element] ?? 0)}
            </span>
          ))}
        {candidate.stats.pen > 0 ? (
          <span className="muted-chip">防御穿透 {formatPercent(candidate.stats.pen)}</span>
        ) : null}
        {candidate.stats.flatPen > 0 ? (
          <span className="muted-chip">固定穿透 {formatInt(candidate.stats.flatPen)}</span>
        ) : null}
        {candidate.stats.overloadDmg > 0 ? (
          <span className="muted-chip">超限增伤 {formatPercent(candidate.stats.overloadDmg)}</span>
        ) : null}
      </div>

      <button className="details-toggle" onClick={onToggle} aria-expanded={expanded}>
        {expanded ? '收起细节' : '查看伤害、技能与套装'}
        <span>{expanded ? '−' : '+'}</span>
      </button>

      {expanded ? (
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
                {candidate.components.map((component) => (
                  <tr key={component.category}>
                    <td>{component.category}</td>
                    <td>{component.ratio.toFixed(1)}%</td>
                    <td>{formatInt(component.damage)}</td>
                    <td>
                      {candidate.score > 0
                        ? `${((component.damage / candidate.score) * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="formula-note">
              统一按 3000% 名义倍率归一化；超限伤害按消耗印记次数单独计入，暴击率与暴伤按期望折算。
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
              <span>技能 Lv{candidate.skillLevel}</span>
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
  const [characterId, setCharacterId] = useState('')
  const [levelIndex, setLevelIndex] = useState(LEVEL_STOPS.length - 1)
  const [grade, setGrade] = useState(0)
  const [soulId, setSoulId] = useState<string | null>(null)
  const [soulStar, setSoulStar] = useState(0)
  const [mode, setMode] = useState<OptimizeMode>('max')
  const [solving, setSolving] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<OptimizeResponse | null>(null)
  const [expanded, setExpanded] = useState<number | null>(0)
  const [dirty, setDirty] = useState(false)
  const [affixTip, setAffixTip] = useState<AffixTooltipState | null>(null)
  const [skillTip, setSkillTip] = useState<SkillTooltipState | null>(null)
  const [skillTipSize, setSkillTipSize] = useState({ width: 0, height: 0 })
  const workerRef = useRef<Worker | null>(null)
  const resultsRef = useRef<HTMLElement | null>(null)
  const bannerRef = useRef<HTMLDivElement | null>(null)
  const skillTipTimer = useRef<number | null>(null)
  const skillTipRef = useRef<HTMLDivElement | null>(null)
  const bootstrapped = useRef(false)
  const seqRef = useRef(0)
  const pendingRequest = useRef<OptimizeRequest | null>(null)

  const levelStage = LEVEL_STOPS[levelIndex]
  const level = levelStage.level
  const rankLimit = levelStage.rankLimit

  useEffect(() => {
    loadDataset()
      .then(setDataset)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
  }, [])

  const runSolve = useCallback((request: OptimizeRequest) => {
    const worker = workerRef.current
    if (!worker) {
      pendingRequest.current = request
      return
    }
    const seq = ++seqRef.current
    setSolving(true)
    setError(null)
    setProgress(0)
    setDirty(false)
    worker.postMessage({ ...request, seq })
  }, [])

  useEffect(() => {
    const worker = new Worker(new URL('./worker/optimizer.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data
      if (message.seq !== undefined && message.seq !== seqRef.current) return
      if (message.type === 'progress') {
        setProgress(message.total > 0 ? message.done / message.total : 0)
      } else if (message.type === 'result') {
        setResult(message.result)
        setSolving(false)
        setProgress(1)
        setExpanded(0)
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: 0, behavior: 'smooth' })
        })
      } else {
        setError(message.message)
        setSolving(false)
      }
    }
    worker.onerror = (event) => {
      setError(event.message || '求解线程发生错误')
      setSolving(false)
    }
    workerRef.current = worker
    if (pendingRequest.current) {
      const queued = pendingRequest.current
      pendingRequest.current = null
      runSolve(queued)
    }
    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [runSolve])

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

  useEffect(() => {
    if (!dataset || bootstrapped.current) return
    const first = [...dataset.characters].sort((a, b) => b.rarity - a.rarity)[0]
    if (!first) return
    bootstrapped.current = true
    setCharacterId(first.id)
    const souls = compatibleSouls(dataset, first)
    const preferred =
      souls.find((entry) => entry.id === first.signatureSoulId) ??
      souls.find((entry) => entry.rarity === 5 && soulElementCompatible(entry, first)) ??
      souls.find((entry) => entry.rarity === 5) ??
      souls[0] ??
      null
    setSoulId(preferred?.id ?? null)
    setSoulStar(preferred ? (preferred.rarity >= 5 ? 0 : 4) : 0)
    // The first solve is explicit: this effect only establishes the initial
    // character/soul selection and never starts the optimizer.
  }, [dataset])

  const character = useMemo(
    () => dataset?.characters.find((entry) => entry.id === characterId) ?? null,
    [dataset, characterId],
  )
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

  const markDirty = () => {
    setDirty(true)
    if (solving) {
      // Changing an input while the worker is running makes the in-flight
      // result stale; drop it and let the user start a fresh solve.
      seqRef.current += 1
      pendingRequest.current = null
      setSolving(false)
      setProgress(0)
    }
  }

  const chooseCharacter = (next: Character) => {
    seqRef.current += 1
    pendingRequest.current = null
    setSolving(false)
    setProgress(0)
    setCharacterId(next.id)
    const nextSouls = dataset ? compatibleSouls(dataset, next) : []
    const preferred =
      nextSouls.find((entry) => entry.id === next.signatureSoulId) ??
      nextSouls.find((entry) => entry.rarity === 5 && soulElementCompatible(entry, next)) ??
      nextSouls.find((entry) => entry.rarity === 5) ??
      nextSouls[0] ??
      null
    setSoulId(preferred?.id ?? null)
    setSoulStar(preferred ? (preferred.rarity >= 5 ? 0 : 4) : 0)
    setResult(null)
    setDirty(true)
  }

  const solve = () => {
    if (!character) return
    runSolve({
      characterId: character.id,
      grade,
      soulId,
      soulStar,
      level,
      rankLimit,
      mode,
    })
  }

  const bestScore = result?.candidates[0]?.score ?? 0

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
          <span>同级无抗靶标</span>
          <a href="https://promilia.wiki" target="_blank" rel="noreferrer">
            数据来源 promilia.wiki
          </a>
        </div>
      </header>

      <main className="layout">
        <aside className="control-panel">
          <section className="control-section">
            <div className="section-heading">
              <span className="eyebrow">01</span>
              <h2>选择角色</h2>
            </div>
            <div className="character-grid">
              {sortedCharacters.map((entry) => {
                const elements = [entry.mainElement, entry.subElement]
                  .filter(Boolean)
                  .join('·')
                return (
                  <button
                    key={entry.id}
                    className={`character-card ${entry.id === characterId ? 'active' : ''}`}
                    onClick={() => chooseCharacter(entry)}
                    aria-pressed={entry.id === characterId}
                  >
                    <img src={avatarUrl(entry)} alt={entry.name} loading="lazy" />
                    <span className="character-name">{entry.name}</span>
                    <span className="character-elements" title={elements}>
                      <span
                        className="character-element"
                        style={elementStyle(entry.mainElement)}
                      >
                        {entry.mainElement}
                      </span>
                      {entry.subElement ? (
                        <span
                          className="character-element"
                          style={elementStyle(entry.subElement)}
                        >
                          {entry.subElement}
                        </span>
                      ) : null}
                    </span>
                  </button>
                )
              })}
            </div>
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
                  setLevelIndex(Number(event.target.value))
                  markDirty()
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
                  onClick={() => {
                    setGrade(value)
                    markDirty()
                  }}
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
                value={soulId ?? ''}
                onChange={(event) => {
                  const value = event.target.value
                  const next = souls.find((entry) => entry.id === value) ?? null
                  setSoulId(value || null)
                  setSoulStar(next ? (next.rarity >= 5 ? 0 : 4) : 0)
                  markDirty()
                }}
              >
                <option value="">不携带灵子</option>
                {sortedSouls.map((soul) => {
                  const tags = character ? soulTags(soul, character) : []
                  return (
                    <option value={soul.id} key={soul.id}>
                      {RARITY_LABEL[soul.rarity] ?? `${soul.rarity}星`} · {soul.name} ·{' '}
                      {soul.profession}
                      {tags.length ? ` · ${tags.join(' · ')}` : ''}
                    </option>
                  )
                })}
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
                        setSoulStar(Number(event.target.value))
                        markDirty()
                      }}
                    />
                    <b>★{soulStar}</b>
                  </div>
                  <p className="field-hint">
                    四星灵子默认满星（★4），五星灵子默认 0 星（★0）；可拖动调整当前技能阶段。
                  </p>
                </>
              ) : (
                <p className="field-hint">不携带灵子时，仅计算角色本体与装备。</p>
              )}
            </div>
          </section>

          <section className="control-section">
            <div className="section-heading">
              <span className="eyebrow">04</span>
              <h2>评分模式</h2>
            </div>
            <div className="mode-row">
              <button
                className={`mode-card ${mode === 'max' ? 'active' : ''}`}
                onClick={() => {
                  setMode('max')
                  markDirty()
                }}
              >
                <b>满层期望</b>
                <span>触发型效果按满层、持续覆盖计入</span>
              </button>
              <button
                className={`mode-card ${mode === 'stable' ? 'active' : ''}`}
                onClick={() => {
                  setMode('stable')
                  markDirty()
                }}
              >
                <b>仅常驻</b>
                <span>只计无触发条件的稳定面板</span>
              </button>
            </div>
          </section>

          <button className={`solve-button ${solving ? 'solving' : ''}`} onClick={solve} disabled={solving || !dataset}>
            {solving ? (
              <>
                <span>正在枚举 1,440,000 种组合</span>
                <b>{(progress * 100).toFixed(0)}%</b>
              </>
            ) : (
              <>
                <span>解算最优装备</span>
                <b>→</b>
              </>
            )}
            {solving ? <i className="progress-fill" style={{ width: `${progress * 100}%` }} /> : null}
          </button>
          {error ? <p className="error-note">{error}</p> : null}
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
                <b>参数已变更</b>
                <span>请重新计算当前条件下的最优装备。</span>
              </div>
              <button
                className="refresh-banner-button"
                onClick={solve}
                disabled={!dataset || solving}
              >
                重新计算
              </button>
            </div>
          ) : null}
          <div className="results-heading">
            <div>
              <span className="eyebrow">SOLUTION</span>
              <h2>最优五套装备</h2>
              <p>
                {character
                  ? `${character.name} · ${character.profession} · ${levelStage.label} · 临阶${levelStage.rankLabel} · ${grade === 0 ? '未定弦' : `定弦${grade}`} · ${selectedSoul?.name ?? '无灵子'}`
                  : '选择角色后开始解算'}
              </p>
            </div>
            {result ? (
              <div className="result-meta">
                <span>{result.combos.toLocaleString('zh-CN')} 组合</span>
                <span>{(result.elapsedMs / 1000).toFixed(2)} s</span>
                <span>{mode === 'max' ? '满层期望' : '仅常驻'}</span>
              </div>
            ) : null}
          </div>

          {!result ? (
            <div className="empty-state">
              <div className="empty-mark">
                <span>✦</span>
              </div>
              <h3>等待解算</h3>
              <p>选定角色、等级、定弦与灵子后，枚举 16 × 10 × 10 × 30 × 30 种五星装备组合。</p>
              <p>结果按期望伤害指数排序，并按套装组合去重，给出五条不同路线。</p>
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
                  expanded={expanded === index}
                  onToggle={() => setExpanded(expanded === index ? null : index)}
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
                  五星装备按 +15、6 星、传奇品阶计入，主属性取满值；每件只保留各词条的最终等级，同名跨装备累加并按 Lv10 质变表结算。装备固定攻防生与超限强度进入第二阶固定池，不吃局外百分比。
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
                  同级无抗、无弱点靶标，防御系数 500/(500+敌防)，暴击按期望折算；超限伤害单独按超限暴击率与 200% 暴伤计算。暂不计架势破坏与奇波。
                </p>
              </div>
              <div>
                <h3>循环假设</h3>
                <p>
                  每个角色按归一化到 3000% 的技能伤害份额表计算，消耗印记的超限伤害按次数追加。结果用于同角色内的装备比较，不等同于实战木桩伤害。
                </p>
              </div>
            </div>
            <p className="disclaimer">
              非官方工具。数据与图标来自 promilia.wiki（数据版本 {dataset?.meta.version ?? '—'}），公式依据站内伤害计算器反推；未计入好感度加成。版本更新后请以游戏内实测为准。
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
    </div>
  )
}
