import type {
  BuffTag,
  Candidate,
  Character,
  Dataset,
  Effect,
  FinalStats,
  OptimizeRequest,
  OptimizeResponse,
  SkillLevels,
  TeamBuffView,
  TeamMemberResult,
  TeamSolution,
  TeamSolutionMember,
  TeamSolveResponse,
  ThresholdView,
} from './types'
import {
  breakWindowCoverage,
  classifyEffectTags,
  CONDITIONAL_TAG,
  hasDefaultNonFullCoverageTag,
  PERMANENT_TAG,
  TARGET_TAG,
} from './buffTags'
import {
  conditionalPolicyFromRequest,
  effectBuffKey,
  type ConditionalBuffPolicy,
} from './conditionalBuffs'
import { optimize } from './optimize'
import { buildCustomRotationCharacters } from './rotationScoring'
import { comboSkillLevel, skillEffectsAtLevel, skillLevelsAtRank } from './loadout'
import {
  ALL_ELEMENT_INDEX,
  comboDamage,
  damageOf,
  ELEMENT_IDS,
  effectStatKey,
  EXTRA,
  IDX,
  finalStats,
  scoreFast,
} from './stats'

/**
 * Team buffs are approximated from the support kit's max-grade, max-stack
 * description.  Every op is a raw stat delta; pct*100 is deliberate because
 * the raw vector stores percent stats in hundredths (5% = 500).
 */
interface BuffOp {
  index: number
  delta: number
  /** Unscaled break delta, used when skill details assume full coverage. */
  fullDelta?: number
  /** 主控-only buffs (shield / main-character attack) */
  mainOnly?: boolean
  /** 自身-only buff (e.g. 佩佩定弦1 自身攻击); never propagated to teammates. */
  selfOnly?: boolean
  /** Already present in the source's own raw stats; only propagate to teammates. */
  selfApplied?: boolean
  /** Requires the target to be in the stance-break window. */
  requiresBreak?: boolean
  /** Healing-triggered buff: only valid when the carrier can actually heal. */
  requiresHeal?: boolean
  /** Display overrides for soul/set effects. */
  label?: string
  source?: string
  permanent?: boolean
  tags?: BuffTag[]
  /** Cap for attribute-scaled buffs; preview shows 至多 this value. */
  max?: number
  /** Value depends on unsolved gear; left preview should not show it. */
  dynamic?: boolean
  /** Internal accumulator; not a displayable buff card. */
  hidden?: boolean
  /** Team-set identity; one copy per set id across the whole party. */
  setId?: string
  /** Stable buff identity for the per-character "计入条件buff" selection. */
  conditionalKey?: string
  /** Yellow-tagged buff not marked "视为全覆盖": listed but not counted. */
  excluded?: boolean
}

const pctStat = (id: string, value: number): BuffOp => ({ index: IDX[id], delta: value })
const rawPct = (id: string, value: number): BuffOp => ({ index: IDX[id], delta: value })
/** Permanent aura whose duration covers the triggering skill's cooldown. */
const perm = (op: BuffOp): BuffOp => ({ ...op, permanent: true })
const from = (op: BuffOp, source: string): BuffOp => ({ ...op, source })

// 全属性增伤同时覆盖无属性与九大元素（§2.1 暗印记·神秘）。
const ELEMENT_STAT_IDS = ['51', '52', '53', '54', '55', '56', '57', '58', '59', '60']
const ELEMENT_INDEXES = new Set(ELEMENT_STAT_IDS.map((id) => IDX[id]))
const element = (name: string, value: number): BuffOp => pctStat(ELEMENT_IDS[name], value)
const allElements = (value: number): BuffOp[] => [
  ...ELEMENT_STAT_IDS.map((id) => pctStat(id, value)),
  { index: ALL_ELEMENT_INDEX, delta: value, hidden: true },
]
const damage = (value: number): BuffOp => pctStat('21', value)
const critRate = (value: number): BuffOp => pctStat('7', value)
const critDamage = (value: number): BuffOp => pctStat('8', value)
const pen = (value: number): BuffOp => pctStat('29', value)
const vulnerability = (value: number): BuffOp => ({ index: EXTRA.vuln, delta: value })
const elementVuln = (name: string, value: number): BuffOp => ({
  ...pctStat(ELEMENT_IDS[name], value),
  label: `${name}易伤`,
})
const attackPercent = (value: number): BuffOp => rawPct('1001', value)
const mainAttackPercent = (value: number): BuffOp => ({ ...rawPct('1001', value), mainOnly: true })
const mainAttackFlat = (value: number): BuffOp => ({ ...rawPct('2001', value), mainOnly: true })
const mainDamage = (value: number): BuffOp => ({ ...damage(value), mainOnly: true })
const heavyDamage = (value: number): BuffOp => pctStat('127', value)
const overloadPercent = (value: number): BuffOp => rawPct('1229', value)
const overloadCrit = (value: number): BuffOp => pctStat('231', value)

type SupportProfile = (stats: FinalStats, grade: number) => BuffOp[]

/**
 * Max-grade / max-stack team contribution.  Uptime and element coverage are
 * assumed 1: the user's model assumes the team contains the matching element.
 */
