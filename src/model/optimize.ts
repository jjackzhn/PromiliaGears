import type {
  Candidate,
  Dataset,
  Equipment,
  OptimizeMode,
  OptimizeRequest,
  OptimizeResponse,
  SlotItem,
} from './types'
import { equipmentBySlot, equipmentStats, fixedStats, compatibleSouls } from './loadout'
import { addEffects, damageOf, newStats, N_TOTAL, scoreFast } from './stats'

const TOP_KEEP = 100
const SLOT_NAMES: Record<number, string> = { 1: '武器', 2: '上装', 3: '下装', 4: '戒指', 5: '耳环' }

interface ArmorCombo {
  items: [Equipment, Equipment, Equipment]
  stats: Float64Array
  counts: Uint8Array
}

interface AccessoryCombo {
  items: [Equipment, Equipment]
  stats: Float64Array
  counts: Uint8Array
}

function bump(counts: Uint8Array, setIndex: Map<string, number>, item: Equipment): void {
  if (!item.setId) return
  const index = setIndex.get(item.setId)
  if (index === undefined) return
  counts[index] += 1
}

function addInto(target: Float64Array, a: Float64Array, b?: Float64Array, c?: Float64Array): void {
  if (b && c) {
    for (let i = 0; i < N_TOTAL; i += 1) target[i] = a[i] + b[i] + c[i]
  } else if (b) {
    for (let i = 0; i < N_TOTAL; i += 1) target[i] = a[i] + b[i]
  } else {
    target.set(a)
  }
}

