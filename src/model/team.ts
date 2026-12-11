import type {
  Candidate,
  Character,
  Dataset,
  FinalStats,
  OptimizeRequest,
  OptimizeResponse,
  TeamBuffView,
  TeamMemberResult,
  TeamSolveResponse,
} from './types'
import { optimize } from './optimize'
import { ELEMENT_IDS, EXTRA, IDX, finalStats, scoreFast } from './stats'

/**
 * Team buffs are approximated from the support kit's max-grade, max-stack
 * description.  Every op is a raw stat delta; pct*100 is deliberate because
 * the raw vector stores percent stats in hundredths (5% = 500).
 */
interface BuffOp {
  index: number
  delta: number
  /** 主控-only buffs (shield / main-character attack) */
  mainOnly?: boolean
}

const pctStat = (id: string, value: number): BuffOp => ({ index: IDX[id], delta: value })
const rawPct = (id: string, value: number): BuffOp => ({ index: IDX[id], delta: value })

const ELEMENT_STAT_IDS = ['52', '53', '54', '55', '56', '57', '58', '59', '60']
const element = (name: string, value: number): BuffOp => pctStat(ELEMENT_IDS[name], value)
const allElements = (value: number): BuffOp[] =>
  ELEMENT_STAT_IDS.map((id) => pctStat(id, value))
const damage = (value: number): BuffOp => pctStat('21', value)
const critRate = (value: number): BuffOp => pctStat('7', value)
const critDamage = (value: number): BuffOp => pctStat('8', value)
const pen = (value: number): BuffOp => pctStat('29', value)
const vulnerability = (value: number): BuffOp => ({ index: EXTRA.vuln, delta: value })
const attackPercent = (value: number): BuffOp => rawPct('1001', value)
const mainAttackPercent = (value: number): BuffOp => ({ ...rawPct('1001', value), mainOnly: true })
const mainAttackFlat = (value: number): BuffOp => ({ ...rawPct('2001', value), mainOnly: true })
const mainDamage = (value: number): BuffOp => ({ ...damage(value), mainOnly: true })
const heavyDamage = (value: number): BuffOp => pctStat('127', value)
const overloadPercent = (value: number): BuffOp => rawPct('1229', value)
const overloadCrit = (value: number): BuffOp => pctStat('231', value)

type SupportProfile = (stats: FinalStats) => BuffOp[]

/**
 * Max-grade / max-stack team contribution.  Uptime and element coverage are
 * assumed 1: the user's model assumes the team contains the matching element.
 */
const SUPPORT_PROFILES: Record<string, SupportProfile> = {
  // 寒悠悠：火伤 16 + 超限强度 8%×2 + 星决 24%
  '101003': () => [element('火', 16), overloadPercent(40)],
  // 芃芃：火/地 8 + 20（两段技能），重击 6%×3
  '101007': () => [element('火', 28), element('地', 28), heavyDamage(18)],
  // 兰香子：全属性 5%×3（上限 30%），超限会心 15%，星决全队增伤 32%
  '101014': () => [...allElements(30), overloadCrit(15), damage(32)],
  // 莉莉：风伤 20 + 15，主控攻击 10%
  '102001': () => [element('风', 35), mainAttackPercent(10)],
  // 米蒂：超限强度 + 雷易伤
  '108003': () => [overloadPercent(15), vulnerability(18)],
  // 星临者：全属性 + 攻击 + 穿透
  '199001': () => [...allElements(15), attackPercent(10.5), pen(10)],
  '199002': () => [...allElements(15), attackPercent(10.5), pen(10)],
  // 枫糖：攻击 + 增伤 + 光/木 + 超限强度
  '199008': () => [
    attackPercent(5),
    damage(5),
    element('光', 18),
    element('木', 18),
    overloadPercent(12),
  ],
  // 米砂：木/风 16 + 基础生命转 32，拾取 4%×4；木易伤 21%
  '107002': () => [element('木', 48), element('风', 48), vulnerability(21)],
  // 璐璐卡：暴击率 10 + 生命转 20 + 星决 21；暴伤 15 + 生命转 30 + 定弦 20
  '108002': () => [critRate(41), critDamage(50)],
  // 卡塔露：增伤 + 按防御给主控固定攻击 + 易伤
  '108005': (stats) => [
    mainDamage(10),
    mainAttackFlat(stats.def * 0.2),
    vulnerability(10),
  ],
  // 艾妮丝：全队攻击 16 + 主控攻击 8，重击 15 + 定弦 10
  '112002': () => [attackPercent(16), mainAttackPercent(8), heavyDamage(25)],
}

export function supportOps(characterId: string, stats: FinalStats): BuffOp[] {
  return SUPPORT_PROFILES[characterId]?.(stats) ?? []
}

const FLAT_OP_INDEXES = new Set([
  IDX['107'],
  IDX['230'],
  IDX['2001'],
  IDX['2003'],
  IDX['2005'],
  IDX['2229'],
])

function statNameByIndex(index: number): string {
  return Object.entries(IDX).find(([, value]) => value === index)?.[0] ?? ''
}

function formatOps(
  dataset: Dataset,
  ops: BuffOp[],
  source: string,
  isMain: boolean,
): TeamBuffView[] {
  return ops
    .filter((op) => !op.mainOnly || isMain)
    .map((op) => {
      const stat = statNameByIndex(op.index)
      const flat = FLAT_OP_INDEXES.has(op.index)
      return {
        label:
          op.index === EXTRA.vuln
            ? '易伤'
            : (dataset.stats[stat] ?? stat ?? '队友增益'),
        value: `${Number(op.delta.toFixed(2))}${flat ? '' : '%'}`,
        source,
      }
    })
}