const SUPPORT_PROFILES: Record<string, SupportProfile> = {
  // 寒悠悠：定弦6 火伤 16；灼灼超限强度 16；星决继承超限强度 24。
  '101003': (_stats, grade) => [
    ...(grade >= 1
      ? [
          from(
            elementVuln('火', 12),
            '寒悠悠·定弦1·谜图指向',
          ),
        ]
      : []),
    ...(grade >= 6
      ? [perm({ ...element('火', 16), source: '寒悠悠·定弦6·宝物登场' })]
      : []),
    perm({ ...overloadPercent(16), source: '寒悠悠·灼灼（重击/星携）' }),
    perm({ ...overloadPercent(24), source: '寒悠悠·星决·沐星雨' }),
  ],
  // 芃芃：星决 20，定弦2 后 +8；重击 6%×3。
  '101007': (_stats, grade) => {
    const value = grade >= 2 ? 28 : 20
    const source =
      grade >= 2
        ? '芃芃·星决·猛虎扑食 + 定弦2·刚中带柔'
        : '芃芃·星决·猛虎扑食'
    return [
      perm(from(element('火', value), source)),
      perm(from(element('地', value), source)),
      ...(grade >= 4
        ? [
            from(
              elementVuln('火', 16),
              '芃芃·定弦4·进退有度',
            ),
            from(
              elementVuln('地', 16),
              '芃芃·定弦4·进退有度',
            ),
          ]
        : []),
      from(heavyDamage(18), '芃芃·天赋·连珠拳'),
    ]
  },
  // 佩佩：定弦1 星鸣技命中使敌方防御降低 20%、自身攻击力提高 20%（10 秒）。
  // 两条在数据里都标为 onHit，未进入自身 raw；这里都作为可勾选的条件项：
  // 减防作用于敌方（队伍共享），自身攻击只作用于佩佩本人（selfOnly）。
  '101008': (_stats, grade) =>
    grade >= 1
      ? [
          from({ index: EXTRA.enemyDef, delta: 20 }, '佩佩·定弦1·抱竹吐纳'),
          from(
            { ...attackPercent(20), selfOnly: true },
            '佩佩·定弦1·抱竹吐纳',
          ),
        ]
      : [],
  // 兰香子：全属性 5%×3 + 每 240 超限强度 +1%（单层上限 +10%），超限会心 15%，星决增伤 30%
  '101014': (stats, grade) => {
    // 初始 5%，每 240 超限强度额外 +1%，总上限 10%/层（额外上限 5%）。
    const perStack = 5 + Math.min(5, Math.floor(stats.overload / 240))
    return [
      ...allElements(perStack * 3).map((op) =>
        from({ ...op, max: 30 }, '兰香子·天赋·鼓起勇气'),
      ),
      ...(grade >= 2
        ? [from(overloadCrit(15), '兰香子·定弦2·百毒不侵')]
        : []),
      ...(grade >= 6
        ? [
            ...allElements(10).map((op) =>
              from(op, '兰香子·定弦6·魂安身宁'),
            ),
            from(
              // 定弦6 数据效果已在本人 raw 中提供减防；此 op 只向队友传播。
              { index: EXTRA.enemyDef, delta: 12, selfApplied: true },
              '兰香子·定弦6·魂安身宁',
            ),
          ]
        : []),
      perm(from(damage(30), '兰香子·星决·深窟幽兰')),
    ]
  },
  // 莉莉：风伤 20 + 定弦2 15；主控攻击 定弦4/6 10→15。
  '102001': (_stats, grade) => {
    const wind = grade >= 2 ? 35 : 20
    const windSource =
      grade >= 2
        ? '莉莉·星鸣·不屈之心 + 定弦2·随风绒羽'
        : '莉莉·星鸣·不屈之心'
    const attack = grade >= 6 ? 15 : grade >= 4 ? 10 : 0
    const attackSource =
      grade >= 6
        ? '莉莉·定弦4·天翔光耀 + 定弦6·永恒盟约'
        : '莉莉·定弦4·天翔光耀'
    return [
      from(element('风', wind), windSource),
      ...(grade >= 1
        ? [
            from(
              elementVuln('风', 15),
              '莉莉·定弦1·巡礼初誓',
            ),
          ]
        : []),
      ...(attack > 0
        ? [from(mainAttackPercent(attack), attackSource)]
        : []),
    ]
  },
  // 米蒂：定弦4 超限强度 + 定弦2 雷易伤
  '108003': (_stats, grade) => [
    ...(grade >= 4
      ? [perm(from(overloadPercent(15), '米蒂·定弦4·飞越迷雾'))]
      : []),
    ...(grade >= 2
      ? [from(elementVuln('雷', 15), '米蒂·定弦2·心脏砰砰直跳')]
      : []),
  ],
  // 星临者：全属性 + 攻击 + 穿透
  '199001': (_stats, grade) => {
    const passive = grade >= 4 ? 20 : 10
    const passiveSource =
      grade >= 4
        ? '星临者·星之鸣响 + 定弦4·烬焰遗痕'
        : '星临者·星之鸣响'
    const penValue = grade >= 4 ? 15 : 10
    const penSource =
      grade >= 4
        ? '星临者·辉映（普攻/星鸣）+ 定弦4·烬焰遗痕'
        : '星临者·辉映（普攻/星鸣）'
    return [
      ...allElements(passive).map((op) =>
        from({ ...op, label: '全属性易伤' }, passiveSource),
      ),
      ...(grade >= 6
        ? allElements(15).map((op) =>
            from(op, '星临者·定弦6·星序微明'),
          )
        : []),
      from(attackPercent(10), '星临者·星携·星辉之环'),
      from(pen(penValue), penSource),
    ]
  },
  '199002': (_stats, grade) => {
    const passive = grade >= 4 ? 20 : 10
    const passiveSource =
      grade >= 4
        ? '星临者·星之鸣响 + 定弦4·烬焰遗痕'
        : '星临者·星之鸣响'
    const penValue = grade >= 4 ? 15 : 10
    const penSource =
      grade >= 4
        ? '星临者·辉映（普攻/星鸣）+ 定弦4·烬焰遗痕'
        : '星临者·辉映（普攻/星鸣）'
    return [
      ...allElements(passive).map((op) =>
        from({ ...op, label: '全属性易伤' }, passiveSource),
      ),
      ...(grade >= 6
        ? allElements(15).map((op) =>
            from(op, '星临者·定弦6·星序微明'),
          )
        : []),
      from(attackPercent(10), '星临者·星携·星辉之环'),
      from(pen(penValue), penSource),
    ]
  },
  // 枫糖：星鸣攻击/增伤，天赋光/木，定弦6 超限强度
  '199008': (_stats, grade) => [
    perm(from(attackPercent(5), '枫糖·星鸣·闪亮旋风')),
    perm(from(damage(5), '枫糖·星鸣·闪亮旋风')),
    perm(from(element('光', 18), '枫糖·天赋·喵呜斗志')),
    perm(from(element('木', 18), '枫糖·天赋·喵呜斗志')),
    ...(grade >= 4
      ? [
          from(
            elementVuln('光', 8),
            '枫糖·定弦4·喵呜！尾尖的旋律',
          ),
        ]
      : []),
    ...(grade >= 6
      ? [from(overloadPercent(12), '枫糖·定弦6·握紧！星星的连结')]
      : []),
  ],
  // 米砂：星决 16 + 每 1000 生命 +1%（上限 32）；拾取每层 4 + 每 4000 生命 +1%（上限 8）×4；荆棘减防 20%（定弦1起可叠2层 → 40%）
  '107002': (stats, grade) => {
    // 星决初始 16%（总额外上限 32%）；拾取每层初始 4%（总额外上限 8%）。
    const star = 16 + Math.min(16, Math.floor(stats.hp / 1000))
    const passive = (4 + Math.min(4, Math.floor(stats.hp / 4000))) * 4
    const source = '米砂·星决·森之祈愿 + 天赋·育树之风'
    return [
      perm(from({ ...element('木', star + passive), max: 64 }, source)),
      perm(from({ ...element('风', star + passive), max: 64 }, source)),
      ...(grade >= 4
        ? [
            from(
              { ...element('木', 16), max: 16 },
              '米砂·定弦4·树冠于风语中延展',
            ),
            from(
              { ...element('风', 16), max: 16 },
              '米砂·定弦4·树冠于风语中延展',
            ),
          ]
        : []),
      ...(grade >= 6
        ? [
            from(
              { ...element('木', 24), max: 24 },
              '米砂·定弦6·果实于岁月中酝酿',
            ),
            from(
              { ...element('风', 24), max: 24 },
              '米砂·定弦6·果实于岁月中酝酿',
            ),
          ]
        : []),
      ...(grade >= 2
        ? [
            from(
              elementVuln('木', 15),
              '米砂·定弦2·枝叶于渴望中蔓延',
            ),
            from(
              elementVuln('风', 15),
              '米砂·定弦2·枝叶于渴望中蔓延',
            ),
          ]
        : []),
      from(
        { index: EXTRA.enemyDef, delta: grade >= 1 ? 40 : 20 },
        '米砂·荆棘（普攻4/重击）',
      ),
    ]
  },
  // 璐璐卡：暴击率 10 + 每 1600 生命 +1%（上限 20）+ 星决 20；暴伤 15 + 每 1000 生命 +1%（上限 30）+ 定弦 20
  '108002': (stats, grade) => [
    // 智慧之灵初始 10%，生命只提升到总上限 20%（额外上限 10%），星决另 +20%。
    perm({
      ...critRate(10 + Math.min(10, Math.floor(stats.hp / 1600)) + 20),
      max: 40,
      source: '璐璐卡·星鸣·智慧之灵 + 星决·万灵的誓约',
    }),
    // 星携治疗初始 15%，生命只提升到总上限 30%（额外上限 15%）；
    // 六定弦使天赋技提供的暴伤增幅额外 +30%，所以 0/6 定分别为 30%/60%。
    perm({
      ...critDamage(
        15 + Math.min(15, Math.floor(stats.hp / 1000)) + (grade >= 6 ? 30 : 0),
      ),
      max: grade >= 6 ? 60 : 30,
      source:
        grade >= 6
          ? '璐璐卡·天赋·萨满的祈愿 + 定弦6·直到一切安宁'
          : '璐璐卡·天赋·萨满的祈愿',
    }),
    ...(grade >= 1
      ? [
          from(
            critDamage(20),
            '璐璐卡·定弦1·祖灵啊，请回应我',
          ),
        ]
      : []),
    ...(grade >= 6
      ? [
          from(
            // 本人 raw 已含勇气之灵的 20% 减防；此 op 只向队友传播。
            { index: EXTRA.enemyDef, delta: 20, selfApplied: true },
            '璐璐卡·定弦6·直到一切安宁',
          ),
        ]
      : []),
    // 流水之灵与定弦6勇气之灵是两个独立的减防元素，可以共存并叠到 40%：
    // 重击水柱的 TBuff 108002239 注入子元素 108002235；G6 的召唤物 310963
    // 使用 310963008。两者都是 DEF/Percentage/-2000、combineType=Cover、
    // mutuallyExclusiveId=0，但 elementConfigId 不同：IsSameElement 不成立、
    // IsMutuallyExclusiveElement 因 mutex 为 0 直接返回 false，所以 Cover
    // 不会移除另一个；AliveProperty.ChangeProperty 的 Percentage 分支把两次
    // -20% 直接相加。故流水之灵在所有定弦下都保留为独立的 20% 条件项。
    from(
      { index: EXTRA.enemyDef, delta: 20 },
      '璐璐卡·流水之灵（重击蓄力）',
    ),
  ],
  // 卡塔露：定弦2 增伤；星携攻击（定弦6 20%→40%）；星鸣易伤（10%→20%）
  '108005': (stats, grade) => {
    const attackRatio = grade >= 6 ? 0.4 : 0.2
    const vuln = grade >= 6 ? 20 : 10
    const attackSource =
      grade >= 6
        ? '卡塔露·星携·不屈者 + 定弦6·眼眸闪亮'
        : '卡塔露·星携·不屈者'
    const vulnSource =
      grade >= 6
        ? '卡塔露·星鸣·掩身冲锋 + 定弦6·眼眸闪亮'
        : '卡塔露·星鸣·掩身冲锋'
    return [
      ...(grade >= 2
        ? [from(mainDamage(10), '卡塔露·定弦2·蹄印轻踏')]
        : []),
      from(
        { ...mainAttackFlat(stats.def * attackRatio), dynamic: true },
        attackSource,
      ),
      from(vulnerability(vuln), vulnSource),
    ]
  },
  // 艾妮丝：星鸣攻击 8→16（定弦1）；主控攻击 8；星决重击 15→25（定弦4）
  '112002': (_stats, grade) => {
    const attack = grade >= 1 ? 16 : 8
    const attackSource =
      grade >= 1
        ? '艾妮丝·星鸣·不许捣乱哦 + 定弦1·浮云与咩呜狼'
        : '艾妮丝·星鸣·不许捣乱哦'
    const heavy = grade >= 4 ? 25 : 15
    const heavySource =
      grade >= 4
        ? '艾妮丝·星决·治疗时间到 + 定弦4·大草原上的红宝虫'
        : '艾妮丝·星决·治疗时间到'
    return [
      perm(from(attackPercent(attack), attackSource)),
      ...(grade >= 2
        ? [
            from(
              elementVuln('光', 8),
              '艾妮丝·定弦2·西格尼侦探',
            ),
          ]
        : []),
      from(mainAttackPercent(8), '艾妮丝·星携·后勤保障'),
      perm(from(heavyDamage(heavy), heavySource)),
    ]
  },
}