export function optimize(
  dataset: Dataset,
  request: OptimizeRequest,
  onProgress?: (done: number, total: number) => void,
): OptimizeResponse {
  const started = performance.now()
  const character = dataset.characters.find((item) => item.id === request.characterId)
  if (!character) throw new Error(`未知角色：${request.characterId}`)
  const level = Math.max(1, Math.min(100, Math.round(request.level)))
  const grade = Math.max(0, Math.min(6, Math.round(request.grade)))
  const soul =
    request.soulId === null
      ? null
      : compatibleSouls(dataset, character).find((item) => item.id === request.soulId) ?? null
  const mode: OptimizeMode = request.mode

  const slots = equipmentBySlot(dataset)
  const setIndex = new Map(dataset.sets.map((set, index) => [set.id, index]))
  const statsCache = new Map<string, Float64Array>()
  const itemStats = (item: Equipment): Float64Array => {
    let stats = statsCache.get(item.id)
    if (!stats) {
      stats = equipmentStats(item, mode)
      statsCache.set(item.id, stats)
    }
    return stats
  }

  const fixed = fixedStats(character, soul, grade, level, mode)

  // 16 weapons × 10 tops × 10 bottoms = 1600
  const armor: ArmorCombo[] = []
  for (const weapon of slots[1]) {
    for (const top of slots[2]) {
      for (const bottom of slots[3]) {
        const stats = newStats()
        const counts = new Uint8Array(dataset.sets.length)
        for (const item of [weapon, top, bottom]) {
          const part = itemStats(item)
          for (let i = 0; i < N_TOTAL; i += 1) stats[i] += part[i]
          bump(counts, setIndex, item)
        }
        armor.push({ items: [weapon, top, bottom], stats, counts })
      }
    }
  }

  // 30 rings × 30 earrings = 900
  const accessories: AccessoryCombo[] = []
  for (const ring of slots[4]) {
    for (const earring of slots[5]) {
      const stats = newStats()
      const counts = new Uint8Array(dataset.sets.length)
      for (const item of [ring, earring]) {
        const part = itemStats(item)
        for (let i = 0; i < N_TOTAL; i += 1) stats[i] += part[i]
        bump(counts, setIndex, item)
      }
      accessories.push({ items: [ring, earring], stats, counts })
    }
  }

  const setCache = new Map<number, Float64Array>()
  const setStatsFor = (counts: Uint8Array): Float64Array => {
    let key = 0
    for (let i = 0; i < counts.length; i += 1) key = key * 5 + Math.min(counts[i], 4)
    const cached = setCache.get(key)
    if (cached) return cached
    const stats = newStats()
    for (let i = 0; i < counts.length; i += 1) {
      if (counts[i] < 2) continue
      const set = dataset.sets[i]
      for (const effect of set.effects) {
        if (effect.pieces <= counts[i]) addEffects(stats, effect.effects, mode)
      }
    }
    setCache.set(key, stats)
    return stats
  }

  const total = armor.length * accessories.length
  const baseArmor = newStats()
  const combined = newStats()
  const counts = new Uint8Array(dataset.sets.length)
  const topScores: number[] = []
  const topStats: Float64Array[] = []
  const topArmor: number[] = []
  const topAcc: number[] = []

  let done = 0
  let lastReport = 0
  for (let ai = 0; ai < armor.length; ai += 1) {
    addInto(baseArmor, fixed, armor[ai].stats)
    for (let bi = 0; bi < accessories.length; bi += 1) {
      for (let s = 0; s < counts.length; s += 1) {
        counts[s] = armor[ai].counts[s] + accessories[bi].counts[s]
      }
      const setStats = setStatsFor(counts)
      addInto(combined, baseArmor, accessories[bi].stats, setStats)
      const score = scoreFast(combined, character, level)

      if (topScores.length < TOP_KEEP || score > topScores[topScores.length - 1]) {
        let position = topScores.length
        while (position > 0 && score > topScores[position - 1]) position -= 1
        if (position < TOP_KEEP) {
          topScores.splice(position, 0, score)
          topStats.splice(position, 0, Float64Array.from(combined))
          topArmor.splice(position, 0, ai)
          topAcc.splice(position, 0, bi)
          if (topScores.length > TOP_KEEP) {
            topScores.pop()
            topStats.pop()
            topArmor.pop()
            topAcc.pop()
          }
        }
      }

      done += 1
      if (done - lastReport >= 20000) {
        lastReport = done
        onProgress?.(done, total)
      }
    }
  }
  onProgress?.(total, total)

  const toCandidate = (rank: number): Candidate => {
    const armorCombo = armor[topArmor[rank]]
    const accessoryCombo = accessories[topAcc[rank]]
    const items: SlotItem[] = [...armorCombo.items, ...accessoryCombo.items].map((item) => ({
      slot: item.slot,
      slotName: SLOT_NAMES[item.slot] ?? item.slotName,
      item,
    }))
    const itemCounts = new Uint8Array(dataset.sets.length)
    for (const item of [...armorCombo.items, ...accessoryCombo.items]) {
      if (!item.setId) continue
      const index = setIndex.get(item.setId)
      if (index !== undefined) itemCounts[index] += 1
    }
    const setBonuses = dataset.sets
      .map((set, index) => ({ setId: set.id, name: set.name, pieces: itemCounts[index] }))
      .filter((entry) => entry.pieces >= 2)
    const signature = setBonuses
      .map((entry) => `${entry.setId}x${entry.pieces}`)
      .sort()
      .join('|')
    const stats = topStats[rank]
    const damage = damageOf(stats, character, level)
    return {
      score: topScores[rank],
      items,
      stats: damage.stats,
      setBonuses,
      components: damage.components,
      signature,
    }
  }

  const ranked: Candidate[] = topScores.map((_, index) => toCandidate(index))
  const seen = new Set<string>()
  const chosen: Candidate[] = []
  for (const candidate of ranked) {
    if (seen.has(candidate.signature)) continue
    seen.add(candidate.signature)
    chosen.push(candidate)
    if (chosen.length >= 5) break
  }
  if (chosen.length < 5) {
    for (const candidate of ranked) {
      if (chosen.includes(candidate)) continue
      chosen.push(candidate)
      if (chosen.length >= 5) break
    }
  }

  return {
    candidates: chosen,
    top: ranked.slice(0, 20),
    combos: total,
    elapsedMs: performance.now() - started,
  }
}