function applyOps(raw: ArrayLike<number>, ops: BuffOp[], isMain: boolean): Float64Array {
  const next = Float64Array.from(raw)
  for (const op of ops) {
    if (op.mainOnly && !isMain) continue
    next[op.index] += op.delta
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

function opsFor(member: TeamMemberBuild): BuffOp[] {
  return supportOps(member.character.id, finalStats(rawOf(member.candidate)))
}

function mainCharacterId(members: TeamMemberBuild[]): string {
  return (members.find((member) => !isSupport(member.character)) ?? members[0])?.character.id ?? ''
}

export function teamDamage(members: TeamMemberBuild[]): number {
  const ops = members.flatMap(opsFor)
  const main = mainCharacterId(members)
  let total = 0
  for (const member of members) {
    const raw = applyOps(rawOf(member.candidate), ops, member.character.id === main)
    total += scoreFast(raw, member.character, member.request.level)
  }
  return total
}

function makeScorer(
  fixed: TeamMemberBuild[],
  character: Character,
  request: OptimizeRequest,
): (stats: Float64Array) => number {
  const fixedOps = fixed.flatMap(opsFor)
  const fixedRaw = fixed.map((member) => rawOf(member.candidate))
  const fixedCharacters = fixed.map((member) => ({
    character: member.character,
    level: member.request.level,
  }))
  const characterId = character.id
  const level = request.level
  const allCharacters = [...fixed.map((member) => member.character), character]
  const main = (allCharacters.find((entry) => !isSupport(entry)) ?? allCharacters[0]).id
  return (stats: Float64Array) => {
    const candidateOps = supportOps(characterId, finalStats(stats))
    const ops = fixedOps.length ? fixedOps.concat(candidateOps) : candidateOps
    let total = 0
    for (let i = 0; i < fixed.length; i += 1) {
      const raw = applyOps(
        fixedRaw[i],
        ops,
        fixedCharacters[i].character.id === main,
      )
      total += scoreFast(raw, fixedCharacters[i].character, fixedCharacters[i].level)
    }
    total += scoreFast(applyOps(stats, ops, characterId === main), character, level)
    // Damage first; equipment energy recharge only breaks near-ties.
    return total + (stats[IDX['105']] ?? 0) * 1e-3
  }
}

const isSupport = (character: Character): boolean =>
  character.profession === '增幅' || character.profession === '赋予'

/**
 * Coordinate descent: solve supports first, then let the damage dealers see
 * the support builds.  Supports' own value is already the team total, so one
 * pass is enough for the current buff model.
 */
export function solveTeam(
  dataset: Dataset,
  requests: OptimizeRequest[],
  onProgress?: (slot: number, done: number, total: number) => void,
): TeamSolveResponse {
  const started = performance.now()
  const members = requests.map((request) => {
    const character = dataset.characters.find((entry) => entry.id === request.characterId)
    if (!character) throw new Error(`未知角色：${request.characterId}`)
    return { request, character }
  })
  const builds: TeamMemberBuild[] = []
  const results: OptimizeResponse[] = []

  if (members.length === 1) {
    const member = members[0]
    const result = optimize(dataset, member.request, (done, total) =>
      onProgress?.(0, done, total),
    )
    const candidate = result.candidates[0]
    return {
      members: [
        {
          request: member.request,
          result,
          buffedDamage: scoreFast(
            rawOf(candidate),
            member.character,
            member.request.level,
          ),
          teamBuffs: [],
        },
      ],
      teamDamage: scoreFast(rawOf(candidate), member.character, member.request.level),
      elapsedMs: performance.now() - started,
    }
  }

  for (let i = 0; i < members.length; i += 1) {
    const member = members[i]
    const result = optimize(dataset, member.request, (done, total) =>
      onProgress?.(i, done, total),
    )
    results[i] = result
    builds[i] = {
      request: member.request,
      character: member.character,
      candidate: result.candidates[0],
    }
  }

  const order = members
    .map((member, index) => ({ member, index }))
    .sort((a, b) => Number(isSupport(b.member.character)) - Number(isSupport(a.member.character)))

  for (const { member, index } of order) {
    const fixed = builds.filter((_, position) => position !== index)
    const scorer = makeScorer(fixed, member.character, member.request)
    const result = optimize(
      dataset,
      member.request,
      (done, total) => onProgress?.(index, done, total),
      scorer,
    )
    results[index] = result
    builds[index] = {
      request: member.request,
      character: member.character,
      candidate: result.candidates[0],
    }
  }

  const total = teamDamage(builds)
  const opsByMember = builds.map(opsFor)
  const ops = opsByMember.flat()
  const main = mainCharacterId(builds)
  const teamMembers: TeamMemberResult[] = builds.map((build, index) => ({
    request: build.request,
    result: results[index],
    buffedDamage: scoreFast(
      applyOps(rawOf(build.candidate), ops, build.character.id === main),
      build.character,
      build.request.level,
    ),
    teamBuffs: builds.flatMap((other, otherIndex) =>
      otherIndex === index
        ? []
        : formatOps(
            dataset,
            opsByMember[otherIndex],
            other.character.name,
            build.character.id === main,
          ),
    ),
  }))

  return {
    members: teamMembers,
    teamDamage: total,
    elapsedMs: performance.now() - started,
  }
}