function teamEffectIsPermanent(effect: Effect, character: Character): boolean {
  if (!effect.triggered) return true
  const duration = effect.text?.match(/持续(\d+(?:\.\d+)?)秒/)?.[1]
  if (!duration) {
    // Static team effects (set bonuses, soul passives) have no duration;
    // only conditional/triggered wording keeps them out of the perpetual list.
    return !/每次|当|触发|命中|施放|引爆|消耗|受到|处于|击破|闪避|格挡|拾取|切换/.test(
      effect.text ?? '',
    )
  }
  const category = ['星鸣技', '星决技', '星携技', '普攻', '重击'].find((entry) =>
    effect.text?.includes(entry),
  )
  const cd = category ? (character.cooldowns?.[category] ?? 0) : 0
  if (cd > 0) return Number(duration) >= cd
  const text = effect.text ?? ''
  return (
    /星决技|普攻|重击/.test(text) ||
    /引爆|命中|施放|召唤|拾取|攻击|切换|离场/.test(text)
  )
}

function effectOps(
  dataset: Dataset,
  effect: Effect,
  source: string,
  selfApplied: boolean,
  character: Character,
): BuffOp[] {
  const text = effect.text ?? ''
  // Target debuffs written as "使敌方受到的伤害提高" are party-wide too.
  if (!/全队|主控角色|队友|受治疗角色|受到治疗|敌方受到|敌人受到/.test(text)) return []
  const stacks = effect.stacks && effect.stacks > 0 ? effect.stacks : 1
  const requiresBreak = effect.condition === 'break'
  const requiresHeal = effect.condition === 'onHeal'
  const coverage = requiresBreak ? breakWindowCoverage(effect) : 1
  const delta = effect.value * stacks * coverage
  const mainOnly = text.includes('主控角色') && !text.includes('全队')
  const common = {
    mainOnly,
    // Break buffs are carried by the source's own stats when its break window
    // is enabled, so the source must not receive its own team copy again.
    selfApplied: selfApplied || requiresBreak,
    requiresBreak,
    requiresHeal,
    ...(requiresBreak ? { fullDelta: effect.value * stacks } : {}),
    source,
    permanent: teamEffectIsPermanent(effect, character),
    tags: classifyEffectTags(effect, character),
    conditionalKey: effectBuffKey(effect),
  }
  if (effect.kind === 'stat' && effect.stat) {
    const index = IDX[effectStatKey(effect) ?? '']
    if (index === undefined) return []
    return [
      {
        index,
        delta,
        ...common,
        label: dataset.stats[effect.stat] ?? effect.stat,
      },
    ]
  }
  if (effect.kind === 'allElement') {
    return [
      ...ELEMENT_STAT_IDS.map((id) => ({
        index: IDX[id],
        delta,
        ...common,
        label: '全属性增伤',
      })),
      { index: ALL_ELEMENT_INDEX, delta, ...common, hidden: true },
    ]
  }
  if (effect.kind === 'overloadDmg') {
    return [{ index: EXTRA.overloadDmg, delta, ...common, label: '超限伤害' }]
  }
  if (effect.kind === 'enemyDef') {
    return [{ index: EXTRA.enemyDef, delta, ...common, label: '敌方防御降低' }]
  }
  if (effect.kind === 'vuln') {
    return [{ index: EXTRA.vuln, delta, ...common, label: '易伤' }]
  }
  return []
}

const SOUL_TEAM_CACHE = new WeakMap<Dataset, Map<string, BuffOp[]>>()

function soulTeamOps(
  dataset: Dataset,
  character: Character,
  soulId: string | null | undefined,
  star?: number,
): BuffOp[] {
  if (!soulId) return []
  const fallback = dataset.souls.find((entry) => entry.id === soulId)?.rarity ?? 5
  const wanted = Math.max(0, Math.min(4, Math.round(star ?? (fallback >= 5 ? 0 : 4))))
  const key = `${character.id}:${soulId}:${wanted}`
  let cache = SOUL_TEAM_CACHE.get(dataset)
  if (!cache) {
    cache = new Map()
    SOUL_TEAM_CACHE.set(dataset, cache)
  }
  const cached = cache.get(key)
  if (cached) return cached
  const soul = dataset.souls.find((entry) => entry.id === soulId)
  if (!soul) return []
  const grade = soul.grades.find((entry) => entry.grade === wanted)
  const ops = grade
    ? grade.effects.flatMap((effect) =>
        effectOps(dataset, effect, `灵子·${soul.name} ★${wanted}`, true, character),
      )
    : []
  cache.set(key, ops)
  return ops
}

function setTeamOps(
  dataset: Dataset,
  character: Character,
  sets: { setId: string; pieces: number }[] | undefined,
): BuffOp[] {
  if (!sets?.length) return []
  const ops: BuffOp[] = []
  for (const entry of sets) {
    const set = dataset.sets.find((item) => item.id === entry.setId)
    if (!set) continue
    for (const bundle of set.effects) {
      // Every team-facing set effect in this dataset is the 4-piece bonus.
      // 2-piece bonuses are personal only and must not enter team propagation.
      if (bundle.pieces !== 4 || bundle.pieces > entry.pieces) continue
      for (const effect of bundle.effects) {
        ops.push(
          ...effectOps(
            dataset,
            effect,
            `套装·${set.name} ${bundle.pieces}件`,
            effect.condition === 'self',
            character,
          ).map((op) => ({ ...op, setId: set.id })),
        )
      }
    }
  }
  return ops
}

export interface SupportSources {
  grade?: number
  soulId?: string | null
  soulStar?: number
  sets?: { setId: string; pieces: number }[]
  skillLevels?: SkillLevels
}

/**
 * A character or soul can supply healing for onHeal-triggered buffs.
 * Keep this list in sync with the local client text (healing skills, and
 * souls whose effect restores HP).  Shields are not healing here.
 */
const HEALING_CHARACTER_IDS = new Set(['107002', '108001', '108002', '112002'])
const HEALING_SOUL_IDS = new Set(['10032', '10107'])

export function canProvideHealing(
  character: Character,
  soulId?: string | null,
): boolean {
  return HEALING_CHARACTER_IDS.has(character.id) || (Boolean(soulId) && HEALING_SOUL_IDS.has(String(soulId)))
}

export function supportOps(
  dataset: Dataset,
  character: Character,
  stats: FinalStats,
  sources: SupportSources = {},
): BuffOp[] {
  const profileOps = profileConditionalKeys(
    character,
    SUPPORT_PROFILES[character.id]?.(stats, sources.grade ?? 0) ?? [],
  )
  const ops = [
    ...profileOps,
    ...character.skills.flatMap((skill, index) =>
      skill.type === 'active'
        ? skillEffectsAtLevel(skill, index, sources.skillLevels).flatMap((effect) =>
            effectOps(dataset, effect, `技能·${skill.title}`, true, character),
          )
        : [],
    ),
    ...soulTeamOps(dataset, character, sources.soulId, sources.soulStar),
    ...setTeamOps(dataset, character, sources.sets),
  ]
  return canProvideHealing(character, sources.soulId)
    ? ops
    : ops.filter((op) => !op.requiresHeal)
}

/**
 * Stable keys for hand-written profile ops.  Stat-dependent `delta` values
 * (e.g. HP/overload-scaled buffs) must not take part, otherwise a selection
 * made in the pre-solve preview stops matching after the solve.  The stat
 * index keeps single-element siblings (米砂 定弦4 木/风) individually
 * selectable, while a generated `allElements(...)` group (all ten element
 * indexes sharing one source/delta/max) shares one key so it stays one
 * "全属性伤害增幅" entry.
 */
function profileConditionalKeys(character: Character, ops: BuffOp[]): BuffOp[] {
  const signature = (op: BuffOp) =>
    [
      op.source ?? '',
      op.label ?? '',
      op.delta,
      op.max ?? '',
      op.permanent ? 1 : 0,
    ].join('|')
  const elementCounts = new Map<string, Set<number>>()
  for (const op of ops) {
    if (!ELEMENT_INDEXES.has(op.index)) continue
    const sig = signature(op)
    const indexes = elementCounts.get(sig) ?? new Set<number>()
    indexes.add(op.index)
    elementCounts.set(sig, indexes)
  }
  const allElementGroups = new Set(
    [...elementCounts.entries()]
      .filter(([, indexes]) => indexes.size === ELEMENT_STAT_IDS.length)
      .map(([sig]) => sig),
  )
  return ops.map((op) => {
    if (op.conditionalKey) return op
    const source = op.source ?? ''
    const label = op.label ?? ''
    const flags = `${op.max ?? ''}|${op.permanent ? 1 : 0}|${op.mainOnly ? 1 : 0}`
    const key =
      (ELEMENT_INDEXES.has(op.index) || op.index === ALL_ELEMENT_INDEX) &&
      allElementGroups.has(signature(op))
        ? `profile:${character.id}|${source}|${label}|all|${flags}`
        : `profile:${character.id}|${source}|${label}|${op.index}|${flags}`
    return { ...op, conditionalKey: key }
  })
}

const TEAM_SET_INDEXES = new WeakMap<Dataset, number[]>()

function teamSetIndexes(dataset: Dataset): number[] {
  const cached = TEAM_SET_INDEXES.get(dataset)
  if (cached) return cached
  const indexes = dataset.sets
    .map((set, index) => ({ set, index }))
    .filter(({ set }) =>
      set.effects.some((bundle) =>
        bundle.effects.some((effect) => /全队|主控角色|队友/.test(effect.text ?? '')),
      ),
    )
    .map(({ index }) => index)
  TEAM_SET_INDEXES.set(dataset, indexes)
  return indexes
}

function setEntries(dataset: Dataset, counts: ArrayLike<number>): { setId: string; pieces: number }[] {
  const entries: { setId: string; pieces: number }[] = []
  for (const index of teamSetIndexes(dataset)) {
    if (counts[index] > 0) entries.push({ setId: dataset.sets[index].id, pieces: counts[index] })
  }
  return entries
}

const FLAT_OP_INDEXES = new Set([
  IDX['107'],
  IDX['230'],
  IDX['2001'],
  IDX['2003'],
  IDX['2005'],
  IDX['2229'],
  IDX['22291'],
])

function statNameByIndex(index: number): string {
  return Object.entries(IDX).find(([, value]) => value === index)?.[0] ?? ''
}

function formatSource(owner: string, detail?: string): string {
  if (!detail) return owner
  if (detail.startsWith(owner)) return detail
  const baseName = owner.replace(/（.*?）|\(.*?\)/g, '')
  if (baseName && detail.startsWith(baseName)) {
    return `${owner} · ${detail.slice(baseName.length).replace(/^[·\s]+/, '')}`
  }
  return `${owner} · ${detail}`
}

function isTargetOp(op: BuffOp): boolean {
  return (
    op.index === EXTRA.vuln ||
    op.index === EXTRA.enemyDef ||
    Boolean(op.label && /易伤|敌方防御|抗性降低/.test(op.label))
  )
}

function fallbackOpTags(op: BuffOp): BuffTag[] {
  const tags: BuffTag[] = [op.permanent ? PERMANENT_TAG : CONDITIONAL_TAG]
  if (isTargetOp(op)) tags.push(TARGET_TAG)
  return tags
}

/**
 * Mark yellow-tagged ops that are not explicitly marked "视为全覆盖" as
 * excluded.  Excluded ops stay in the lists for display (their tags never
 * change) but `applyOps` skips them in every damage calculation.
 */
function applyPolicyToOps(
  ops: BuffOp[],
  policy: ConditionalBuffPolicy | undefined,
): BuffOp[] {
  if (!policy) return ops
  return ops.map((op) => {
    const tags = op.tags ?? fallbackOpTags(op)
    if (!hasDefaultNonFullCoverageTag(tags)) return op
    if (policy.include && op.conditionalKey && policy.fullCoverage.has(op.conditionalKey)) {
      // Marking a short break buff as full coverage also removes its
      // break-window discount for team contributions, matching addEffect.
      if (op.requiresBreak) return { ...op, delta: op.fullDelta ?? op.delta }
      return op
    }
    return op.excluded ? op : { ...op, excluded: true }
  })
}

function formatOps(
  dataset: Dataset,
  ops: BuffOp[],
  source: string,
  isMain: boolean,
  fullBreak = false,
): TeamBuffView[] {
  const opDelta = (op: BuffOp) =>
    fullBreak && op.requiresBreak ? (op.fullDelta ?? op.delta) : op.delta
  const seen = new Set<string>()
  const views: TeamBuffView[] = []
  const elementKeyByOp = new Map<BuffOp, string>()
  const elementGroups = new Map<string, BuffOp[]>()

  for (const op of ops) {
    if (op.hidden || Math.abs(opDelta(op)) < 1e-9 || (op.mainOnly && !isMain)) {
      continue
    }
    const stat = statNameByIndex(op.index)
    if (!ELEMENT_STAT_IDS.includes(stat)) continue
    const key = [
      opDelta(op),
      op.source ?? source,
      op.permanent ? 1 : 0,
      (op.tags ?? []).map((tag) => tag.label).join(','),
      op.max ?? '',
      op.dynamic ? 1 : 0,
      op.selfApplied ? 1 : 0,
      op.label ?? '',
      op.conditionalKey ?? '',
    ].join('|')
    elementKeyByOp.set(op, key)
    const group = elementGroups.get(key)
    if (group) group.push(op)
    else elementGroups.set(key, [op])
  }

  const allElementKeys = new Set(
    [...elementGroups.entries()]
      .filter(
        ([, group]) =>
          new Set(group.map((op) => statNameByIndex(op.index))).size ===
          ELEMENT_STAT_IDS.length,
      )
      .map(([key]) => key),
  )
  const emittedAllElement = new Set<string>()

  for (const op of ops) {
    if (
      op.hidden ||
      Math.abs(opDelta(op)) < 1e-9 ||
      (op.mainOnly && !isMain)
    ) {
      continue
    }
    const stat = statNameByIndex(op.index)
    const flat = FLAT_OP_INDEXES.has(op.index)
    const value = `${Number(opDelta(op).toFixed(2))}${flat ? '' : '%'}`
    const displaySource = formatSource(source, op.source)
    const tags = op.tags ?? fallbackOpTags(op)

    const elementKey = elementKeyByOp.get(op)
    if (elementKey && allElementKeys.has(elementKey)) {
      if (emittedAllElement.has(elementKey)) continue
      emittedAllElement.add(elementKey)
      const label = op.label ?? '全属性伤害增幅'
      const key = `${label}|${value}|${displaySource}|${tags.map((tag) => tag.label).join(',')}|${op.conditionalKey ?? ''}`
      if (seen.has(key)) continue
      seen.add(key)
      views.push({
        label,
        value,
        maxValue:
          op.max === undefined
            ? undefined
            : `${Number(op.max.toFixed(2))}%`,
        dynamic: op.dynamic,
        source: displaySource,
        permanent: op.permanent,
        tags,
        key: op.conditionalKey,
      })
      continue
    }

    const label =
      op.label ??
      (op.index === EXTRA.vuln
        ? '易伤'
        : op.index === EXTRA.overloadDmg
          ? '超限伤害'
          : op.index === EXTRA.enemyDef
            ? '敌方防御降低'
            : (dataset.stats[stat] ?? stat ?? '队友增益'))
    const key = `${label}|${value}|${displaySource}|${tags.map((tag) => tag.label).join(',')}|${op.conditionalKey ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    views.push({
      label,
      value,
      maxValue:
        op.max === undefined
          ? undefined
          : `${Number(op.max.toFixed(2))}${flat ? '' : '%'}`,
      dynamic: op.dynamic,
      source: displaySource,
      permanent: op.permanent,
      tags,
      key: op.conditionalKey,
    })
  }
  return views
}

function thresholdView(
  label: string,
  current: number,
  step: number,
  cap: number,
  detail: string,
): ThresholdView {
  const bonus = Math.max(0, Math.min(cap, Math.floor(current / step)))
  return {
    label,
    current,
    step,
    bonus,
    cap,
    met: current >= step,
    capped: bonus >= cap,
    detail,
  }
}

/** Thresholded support scalings that are explicit in the kit text. */
export function supportThresholds(characterId: string, stats: FinalStats): ThresholdView[] {
  if (characterId === '101014') {
    return [
      thresholdView(
        '基础超限强度',
        stats.overload,
        240,
        5,
        '初始 5%，每 240 点超限强度额外 +1%，单层总上限 10%（最多 3 层）',
      ),
    ]
  }
  if (characterId === '107002') {
    return [
      thresholdView(
        '基础生命值上限',
        stats.hp,
        1000,
        16,
        '星决技初始 16%，每 1000 点生命额外 +1%，总上限 32%',
      ),
      thresholdView(
        '基础生命值上限',
        stats.hp,
        4000,
        4,
        '拾取种子每层初始 4%，每 4000 点生命额外 +1%，每层总上限 8%（最多 4 层）',
      ),
    ]
  }
  if (characterId === '108002') {
    return [
      thresholdView(
        '基础生命值上限',
        stats.hp,
        1600,
        10,
        '智慧之灵初始 10%，生命每 1600 点额外 +1%，总上限 20%',
      ),
      thresholdView(
        '基础生命值上限',
        stats.hp,
        1000,
        15,
        '星携技治疗初始 15%，生命每 1000 点额外 +1%，总上限 30%；六定天赋额外 +30%（总 60%）',
      ),
    ]
  }
  return []
}

/** Allocation-free cap progress used in the 1.44M-candidate support loop. */
function supportCapRatio(characterId: string, stats: FinalStats): number {
  if (characterId === '101014') {
    return Math.min(1, Math.min(5, Math.floor(stats.overload / 240)) / 5)
  }
  if (characterId === '107002') {
    return Math.min(
      Math.min(1, Math.min(16, Math.floor(stats.hp / 1000)) / 16),
      Math.min(1, Math.min(4, Math.floor(stats.hp / 4000)) / 4),
    )
  }
  if (characterId === '108002') {
    return Math.min(
      Math.min(1, Math.min(10, Math.floor(stats.hp / 1600)) / 10),
      Math.min(1, Math.min(15, Math.floor(stats.hp / 1000)) / 15),
    )
  }
  return 1
}

export function providedBuffViews(
  dataset: Dataset,
  character: Character,
  stats: FinalStats,
  sources: SupportSources = {},
): TeamBuffView[] {
  return formatOps(
    dataset,
    supportOps(dataset, character, stats, sources),
    character.name,
    true,
  )
}

function applyOps(
  raw: ArrayLike<number>,
  ops: BuffOp[],
  isMain: boolean,
  breakBurst = false,
  fullBreak = false,
): Float64Array {
  const next = Float64Array.from(raw)
  for (const op of ops) {
    if (op.excluded) continue
    if (op.mainOnly && !isMain) continue
    if (op.requiresBreak && !breakBurst) continue
    next[op.index] += fullBreak && op.requiresBreak ? (op.fullDelta ?? op.delta) : op.delta
  }
  return next
}

export interface TeamMemberBuild {
  request: OptimizeRequest
  character: Character
  candidate: Candidate
}

function rawOf(candidate: Candidate): Float64Array {
  if (!candidate.rawStats?.length) {
    throw new Error('队伍计算需要 candidate.rawStats')
  }
  return Float64Array.from(candidate.rawStats)
}

function opsFor(member: TeamMemberBuild, dataset: Dataset): BuffOp[] {
  const candidate = member.candidate
  const ops = supportOps(dataset, member.character, finalStats(rawOf(candidate)), {
    grade: member.request.grade,
    soulId: candidate.soulId ?? member.request.soulId,
    soulStar: candidate.soulStar ?? member.request.soulStar,
    sets: candidate.equippedSets,
    skillLevels: candidate.skillLevels,
  })
  return applyPolicyToOps(ops, conditionalPolicyFromRequest(member.request))
}

/**
 * A named team set effect is party-wide: if several members wear the same set,
 * exactly one member (the first in party order) contributes its 4-piece effect.
 */
function dedupeSetOps(opsByMember: BuffOp[][]): BuffOp[][] {
  const owner = new Map<string, number>()
  const fallbackOwner = new Map<string, number>()
  opsByMember.forEach((ops, member) => {
    for (const op of ops) {
      if (!op.setId) continue
      if (!fallbackOwner.has(op.setId)) fallbackOwner.set(op.setId, member)
      // Excluded (yellow, not marked full-coverage) set copies must not block
      // a selected copy from another member wearing the same set.
      if (!op.excluded && !owner.has(op.setId)) owner.set(op.setId, member)
    }
  })
  for (const [setId, member] of fallbackOwner) {
    if (!owner.has(setId)) owner.set(setId, member)
  }
  return opsByMember.map((ops, member) =>
    ops.filter((op) => !op.setId || owner.get(op.setId) === member),
  )
}

function opsForTarget(opsByMember: BuffOp[][], target: number): BuffOp[] {
  return opsByMember.flatMap((ops, source) =>
    source === target
      ? ops.filter((op) => !op.selfApplied)
      : ops.filter((op) => !op.selfOnly),
  )
}

function mainCharacterId(members: TeamMemberBuild[]): string {
  return (members.find((member) => !isSupport(member.character)) ?? members[0])?.character.id ?? ''
}

export function teamDamage(
  members: TeamMemberBuild[],
  dataset: Dataset,
  scoringCharacters?: Character[],
): number {
  const opsByMember = dedupeSetOps(members.map((member) => opsFor(member, dataset)))
  const main = mainCharacterId(members)
  const targetLevel = Math.max(
    1,
    ...members.map((member) => member.request.targetLevel ?? member.request.level),
  )
  let total = 0
  for (let index = 0; index < members.length; index += 1) {
    const member = members[index]
    const breakBurst = Boolean(member.request.breakBurst)
    const raw = applyOps(
      rawOf(member.candidate),
      opsForTarget(opsByMember, index),
      member.character.id === main,
      breakBurst,
    )
    total += scoreFast(
      raw,
      scoringCharacters?.[index] ?? member.character,
      member.request.level,
      targetLevel,
      breakBurst,
      member.request.grade,
    )
  }
  return total
}

function materializeSolution(
  dataset: Dataset,
  builds: TeamMemberBuild[],
  candidates: Candidate[],
  scoringCharacters?: Character[],
): TeamSolution {
  const selected = builds.map((build, index) => ({
    ...build,
    candidate: candidates[index] ?? build.candidate,
  }))
  const opsByMember = dedupeSetOps(selected.map((build) => opsFor(build, dataset)))
  const main = mainCharacterId(selected)
  const targetLevel = Math.max(
    1,
    ...selected.map((build) => build.request.targetLevel ?? build.request.level),
  )
  const members: TeamSolutionMember[] = selected.map((build, index) => {
    const breakBurst = Boolean(build.request.breakBurst)
    const scoringCharacter = scoringCharacters?.[index] ?? build.character
    const isMain = build.character.id === main
    const targetOps = opsForTarget(opsByMember, index)
    const baseRaw = rawOf(build.candidate)
    const ownRaw = applyOps(
      baseRaw,
      opsByMember[index].filter((op) => !op.selfApplied),
      isMain,
      breakBurst,
    )
    const buffedRaw = applyOps(baseRaw, targetOps, isMain, breakBurst)
    const damage = damageOf(
      buffedRaw,
      scoringCharacter,
      build.request.level,
      targetLevel,
      breakBurst,
      build.request.grade,
    )
    const teamBuffs = selected.flatMap((other, otherIndex) =>
      otherIndex === index
        ? []
        : formatOps(
            dataset,
            opsByMember[otherIndex].filter((op) => !op.selfOnly),
            other.character.name,
            isMain,
          ),
    )
    const comboBaseRaw =
      breakBurst && build.candidate.comboRawStats?.length
        ? Float64Array.from(build.candidate.comboRawStats)
        : baseRaw
    const comboRaw = applyOps(comboBaseRaw, targetOps, isMain, breakBurst, true)
    const comboTeamBuffs = breakBurst
      ? selected.flatMap((other, otherIndex) =>
          otherIndex === index
            ? []
            : formatOps(
                dataset,
                opsByMember[otherIndex].filter((op) => !op.selfOnly),
                other.character.name,
                isMain,
                true,
              ),
        )
      : teamBuffs
    const candidateBuffs = build.candidate.comboBuffs ?? build.candidate.buffs ?? []
    const candidate: Candidate = {
      ...build.candidate,
      baseStats: build.candidate.baseStats ?? build.candidate.stats,
      stats: damage.stats,
      components: damage.components,
      rawStats: Array.from(buffedRaw),
      baseRawStats: Array.from(ownRaw),
      comboRawStats: Array.from(comboRaw),
      comboBuffs: candidateBuffs,
      teamBuffs,
      combos: (build.character.combos ?? []).map((combo) => ({
        ...comboDamage(
          comboRaw,
          build.character,
          build.request.level,
          combo,
          comboSkillLevel(build.candidate.skillLevels, combo.category),
          candidateBuffs,
          targetLevel,
          breakBurst,
          build.request.grade,
        ),
        teamBuffs: comboTeamBuffs,
      })),
    }
    return {
      request: build.request,
      characterId: build.character.id,
      candidate,
      buffedDamage: scoreFast(
        buffedRaw,
        scoringCharacter,
        build.request.level,
        targetLevel,
        breakBurst,
        build.request.grade,
      ),
      teamBuffs,
      providedBuffs: formatOps(
        dataset,
        opsByMember[index],
        build.character.name,
        true,
      ),
    }
  })
  const damage = members.reduce((sum, member) => sum + member.buffedDamage, 0)
  for (const member of members) member.candidate.teamScore = damage
  return { damage, members }
}

function enumerateSolutions(
  dataset: Dataset,
  builds: TeamMemberBuild[],
  results: OptimizeResponse[],
  limit = 5,
  includeFourPieceCoverage = true,
  scoringCharacters?: Character[],
): TeamSolution[] {
  const pools = builds.map((build, index) => {
    const result = results[index]
    const seen = new Set<string>()
    const candidates = [
      ...(result?.candidates ?? []),
      ...(includeFourPieceCoverage ? (result?.diverse ?? []) : []),
    ].filter((candidate) => {
      if (seen.has(candidate.signature)) return false
      seen.add(candidate.signature)
      return true
    })
    return candidates.length ? candidates : [build.candidate]
  })
  const ranked: Array<{ candidates: Candidate[]; damage: number }> = []
  const walk = (depth: number, picked: Candidate[]) => {
    if (depth === pools.length) {
      const selected = builds.map((build, index) => ({
        ...build,
        candidate: picked[index],
      }))
      ranked.push({
        candidates: [...picked],
        damage: teamDamage(selected, dataset, scoringCharacters),
      })
      return
    }
    for (const candidate of pools[depth]) {
      picked.push(candidate)
      walk(depth + 1, picked)
      picked.pop()
    }
  }
  walk(0, [])
  ranked.sort((left, right) => right.damage - left.damage)
  return ranked
    .slice(0, limit)
    .map((entry) => materializeSolution(dataset, builds, entry.candidates, scoringCharacters))
}

function makeScorer(
  dataset: Dataset,
  fixed: TeamMemberBuild[],
  character: Character,
  request: OptimizeRequest,
  scoring?: { character: Character; fixed: Character[] },
): (stats: Float64Array, setCounts: ArrayLike<number>) => number {
  const fixedOpsByMember = dedupeSetOps(
    fixed.map((member) => opsFor(member, dataset)),
  )
  const fixedSetIds = new Set(
    fixedOpsByMember
      .flat()
      .filter((op) => !op.excluded)
      .map((op) => op.setId)
      .filter((id): id is string => Boolean(id)),
  )
  const fixedRaw = fixed.map((member) => rawOf(member.candidate))
  const fixedCharacters = fixed.map((member) => member.character)
  const scoringCharacter = scoring?.character ?? character
  const scoringFixed = scoring?.fixed ?? fixedCharacters
  const characterId = character.id
  const candidateBreak = Boolean(request.breakBurst)
  const candidateSkillLevels = skillLevelsAtRank(
    character,
    request.level,
    request.rankLimit ?? 12,
  )
  const candidatePolicy = conditionalPolicyFromRequest(request)
  const level = request.level
  const targetLevel = Math.max(
    request.targetLevel ?? level,
    ...fixed.map((member) => member.request.targetLevel ?? member.request.level),
  )
  const allCharacters = [...fixed.map((member) => member.character), character]
  const main = (allCharacters.find((entry) => !isSupport(entry)) ?? allCharacters[0]).id
  const evaluate = (stats: Float64Array, setCounts: ArrayLike<number>) => {
    const candidateOps = applyPolicyToOps(
      supportOps(dataset, character, finalStats(stats), {
        grade: request.grade,
        soulId: request.soulId,
        soulStar: request.soulStar,
        sets: setEntries(dataset, setCounts),
        skillLevels: candidateSkillLevels,
      }),
      candidatePolicy,
    )
    // Candidate set team effects never stack on top of an existing party set.
    const candidateTeamOps = candidateOps.filter(
      (op) => !op.setId || !fixedSetIds.has(op.setId),
    )
    // 自身-only ops (e.g. 佩佩定弦1 攻击) never contribute to other members.
    const candidateTeamContributions = candidateTeamOps.filter(
      (op) => !op.selfOnly,
    )
    let total = 0
    for (let i = 0; i < fixed.length; i += 1) {
      const ownOps = fixedOpsByMember[i].filter((op) => !op.selfApplied)
      const otherOps = fixedOpsByMember.flatMap((ops, source) =>
        source === i ? [] : ops.filter((op) => !op.selfOnly),
      )
      const fixedBreak = Boolean(fixed[i].request.breakBurst)
      const raw = applyOps(
        fixedRaw[i],
        [...ownOps, ...otherOps, ...candidateTeamContributions],
        fixedCharacters[i].id === main,
        fixedBreak,
      )
      total += scoreFast(
        raw,
        scoringFixed[i] ?? fixedCharacters[i],
        fixed[i].request.level,
        targetLevel,
        fixedBreak,
        fixed[i].request.grade,
      )
    }
    const fixedTeamOps = fixedOpsByMember
      .flat()
      .filter((op) => !op.selfOnly)
    const candidateSelfOps = candidateTeamOps.filter((op) => !op.selfApplied)
    const personal = scoreFast(
      applyOps(
        stats,
        [...fixedTeamOps, ...candidateSelfOps],
        characterId === main,
        candidateBreak,
      ),
      scoringCharacter,
      level,
      targetLevel,
      candidateBreak,
      request.grade,
    )
    total += personal
    const panel = finalStats(stats)
    return {
      total,
      personal,
      recharge: stats[IDX['105']] ?? 0,
      capRatio: supportCapRatio(characterId, panel),
      elements: panel.elements,
    }
  }

  const scorer = ((stats: Float64Array, setCounts: ArrayLike<number>) => {
    const result = evaluate(stats, setCounts)
    if (!isSupport(character)) {
      // Damage first; equipment energy recharge only breaks near-ties.
      return result.total + result.recharge * 1e-3
    }
    // Support equipment priority:
    // 1) cap every explicit threshold, 2) team contribution from gear/sets,
    // 3) energy recharge, 4) personal damage.
    const contribution = Math.max(0, result.total - result.personal)
    // Accessory main-stat elemental damage is self-only.  It never enters
    // `candidateOps` (team propagation); prefer the support's own elements as
    // a tie-breaker instead of the main dealer's element.
    const ownElements = new Set(
      [character.mainElement, character.subElement].filter(Boolean),
    )
    let ownElementFit = 0
    let offElementWaste = 0
    for (const [elementName, value] of Object.entries(result.elements)) {
      if (ownElements.has(elementName)) ownElementFit += value
      else offElementWaste += value
    }
    return (
      result.capRatio * 1e15 +
      contribution * 1e4 +
      result.recharge * 1e3 +
      result.personal * 1e-3 +
      (ownElementFit - offElementWaste) * 1e-2
    )
  }) as ((stats: Float64Array, setCounts: ArrayLike<number>) => number) & {
    display?: (stats: Float64Array, setCounts: ArrayLike<number>) => number
  }
  scorer.display = (stats, setCounts) => evaluate(stats, setCounts).total
  return scorer
}

const isSupport = (character: Character): boolean =>
  character.profession === '增幅' || character.profession === '赋予'

/** Accessory elemental mains are self-only; supports keep only their own elements. */
/**
 * Coordinate descent: solve supports first, then let the damage dealers see
 * the support builds.  Supports' own value is already the team total, so one
 * pass is enough for the current buff model.
 */
export function solveTeam(
  dataset: Dataset,
  requests: OptimizeRequest[],
  onProgress?: (slot: number, done: number, total: number) => void,
  customRotation?: string,
): TeamSolveResponse {
  const started = performance.now()
  const scoringCharacters =
    customRotation && customRotation.trim()
      ? buildCustomRotationCharacters(dataset, requests, customRotation.trim())
      : undefined
  // The account-level target is the highest level among the selected party.
  // Every member is scored against this same target, even when their own
  // character level is lower.
  const targetLevel = requests.length
    ? Math.max(...requests.map((request) => request.level))
    : 1
  const members = requests.map((request) => {
    const character = dataset.characters.find((entry) => entry.id === request.characterId)
    if (!character) throw new Error(`未知角色：${request.characterId}`)
    return {
      request: { ...request, targetLevel },
      character,
    }
  })
  const builds: TeamMemberBuild[] = []
  const results: OptimizeResponse[] = []
  const firstCandidate = (result: OptimizeResponse, character: Character): Candidate => {
    const candidate = result.candidates[0]
    if (!candidate) {
      throw new Error(`角色「${character.name}」没有满足当前设置的四件套搭配方案`)
    }
    return candidate
  }

  if (members.length === 1) {
    const member = members[0]
    const breakBurst = Boolean(member.request.breakBurst)
    const result = optimize(
      dataset,
      member.request,
      (done, total) => onProgress?.(0, done, total),
      undefined,
      scoringCharacters?.[0],
    )
    const candidate = firstCandidate(result, member.character)
    const build: TeamMemberBuild = {
      request: member.request,
      character: member.character,
      candidate,
    }
    const solutions = enumerateSolutions(
      dataset,
      [build],
      [result],
      5,
      false,
      scoringCharacters,
    )
    return {
      solutions,
      members: [
        {
          request: member.request,
          result,
          buffedDamage: scoreFast(
            rawOf(candidate),
            scoringCharacters?.[0] ?? member.character,
            member.request.level,
            member.request.targetLevel ?? member.request.level,
            breakBurst,
            member.request.grade,
          ),
          teamBuffs: [],
          providedBuffs: providedBuffViews(
            dataset,
            member.character,
            finalStats(rawOf(candidate)),
            {
              grade: member.request.grade,
              soulId: candidate.soulId ?? member.request.soulId,
              soulStar: candidate.soulStar ?? member.request.soulStar,
              sets: candidate.equippedSets,
              skillLevels: candidate.skillLevels,
            },
          ),
        },
      ],
      teamDamage:
        solutions[0]?.damage ??
        scoreFast(
          rawOf(candidate),
          scoringCharacters?.[0] ?? member.character,
          member.request.level,
          member.request.targetLevel ?? member.request.level,
          breakBurst,
          member.request.grade,
        ),
      elapsedMs: performance.now() - started,
    }
  }

  for (let i = 0; i < members.length; i += 1) {
    const member = members[i]
    const result = optimize(
      dataset,
      member.request,
      (done, total) => onProgress?.(i, done, total),
      undefined,
      scoringCharacters?.[i],
    )
    results[i] = result
    builds[i] = {
      request: member.request,
      character: member.character,
      candidate: firstCandidate(result, member.character),
    }
  }

  const order = members
    .map((member, index) => ({ member, index }))
    .sort((a, b) => Number(isSupport(b.member.character)) - Number(isSupport(a.member.character)))

  for (const { member, index } of order) {
    const fixed = builds.filter((_, position) => position !== index)
    const scorer = makeScorer(
      dataset,
      fixed,
      member.character,
      member.request,
      scoringCharacters
        ? {
            character: scoringCharacters[index],
            fixed: scoringCharacters.filter((_, position) => position !== index),
          }
        : undefined,
    )
    const result = optimize(
      dataset,
      member.request,
      (done, total) => onProgress?.(index, done, total),
      scorer,
      scoringCharacters?.[index],
    )
    results[index] = result
    builds[index] = {
      request: member.request,
      character: member.character,
      candidate: firstCandidate(result, member.character),
    }
  }

  const solutions = enumerateSolutions(
    dataset,
    builds,
    results,
    5,
    true,
    scoringCharacters,
  )
  const total =
    solutions[0]?.damage ?? teamDamage(builds, dataset, scoringCharacters)
  const opsByMember = dedupeSetOps(builds.map((build) => opsFor(build, dataset)))
  const main = mainCharacterId(builds)
  const teamMembers: TeamMemberResult[] = builds.map((build, index) => ({
    request: build.request,
    result: results[index],
    buffedDamage: scoreFast(
      applyOps(
        rawOf(build.candidate),
        opsForTarget(opsByMember, index),
        build.character.id === main,
        Boolean(build.request.breakBurst),
      ),
      scoringCharacters?.[index] ?? build.character,
      build.request.level,
      build.request.targetLevel ?? build.request.level,
      Boolean(build.request.breakBurst),
      build.request.grade,
    ),
    teamBuffs: builds.flatMap((other, otherIndex) =>
      otherIndex === index
        ? []
        : formatOps(
            dataset,
            opsByMember[otherIndex].filter((op) => !op.selfOnly),
            other.character.name,
            build.character.id === main,
          ),
    ),
    providedBuffs: formatOps(
      dataset,
      opsByMember[index],
      build.character.name,
      true,
    ),
  }))

  // Recompute skill details with the team buffs already applied to each member.
  // Every alternative candidate keeps its own equipment and entry rolls, so
  // its buffed panel must start from its own raw stats rather than the best
  // candidate's raw stats.
  for (let index = 0; index < builds.length; index += 1) {
    const build = builds[index]
    const targetOps = opsForTarget(opsByMember, index)
    const isMain = build.character.id === main
    const breakBurst = Boolean(build.request.breakBurst)
    const teamBuffs = teamMembers[index].teamBuffs
    for (const candidate of results[index].candidates) {
      const selfRaw = rawOf(candidate)
      const ownRaw = applyOps(
        selfRaw,
        opsByMember[index].filter((op) => !op.selfApplied),
        isMain,
        breakBurst,
      )
      const buffedRaw = applyOps(selfRaw, targetOps, isMain, breakBurst)
      const selfComboRaw =
        breakBurst && candidate.comboRawStats?.length
          ? Float64Array.from(candidate.comboRawStats)
          : selfRaw
      const comboRaw = applyOps(selfComboRaw, targetOps, isMain, breakBurst, true)
      const damage = damageOf(
        buffedRaw,
        scoringCharacters?.[index] ?? build.character,
        build.request.level,
        targetLevel,
        breakBurst,
        build.request.grade,
      )
      const comboTeamBuffs = breakBurst
        ? builds.flatMap((other, otherIndex) =>
            otherIndex === index
              ? []
              : formatOps(
                  dataset,
                  opsByMember[otherIndex].filter((op) => !op.selfOnly),
                  other.character.name,
                  isMain,
                  true,
                ),
          )
        : teamBuffs
      const comboBuffs = candidate.comboBuffs ?? candidate.buffs ?? []
      candidate.baseStats ??= candidate.stats
      candidate.stats = damage.stats
      candidate.components = damage.components
      candidate.baseRawStats = Array.from(ownRaw)
      candidate.rawStats = Array.from(buffedRaw)
      candidate.comboRawStats = Array.from(comboRaw)
      candidate.comboBuffs = comboBuffs
      candidate.teamBuffs = teamBuffs
      candidate.combos = (build.character.combos ?? []).map((combo) => ({
        ...comboDamage(
          comboRaw,
          build.character,
          build.request.level,
          combo,
          comboSkillLevel(candidate.skillLevels, combo.category),
          comboBuffs,
          targetLevel,
          breakBurst,
          build.request.grade,
        ),
        teamBuffs: comboTeamBuffs,
      }))
    }
  }

  return {
    members: teamMembers,
    solutions,
    teamDamage: total,
    elapsedMs: performance.now() - started,
  }
}
