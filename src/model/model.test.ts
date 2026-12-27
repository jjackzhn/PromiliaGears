import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type {
  BuffTag,
  Candidate,
  Character,
  DamageComponentResult,
  Dataset,
  Effect,
  OptimizeRequest,
  Soul,
} from './types'
import {
  breakWindowCoverage,
  classifyEffectTags,
  hasDefaultNonFullCoverageTag,
} from './buffTags'
import { effectBuffKey } from './conditionalBuffs'
import {
  comboMultiplierDisplay,
  comboMultiplierLabel,
  formatComboMultiplier,
  formatFullComboMultiplier,
  formatPercentNumber,
  fullComboMultiplierDisplay,
} from './comboFormat'
import {
  addEffect,
  ALL_ELEMENT_INDEX,
  comboDamage,
  componentShares,
  ELEMENT_NAMES,
  EXTRA,
  finalStats,
  gradeMultiplierFactor,
  IDX,
  levelSuppression,
  multiplierZoneRows,
  newStats,
  scoreFast,
  targetDefense,
} from './stats'
import {
  providedBuffViews,
  solveTeam,
  supportOps,
  supportThresholds,
  teamDamage,
} from './team'
import {
  characterStats,
  comboSkillLevel,
  combinedEntryLevels,
  entryLevelStats,
  equipmentMainStats,
  fixedStats,
  skillLevelsAtRank,
  soulElementCompatible,
  soulStats,
  sumEntryStats,
} from './loadout'
import { characterIntrinsicBuffs, optimize } from './optimize'

const dataset = datasetJson as unknown as Dataset

function character(id: string): Character {
  const found = dataset.characters.find((item) => item.id === id)
  if (!found) throw new Error(`missing character ${id}`)
  return found
}

function soul(id: string): Soul {
  const found = dataset.souls.find((item) => item.id === id)
  if (!found) throw new Error(`missing soul ${id}`)
  return found
}

describe('character panel', () => {
  it('reproduces 寒悠悠 Lv100 rank 12 grade 0', () => {
    const stats = finalStats(characterStats(character('101003'), 0, 100, 'max'))
    expect(stats.atk).toBeCloseTo(979.03, 1)
    expect(stats.hp).toBeCloseTo(5324.84, 1)
    expect(stats.overload).toBeCloseTo(682, 1)
  })

  it('applies soul flat stats and grade-0 skill', () => {
    const stats = finalStats(soulStats(soul('10149'), 100, 'max'))
    expect(stats.atk).toBeCloseTo(492, 1)
    expect(stats.hp).toBeCloseTo(2592, 1)
    // 4★ soul at max star: panel 205 overload × (1 + 14% in-combat overload)
    expect(stats.overload).toBeCloseTo(233.7, 1)
  })

  it('layers panel-fixed and in-combat-fixed overload around the in-combat percentage', () => {
    const stats = newStats()
    stats[IDX['229']] = 200
    stats[IDX['2229']] = 100
    stats[IDX['1229']] = 20
    expect(finalStats(stats).overload).toBeCloseTo(360, 5)

    addEffect(
      stats,
      {
        kind: 'stat',
        stat: '2229',
        value: 100,
        condition: 'self',
        stacks: 1,
        triggered: true,
        text: '触发后超限强度提高100点',
      },
      'max',
    )
    expect(finalStats(stats).overload).toBeCloseTo(460, 5)

    addEffect(
      stats,
      {
        kind: 'stat',
        stat: '2229',
        value: 100,
        condition: 'self',
        stacks: 1,
        triggered: false,
        source: 'grade:test:3',
        text: '超限强度提高100点',
      },
      'max',
    )
    expect(finalStats(stats).overload).toBeCloseTo(580, 5)
  })

  it('does not double count grade attributes already present in attrs', () => {
    const stats = finalStats(characterStats(character('101003'), 5, 100, 'max'))
    expect(stats.hp).toBeCloseTo(5924.84, 1)
  })

  it('excludes triggered passives in stable mode', () => {
    const max = finalStats(characterStats(character('101003'), 0, 100, 'max'))
    const stable = finalStats(characterStats(character('101003'), 0, 100, 'stable'))
    expect(max.elements['火']).toBeCloseTo(0.1, 3)
    expect(stable.elements['火']).toBeCloseTo(0, 3)
  })

  it('stops at rank IX for the Lv100 rank-IX stage', () => {
    const full = finalStats(characterStats(character('101003'), 0, 100, 'max', 12))
    const rankNine = finalStats(characterStats(character('101003'), 0, 100, 'max', 9))
    expect(rankNine.atk).toBeLessThan(full.atk)
    expect(rankNine.hp).toBeLessThan(full.hp)
  })

  it('uses the selected soul star grade', () => {
    const dark = character('101014')
    const zero = finalStats(soulStats(soul('10083'), 100, 'max', dark, 0))
    const four = finalStats(soulStats(soul('10083'), 100, 'max', dark, 4))
    expect(zero.atk).toBeCloseTo(635 * 1.22, 0)
    expect(four.atk).toBeCloseTo(635 * 1.44, 0)
  })

  it('gates element-triggered soul buffs', () => {
    const fire = character('101003') // 火 / 木
    const dark = character('101014') // 冰 / 暗
    const fireStats = finalStats(soulStats(soul('10083'), 100, 'max', fire))
    const darkStats = finalStats(soulStats(soul('10083'), 100, 'max', dark))
    expect(fireStats.atk).toBeCloseTo(635, 0)
    expect(darkStats.atk).toBeCloseTo(635 * 1.22, 0)
    expect(soulElementCompatible(soul('10083'), fire)).toBe(false)
    expect(soulElementCompatible(soul('10083'), dark)).toBe(true)
  })
})

describe('skill levels', () => {
  it('derives cumulative skill levels from talent-rank runes', () => {
    const miyo = character('104001')
    expect(skillLevelsAtRank(miyo, 80, 7)).toEqual({
      普攻: 7,
      星鸣技: 5,
      星决技: 7,
      星携技: 5,
    })
    expect(skillLevelsAtRank(miyo, 100, 12)).toEqual({
      普攻: 11,
      星鸣技: 11,
      星决技: 11,
      星携技: 11,
    })
    expect(skillLevelsAtRank(miyo, 100, 7)).toEqual({
      普攻: 7,
      星鸣技: 5,
      星决技: 7,
      星携技: 5,
    })
    expect(skillLevelsAtRank(character('108002'), 80, 7)).toEqual({
      普攻: 5,
      星鸣技: 5,
      星决技: 7,
      星携技: 7,
    })
    const miyoRank7 = skillLevelsAtRank(miyo, 80, 7)
    expect(comboSkillLevel(miyoRank7, '普攻')).toBe(7)
    expect(comboSkillLevel(miyoRank7, '重击')).toBe(7)
    expect(comboSkillLevel(miyoRank7, '星鸣技')).toBe(5)
    expect(comboSkillLevel(miyoRank7, '星决技')).toBe(7)
    expect(comboSkillLevel(miyoRank7, '星携技')).toBe(5)
  })

  it('uses each active skill level for its own combos in optimize', () => {
    const result = optimize(dataset, {
      characterId: '104001',
      grade: 0,
      soulId: null,
      level: 80,
      rankLimit: 7,
      mode: 'max',
    })
    const candidate = result.candidates[0]
    expect(candidate.skillLevels).toEqual({
      普攻: 7,
      星鸣技: 5,
      星决技: 7,
      星携技: 5,
    })
    const multiplier = (id: string) =>
      candidate.combos.find((combo) => combo.id === id)?.multiplier
    expect(multiplier('104001-normal-1')).toBeCloseTo(32, 4)
    expect(multiplier('104001-normal-3')).toBeCloseTo(488, 4)
    expect(multiplier('104001-heavy')).toBeCloseTo(424, 4)
    expect(multiplier('104001-星鸣技-10400112')).toBeCloseTo(518, 4)
    expect(multiplier('104001-星决技-10400113')).toBeCloseTo(1920, 4)
    expect(multiplier('104001-星携技-10400121')).toBeCloseTo(140, 4)
  }, 60_000)

  it('keeps the legacy uniform level for datasets without per-rank skill levels', () => {
    const miyo = character('104001')
    const legacy = {
      ...miyo,
      ranks: miyo.ranks.map((rank) => ({ ...rank, skillLevels: undefined })),
    }
    expect(skillLevelsAtRank(legacy, 100, 7)).toEqual({
      普攻: 7,
      星鸣技: 7,
      星决技: 7,
      星携技: 7,
    })
  })
})

describe('skill-derived break effects', () => {
  it('adds 法兰塔 烙印 as a break-tagged target vulnerability', () => {
    const franta = character('111001')
    const levels = skillLevelsAtRank(franta, 100, 12)
    const withoutBreak = characterStats(franta, 0, 100, 'max', 12, false)
    const withBreak = characterStats(franta, 0, 100, 'max', 12, true)
    expect(withBreak[EXTRA.vuln] - withoutBreak[EXTRA.vuln]).toBeCloseTo(15, 4)
    expect(franta.skills[1].effects?.[0]).toMatchObject({
      kind: 'vuln',
      value: 15,
      condition: 'break',
    })
    const views = providedBuffViews(dataset, franta, finalStats(withBreak), {
      grade: 0,
      soulId: null,
      skillLevels: levels,
    })
    const brand = views.find((entry) => entry.label === '易伤' && entry.value === '15%')
    expect(brand).toBeTruthy()
    expect(brand?.tags?.some((tag) => tag.kind === 'break')).toBe(true)
    expect(brand?.tags?.some((tag) => tag.kind === 'break-long' && tag.label === '15秒')).toBe(
      true,
    )
    expect(brand?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
    expect(brand?.source).toContain('技能·斩彻裂空')

    const solved = optimize(dataset, {
      characterId: '111001',
      grade: 0,
      soulId: null,
      level: 100,
      rankLimit: 12,
      mode: 'max',
      breakBurst: true,
    })
    expect(
      solved.candidates[0].buffs?.some(
        (buff) => buff.label === '易伤' && buff.value === '15%',
      ),
    ).toBe(true)
  })

  it('scales 姬瑟贝露 attack buff with the 星决技 level', () => {
    const gee = character('112001')
    const rank12Levels = skillLevelsAtRank(gee, 100, 12)
    const rank7Levels = skillLevelsAtRank(gee, 80, 7)
    expect(rank12Levels['星决技']).toBe(11)
    expect(rank7Levels['星决技']).toBe(7)
    const delta = (rankLimit: number, level: number) =>
      characterStats(gee, 0, level, 'max', rankLimit, true)[IDX['1001']] -
      characterStats(gee, 0, level, 'max', rankLimit, false)[IDX['1001']]
    expect(delta(12, 100)).toBeCloseTo(30, 4)
    expect(delta(7, 80)).toBeCloseTo(24, 4)

    const stats = finalStats(characterStats(gee, 0, 100, 'max', 12, true))
    const views = providedBuffViews(dataset, gee, stats, {
      grade: 0,
      soulId: null,
      skillLevels: rank12Levels,
    })
    const attack = views.find((entry) => entry.label === '攻击%' && entry.value === '30%')
    expect(attack).toBeTruthy()
    expect(attack?.tags?.some((tag) => tag.kind === 'break')).toBe(true)
    expect(attack?.tags?.some((tag) => tag.kind === 'break-long' && tag.label === '15秒')).toBe(
      true,
    )
    expect(attack?.source).toContain('技能·女仆的逐客令')

    const rank7Stats = finalStats(characterStats(gee, 0, 80, 'max', 7, true))
    const rank7Views = providedBuffViews(dataset, gee, rank7Stats, {
      grade: 0,
      soulId: null,
      skillLevels: rank7Levels,
    })
    expect(
      rank7Views.find(
        (entry) => entry.label === '攻击%' && entry.source.includes('技能·女仆的逐客令'),
      )?.value,
    ).toBe('24%')

    const solved = optimize(dataset, {
      characterId: '112001',
      grade: 0,
      soulId: null,
      level: 100,
      rankLimit: 12,
      mode: 'max',
      breakBurst: true,
    })
    expect(
      solved.candidates[0].buffs?.some(
        (buff) => buff.label === '攻击%' && buff.value === '30%',
      ),
    ).toBe(true)

    const solvedRank7 = optimize(dataset, {
      characterId: '112001',
      grade: 0,
      soulId: null,
      level: 80,
      rankLimit: 7,
      mode: 'max',
      breakBurst: true,
    })
    expect(
      solvedRank7.candidates[0].buffs?.some(
        (buff) => buff.source.includes('技能·女仆的逐客令') && buff.value === '24%',
      ),
    ).toBe(true)
  })

  it('propagates both break buffs to teammates once and gates them with the switch', () => {
    const request = (
      characterId: string,
      breakBurst: boolean,
      level = 100,
      rankLimit = 12,
    ): OptimizeRequest => ({
      characterId,
      grade: 0,
      soulId: null,
      level,
      rankLimit,
      mode: 'max',
      breakBurst,
    })
    const solve = (breakBurst: boolean, level = 100, rankLimit = 12) =>
      solveTeam(dataset, [
        request('111001', breakBurst, level, rankLimit),
        request('112001', breakBurst, level, rankLimit),
        request('101003', breakBurst, level, rankLimit),
      ]).solutions[0]
    const active = solve(true)
    const franta = active.members.find((member) => member.characterId === '111001')!
    const gee = active.members.find((member) => member.characterId === '112001')!
    const dps = active.members.find((member) => member.characterId === '101003')!

    // 烙印 +15% target vulnerability applies to all three damage profiles, once each.
    for (const member of [franta, gee, dps]) {
      expect(member.candidate.rawStats?.[EXTRA.vuln]).toBeCloseTo(15, 5)
    }
    expect(franta.candidate.baseRawStats?.[EXTRA.vuln]).toBeCloseTo(15, 5)
    expect(gee.candidate.baseRawStats?.[EXTRA.vuln]).toBeCloseTo(0, 5)

    // 女仆的逐客令 +30% attack is counted once on 姬瑟贝露 and once on each teammate.
    expect(gee.candidate.rawStats?.[IDX['1001']]).toBeCloseTo(30, 5)
    expect(gee.candidate.baseRawStats?.[IDX['1001']]).toBeCloseTo(30, 5)
    for (const member of [franta, dps]) {
      expect(member.candidate.rawStats?.[IDX['1001']]).toBeCloseTo(30, 5)
      expect(member.candidate.baseRawStats?.[IDX['1001']]).toBeCloseTo(0, 5)
    }
    const teamAttack = dps.teamBuffs.find((view) => view.source.includes('女仆的逐客令'))
    const teamVuln = dps.teamBuffs.find((view) => view.source.includes('斩彻裂空'))
    expect(teamAttack?.value).toBe('30%')
    expect(teamAttack?.tags?.some((tag) => tag.kind === 'break')).toBe(true)
    expect(teamVuln?.value).toBe('15%')
    expect(teamVuln?.tags?.some((tag) => tag.kind === 'break')).toBe(true)
    expect(teamVuln?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
    expect(gee.teamBuffs.some((view) => view.source.includes('逐客令'))).toBe(false)
    expect(dps.teamBuffs.filter((view) => view.source.includes('逐客令'))).toHaveLength(1)
    expect(dps.teamBuffs.filter((view) => view.source.includes('斩彻裂空'))).toHaveLength(1)
    expect(gee.teamBuffs.filter((view) => view.source.includes('斩彻裂空'))).toHaveLength(1)
    expect(
      gee.providedBuffs.find((view) => view.source.includes('女仆的逐客令'))?.value,
    ).toBe('30%')
    expect(franta.providedBuffs.find((view) => view.source.includes('斩彻裂空'))?.value).toBe(
      '15%',
    )
    expect(franta.candidate.buffs?.find((buff) => buff.source.includes('斩彻裂空'))?.value).toBe(
      '15%',
    )
    expect(gee.candidate.buffs?.find((buff) => buff.source.includes('逐客令'))?.value).toBe('30%')

    // Switch off: the cards still list both effects, but no damage profile receives them.
    const gated = solve(false)
    for (const member of gated.members) {
      expect(member.candidate.rawStats?.[EXTRA.vuln]).toBeCloseTo(0, 5)
      expect(member.candidate.rawStats?.[IDX['1001']]).toBeCloseTo(0, 5)
    }
    const gatedDps = gated.members.find((member) => member.characterId === '101003')!
    expect(gatedDps.teamBuffs.find((view) => view.source.includes('逐客令'))?.value).toBe('30%')
    expect(gatedDps.teamBuffs.find((view) => view.source.includes('斩彻裂空'))?.value).toBe('15%')

    // Rank 7 (星决技 Lv7) propagates 24% instead of the Lv1 15% or the Lv12 data row.
    const rank7 = solve(true, 80, 7)
    const rank7Gee = rank7.members.find((member) => member.characterId === '112001')!
    const rank7Dps = rank7.members.find((member) => member.characterId === '101003')!
    expect(rank7Dps.candidate.rawStats?.[IDX['1001']]).toBeCloseTo(24, 5)
    expect(rank7Dps.teamBuffs.find((view) => view.source.includes('逐客令'))?.value).toBe('24%')
    expect(
      rank7Gee.providedBuffs.find((view) => view.source.includes('逐客令'))?.value,
    ).toBe('24%')
  }, 120_000)
})

describe('target defense', () => {
  it('scales with the input level', () => {
    expect(targetDefense(60)).toBe(800)
    expect(targetDefense(90)).toBe(950)
    expect(targetDefense(100)).toBe(1000)
  })

  it('suppresses under-leveled attackers against a higher target', () => {
    expect(levelSuppression(60, 100)).toBeCloseTo(0.96 ** 40, 10)
    expect(levelSuppression(100, 60)).toBe(1)
  })
})

describe('dataset scope', () => {
  it('only ships 4/5-star souls and 5-star equipment', () => {
    expect(dataset.souls).toHaveLength(57)
    expect(dataset.souls.every((entry) => entry.rarity >= 4)).toBe(true)
    expect(dataset.equipment.every((entry) => entry.rarity === 5)).toBe(true)
  })

  it('includes the hero and souls added in resource version 35377333', () => {
    expect(dataset.characters).toHaveLength(24)
    expect(dataset.characters.find((entry) => entry.id === '104001')).toMatchObject({
      name: '源千代',
      rarity: 5,
      profession: '爆发',
      mainElement: '暗',
      signatureSoulId: '10164',
      fourStarSignatureSoulId: '10086',
    })
    expect(
      dataset.souls
        .filter((entry) => ['10086', '10148', '10164'].includes(entry.id))
        .map((entry) => [entry.id, entry.name, entry.rarity]),
    ).toEqual([
      ['10086', '庭有时雨', 4],
      ['10148', '不思议集市', 4],
      ['10164', '斩尽妖影', 5],
    ])
  })

  it('uses the in-game accessory slot names 头饰 / 手饰', () => {
    const byName = (name: string) => dataset.equipment.find((entry) => entry.name === name)!
    expect(byName('彼岸之影')).toMatchObject({ slot: 4, slotName: '头饰' })
    expect(byName('散月之华')).toMatchObject({ slot: 5, slotName: '手饰' })
    expect(dataset.equipment.filter((entry) => entry.slot === 4).every((entry) => entry.slotName === '头饰')).toBe(true)
    expect(dataset.equipment.filter((entry) => entry.slot === 5).every((entry) => entry.slotName === '手饰')).toBe(true)

    const candidate = optimize(dataset, {
      characterId: '101003',
      grade: 0,
      soulId: null,
      level: 100,
      mode: 'max',
    }).candidates[0]
    expect(candidate.items.find((item) => item.slot === 4)?.slotName).toBe('头饰')
    expect(candidate.items.find((item) => item.slot === 5)?.slotName).toBe('手饰')
  })
})

describe('equipment stats', () => {
  it('reads both legendary main stats', () => {
    const item = dataset.equipment.find((entry) => entry.id === '1460311')!
    const stats = equipmentMainStats(item)
    expect(stats[IDX['11001']]).toBeCloseTo(30, 5) // out-of-combat attack %
    expect(stats[IDX['58']]).toBeCloseTo(36, 5) // 58 lightning damage
  })

  it('keeps only the final level of each affix on a piece', () => {
    const item = dataset.equipment.find((entry) => entry.id === '1460111')!
    expect(item.entries.map((entry) => [entry.name, entry.level])).toEqual([
      ['坚守', 6],
      ['超限强度', 4],
    ])
    const stats = equipmentMainStats(item)
    // Legendary main stats are second-stage flat HP, not a first-stage 31.5% HP roll.
    expect(stats[IDX['2005']]).toBeCloseTo(3150, 5)
    expect(stats[IDX['5']]).toBeCloseTo(0, 5)
  })

  it('flags only affixes with a Lv10 extra passive', () => {
    const flags = Object.fromEntries(
      dataset.entryTables.map((table) => [table.id, table.hasLv10Passive]),
    )
    expect(flags['1001']).toBe(true) // 累势
    expect(flags['1003']).toBe(true) // 壁立
    expect(flags['1005']).toBe(true) // 生息
    expect(flags['1007']).toBe(true) // 超限强度
    expect(flags['1002']).toBe(false) // 猛击：纯数值成长
    expect(flags['1004']).toBe(false) // 坚守：纯数值成长
  })

  it('sums affix levels across pieces and applies the Lv10 breakpoint', () => {
    const top = dataset.equipment.find((entry) => entry.id === '1460111')! // 坚守 Lv6
    const other = dataset.equipment.find((entry) => entry.id === '1460911')! // 坚守 Lv4
    const { levels, entries } = combinedEntryLevels(dataset, [top, other])
    const guard = entries.find((entry) => entry.id === '1004')!
    expect(guard.level).toBe(10)
    const index = dataset.entryTables.findIndex((table) => table.id === '1004')
    expect(levels[index]).toBe(10)
    const stats = sumEntryStats(entryLevelStats(dataset, 'max'), levels)
    expect(stats[IDX['11003']]).toBeCloseTo(68, 5) // 坚守 Lv10 = out-of-combat DEF +68%
  })
})

describe('skill combos', () => {
  function combo(characterId: string, namePart: string) {
    const found = character(characterId).combos?.find((entry) => entry.name.includes(namePart))
    if (!found) throw new Error(`missing combo ${characterId} ${namePart}`)
    return found
  }

  it('reads full-combo totals from the skill text', () => {
    expect(combo('101003', '鸢回影').multipliers.at(-1)).toBe(798)
    expect(combo('101010', '画扇春').multipliers.at(-1)).toBe(751.8)
    expect(combo('101010', '画扇春').markGain).toBe(1)
    expect(combo('103002', '灵感的火花').multipliers.at(-1)).toBe(189)
    expect(combo('103002', '强化普攻').multipliers.at(-1)).toBe(1932)
  })

  it('uses the full-charge multiplier for 104001 and parses the new 10164 effects', () => {
    expect(combo('104001', '重击').multipliers.at(-1)).toBe(556.5)
    const normal = (character('104001').combos ?? []).filter((entry) =>
      /^104001-normal-[1-5]$/.test(entry.id),
    )
    expect(normal).toHaveLength(5)
    expect(
      normal.reduce((sum, entry) => sum + (entry.multipliers.at(-1) ?? 0), 0),
    ).toBeCloseTo(1241.1, 4)
    const shadow = soul('10164')
    expect(
      shadow.grades[0].effects.map((effect) => [
        effect.stat,
        effect.value,
        effect.stacks,
        effect.requiredElements,
      ]),
    ).toEqual([
      ['7', 5, 4, ['暗']],
      ['8', 14, 4, ['暗']],
    ])
  })

  it('lists 104001 ghost-hand follow-ups with level-specific dark-mark conditionals', () => {
    const hero = character('104001')
    const ghost = (hero.combos ?? []).filter((entry) => entry.id.includes('-ghost'))
    expect(
      ghost.map((entry) => [
        entry.id,
        entry.name,
        entry.category,
        entry.multipliers[0],
        entry.multipliers.at(-1),
      ]),
    ).toEqual([
      ['104001-normal-ghost3', '普攻 · 第三段·鬼手协同（4层业火）', '普攻', 360, 756],
      ['104001-normal-ghost4', '普攻 · 第四段·鬼手协同（1层业火）', '普攻', 90, 189],
      ['104001-normal-ghost5', '普攻 · 第五段·鬼手协同（1层业火）', '普攻', 90, 189],
    ])
    expect(ghost.every((entry) => entry.markCost === 0)).toBe(true)
    expect(ghost[0].conditionals?.[0].multiplierValues?.[0]).toBe(180)
    expect(ghost[0].conditionals?.[0].multiplierValues?.at(-1)).toBe(378)
    expect(hero.passives.flatMap((passive) => passive.effects)).toEqual([])

    const stats = characterStats(hero, 0, 100, 'max')
    expect(comboDamage(stats, hero, 100, ghost[0], 1).fullMultiplier).toBeCloseTo(540, 4)
    expect(comboDamage(stats, hero, 100, ghost[0], 12).fullMultiplier).toBeCloseTo(1134, 4)
  })

  it('splits 104001 normal attacks by stage and applies grade 6 only to stages 3-5', () => {
    const hero = character('104001')
    const normal = (hero.combos ?? []).filter((entry) =>
      /^104001-normal-[1-5]$/.test(entry.id),
    )
    expect(normal.map((entry) => entry.id)).toEqual([
      '104001-normal-1',
      '104001-normal-2',
      '104001-normal-3',
      '104001-normal-4',
      '104001-normal-5',
    ])
    expect(normal.map((entry) => entry.multipliers[0])).toEqual([20, 50, 305, 96, 120])
    expect(normal.map((entry) => entry.multipliers.at(-1))).toEqual([
      42,
      105,
      640.5,
      201.6,
      252,
    ])
    expect(normal.map((entry) => entry.gradeBonuses?.length ?? 0)).toEqual([0, 0, 1, 1, 1])
    expect(normal.slice(2).map((entry) => entry.gradeBonuses?.[0].grade)).toEqual([6, 6, 6])
    expect(
      normal.slice(2).map((entry) => entry.gradeBonuses?.[0].multiplierValues?.at(-1)),
    ).toEqual([640.5, 201.6, 252])

    const stats = characterStats(hero, 6, 100, 'max')
    const grade0 = normal.map((entry) => comboDamage(stats, hero, 100, entry, 12))
    const grade6 = normal.map((entry) =>
      comboDamage(stats, hero, 100, entry, 12, [], 100, false, 6),
    )
    expect(grade0.map((entry) => entry.multiplier)).toEqual([42, 105, 640.5, 201.6, 252])
    expect(grade6.map((entry) => entry.multiplier)).toEqual([42, 105, 1281, 403.2, 504])
    expect(grade6.map((entry) => entry.gradeBonus)).toEqual([0, 0, 640.5, 201.6, 252])
    expect(grade6[2].gradeBonusLabels).toEqual(['普攻第三段伤害倍率'])
    expect(grade6[2].multiplier).toBeCloseTo(grade0[2].multiplier * 2, 5)
    expect(grade0[2].note).toBe('可连按 4 次（共 4 组）')
    expect(grade0[3].note).toBe('')
    expect(grade0[4].note).toBe('打完一套回到初始连段状态')
    expect(grade6[2].note).toBe('可连按 4 次（共 4 组）；定弦6 使本段倍率提高 100%')
    expect(grade6[3].note).toBe('定弦6 使本段倍率提高 100%')
    expect(grade6[4].note).toBe('定弦6 使本段倍率提高 100%；打完一套回到初始连段状态')

    const ghost = (hero.combos ?? []).find((entry) => entry.id === '104001-normal-ghost3')!
    const ghostAtGrade6 = comboDamage(stats, hero, 100, ghost, 12, [], 100, false, 6)
    expect(ghostAtGrade6.fullMultiplier).toBeCloseTo(1134, 4)
    expect(ghostAtGrade6.gradeBonus).toBe(0)
  })

  it('scopes named-form grade multipliers to the matching combo only', () => {
    const ruby = character('103002')
    const rubyStats = characterStats(ruby, 6, 100, 'max')
    const rubyNormal = (ruby.combos ?? []).find((entry) => entry.id === '103002-normal')!
    const rubyEnhanced = (ruby.combos ?? []).find(
      (entry) => entry.id === '103002-normal-enhanced',
    )!
    const rubyNormal6 = comboDamage(rubyStats, ruby, 100, rubyNormal, 12, [], 100, false, 6)
    const rubyEnhanced6 = comboDamage(
      rubyStats,
      ruby,
      100,
      rubyEnhanced,
      12,
      [],
      100,
      false,
      6,
    )
    expect(rubyNormal6.gradeBonus).toBe(0)
    expect(rubyNormal6.multiplier).toBe(189)
    expect(rubyEnhanced6.multiplier).toBeCloseTo(2221.8, 4)
    expect(rubyEnhanced6.gradeBonus).toBeCloseTo(289.8, 4)
    expect(rubyEnhanced6.gradeBonusLabels).toEqual(['强化普攻伤害倍率'])
    expect(
      ruby.grades
        .find((entry) => entry.grade === 6)
        ?.effects.some((effect) => effect.kind === 'mult'),
    ).toBe(false)

    const pepe = character('101008')
    const pepeStats = characterStats(pepe, 6, 100, 'max')
    const pepeHeavy = (pepe.combos ?? []).find((entry) => entry.id === '101008-heavy')!
    const pepeEnhanced = (pepe.combos ?? []).find(
      (entry) => entry.id === '101008-heavy-enhanced',
    )!
    expect(comboDamage(pepeStats, pepe, 100, pepeHeavy, 12, [], 100, false, 6).multiplier).toBe(126)
    const pepeEnhanced6 = comboDamage(
      pepeStats,
      pepe,
      100,
      pepeEnhanced,
      12,
      [],
      100,
      false,
      6,
    )
    expect(pepeEnhanced6.multiplier).toBeCloseTo(4096.575, 4)
    expect(pepeEnhanced6.gradeBonusLabels).toEqual(['强化重击伤害倍率'])

    const shalle = character('109002')
    const shalleStats = characterStats(shalle, 2, 100, 'max')
    const shalleHeavy = (shalle.combos ?? []).find((entry) => entry.id === '109002-heavy')!
    const shalleSecond = (shalle.combos ?? []).find(
      (entry) => entry.id === '109002-heavy-second',
    )!
    expect(comboDamage(shalleStats, shalle, 100, shalleHeavy, 12, [], 100, false, 2).multiplier).toBe(
      210,
    )
    const shalleSecond2 = comboDamage(
      shalleStats,
      shalle,
      100,
      shalleSecond,
      12,
      [],
      100,
      false,
      2,
    )
    expect(shalleSecond2.multiplier).toBeCloseTo(1328.25, 4)
    expect(shalleSecond2.fullMultiplier).toBeCloseTo(2052.75, 4)
    expect(shalleSecond2.gradeBonusFlat).toBeCloseTo(420, 4)
    expect(shalleSecond2.gradeBonusFactor).toBeCloseTo(1.15, 6)
    expect(shalleSecond2.gradeBonusLabels).toEqual(['重击第二型追加连击', '重击第二型伤害倍率'])
    const shalleSecond1 = comboDamage(
      characterStats(shalle, 1, 100, 'max'),
      shalle,
      100,
      shalleSecond,
      12,
      [],
      100,
      false,
      1,
    )
    expect(shalleSecond1.multiplier).toBeCloseTo(1155, 4)
    expect(shalleSecond1.fullMultiplier).toBeCloseTo(1785, 4)
    expect(shalleSecond1.gradeBonusFlat).toBeCloseTo(420, 4)
    expect(shalleSecond1.gradeBonusFactor).toBe(1)
    expect(shalleSecond.conditionals?.[0].value).toBe(210)
    expect(shalleSecond.conditionals?.[0].upgradedValue).toBe(630)
    expect(shalleSecond.conditionals?.[0].multiplierValues?.[0]).toBe(100)
    expect(shalleSecond.conditionals?.[0].multiplierValues?.at(-1)).toBe(210)
    expect(shalleSecond.conditionals?.[0].upgradedMultiplierValues?.[0]).toBe(300)
    expect(shalleSecond.conditionals?.[0].upgradedMultiplierValues?.at(-1)).toBe(630)
    expect(shalleSecond.gradeBonuses?.[0].multiplierValues?.[0]).toBe(200)
    expect(shalleSecond.gradeBonuses?.[0].display).toBe('flat')
    const shalleSecondLevel1 = comboDamage(
      characterStats(shalle, 0, 100, 'max'),
      shalle,
      100,
      shalleSecond,
      1,
    )
    expect(shalleSecondLevel1.multiplier).toBe(350)
    expect(shalleSecondLevel1.fullMultiplier).toBe(650)
    const shalleSecondLevel7 = comboDamage(
      characterStats(shalle, 0, 100, 'max'),
      shalle,
      100,
      shalleSecond,
      7,
    )
    expect(shalleSecondLevel7.multiplier).toBe(560)
    expect(shalleSecondLevel7.fullMultiplier).toBe(1040)

    expect(gradeMultiplierFactor(character('104001'), 6, '普攻')).toBeCloseTo(
      1 + 1094.1 / (1241.1 + 756 + 189 + 189),
      6,
    )
    expect(gradeMultiplierFactor(character('104001'), 5, '普攻')).toBe(1)
    expect(gradeMultiplierFactor(ruby, 6, '普攻')).toBeCloseTo(1 + 289.8 / 2121, 6)
    expect(gradeMultiplierFactor(shalle, 2, '重击')).toBeCloseTo(
      (210 + (735 + 420) * 1.15) / 945,
      6,
    )
  })

  it('formats hit-count multipliers from verified hit parts and falls back for partial combos', () => {
    const hero = character('104001')
    const stats = characterStats(hero, 6, 100, 'max')
    const stage3 = (hero.combos ?? []).find((entry) => entry.id === '104001-normal-3')!
    const result = comboDamage(stats, hero, 100, stage3, 12, [], 100, false, 6)

    expect(stage3.hitCount).toBe(13)
    expect(stage3.hitParts).toHaveLength(11)
    expect(stage3.hitParts?.at(-1)).toMatchObject({ count: 3 })
    expect(result.hitCount).toBe(13)
    expect(result.hitParts.reduce((sum, part) => sum + part.count, 0)).toBe(13)
    expect(result.hitParts.at(-1)).toEqual({ count: 3, value: 52.5 })
    expect(comboMultiplierLabel(result.hitCount)).toBe('技能倍率（13 hit）')
    const text = formatComboMultiplier(result)
    expect(text.startsWith('(31.5% + 42% + 42% + 52.5%')).toBe(true)
    expect(text).toContain('52.5%×3) × (1 + 100%) → ')
    expect(text.endsWith(`${formatPercentNumber(result.factors.ratio)}%`)).toBe(true)
    const display = comboMultiplierDisplay(result)
    expect(display.tokens.filter((token) => token.muted).map((token) => token.text)).toEqual([
      '×3',
    ])
    expect(display.total).toBe(`${formatPercentNumber(result.factors.ratio)}%`)

    const pepe = character('101008')
    const partial = combo('101008', '佩佩元气弹')
    const partialResult = comboDamage(
      characterStats(pepe, 0, 100, 'max'),
      pepe,
      100,
      partial,
      12,
    )
    expect(partial.hitParts).toBeUndefined()
    expect(partialResult.hitCount).toBe(0)
    expect(partialResult.hitParts).toEqual([])
    expect(comboMultiplierLabel(partialResult.hitCount)).toBe('技能倍率')
    expect(formatComboMultiplier(partialResult)).toBe(
      `${formatPercentNumber(partialResult.multiplier)}% → ${formatPercentNumber(partialResult.factors.ratio)}%`,
    )
  })

  it('formats the full-mark multiplier with the same hit expression and conditional bonus', () => {
    const ghoster = character('104001')
    const ghost = (ghoster.combos ?? []).find(
      (entry) => entry.id === '104001-normal-ghost3',
    )!
    const ghostResult = comboDamage(characterStats(ghoster, 0, 100, 'max'), ghoster, 100, ghost, 12)
    expect(formatFullComboMultiplier(ghostResult)).toBe(
      `(189% + 189% + 189% + 63% + 63%×2) + 378% → ${formatPercentNumber(ghostResult.fullFactors.ratio)}%`,
    )
    expect(
      fullComboMultiplierDisplay(ghostResult)
        .tokens.filter((token) => token.muted)
        .map((token) => token.text),
    ).toEqual(['×2'])

    const shalle = character('109002')
    const second = (shalle.combos ?? []).find((entry) => entry.id === '109002-heavy-second')!
    const secondResult = comboDamage(
      characterStats(shalle, 0, 100, 'max'),
      shalle,
      100,
      second,
      12,
    )
    expect(formatFullComboMultiplier(secondResult)).toBe(
      `(147% + 42%×4 + 420%) + 630% → ${formatPercentNumber(secondResult.fullFactors.ratio)}%`,
    )
    const secondAtGrade2 = comboDamage(
      characterStats(shalle, 2, 100, 'max'),
      shalle,
      100,
      second,
      12,
      [],
      100,
      false,
      2,
    )
    expect(formatFullComboMultiplier(secondAtGrade2)).toBe(
      `((147% + 42%×4 + 420% + 420%) + 630%) × (1 + 15%) → ${formatPercentNumber(secondAtGrade2.fullFactors.ratio)}%`,
    )

    const pepe = character('101008')
    const heavy = (pepe.combos ?? []).find((entry) => entry.id === '101008-heavy-enhanced')!
    const heavyResult = comboDamage(characterStats(pepe, 0, 100, 'max'), pepe, 100, heavy, 12)
    expect(formatFullComboMultiplier(heavyResult)).toBe(formatComboMultiplier(heavyResult))
  })

  it('keeps generated mark types and counts', () => {
    const jiser = combo('112001', '女仆的问候礼')
    expect(jiser.markGain).toBe(2)
    expect(jiser.markGainParts).toEqual([
      { element: '雷', count: 1 },
      { element: '暗', count: 1 },
    ])
    expect(combo('107002', '森之祈愿').markGainParts).toEqual([
      { element: '木', count: 1 },
      { element: '风', count: 1 },
    ])
    expect(combo('199008', '肉垫冲击').markGainParts).toEqual([
      { element: '光', count: 2 },
      { element: '木', count: 1 },
    ])
    expect(combo('101010', '画扇春').markGainParts).toEqual([
      { element: '风', count: 1 },
    ])

    const jiserResult = comboDamage(
      characterStats(character('112001'), 0, 100, 'max'),
      character('112001'),
      100,
      jiser,
      12,
    )
    expect(jiserResult.markGainParts).toEqual(jiser.markGainParts)
  })

  it('applies the overload-crit expectation to mark riders', () => {
    const hero = character('101010')
    const stats = characterStats(hero, 0, 100, 'max')
    const ultimate = combo('101010', '世间缘')
    const result = comboDamage(stats, hero, 100, ultimate, 12)
    const final = finalStats(stats)
    expect(result.overloadCritRate).toBeCloseTo(final.overloadCrit, 5)
    expect(result.overloadCritMult).toBe(2)
    expect(result.overloadCritFactor).toBeCloseTo(1 + final.overloadCrit, 5)

    const boosted = new Float64Array(stats)
    boosted[IDX['231']] += 5000
    const boostedResult = comboDamage(boosted, hero, 100, ultimate, 12)
    expect(boostedResult.overloadCritRate).toBeGreaterThan(result.overloadCritRate)
    expect(boostedResult.markDamage).toBeGreaterThan(result.markDamage)
  })

  it('applies general damage bonuses once, not at 1/100 scale', () => {
    const hero = character('101008')
    const stats = characterStats(hero, 0, 100, 'max')
    const normal = combo('101008', '佩式拳掌')
    const before = comboDamage(stats, hero, 100, normal, 12).baseDamage
    const boosted = new Float64Array(stats)
    boosted[IDX['21']] += 10
    const after = comboDamage(boosted, hero, 100, normal, 12).baseDamage
    expect(after / before).toBeCloseTo(1.1, 3)
  })

  it('labels base heavies, normal hit counts, and derived heavy notes', () => {
    expect(combo('101008', '佩式拳掌').name).toBe('普攻 · 佩式拳掌（4段）')
    expect(combo('109002', '流水贯石').name).toBe('普攻 · 流水贯石（6段）')
    expect(combo('103002', '灵感的火花').name).toBe('普攻 · 灵感的火花（3段）')
    expect(combo('101008', '基础').name).toBe('重击 · 基础')
    expect(combo('109002', '基础').name).toBe('重击 · 基础')
    expect(combo('107003', '第二型').note).toContain('普攻第二段后重击派生')
    expect(combo('107003', '第三型').note).toContain('普攻第三/四段后重击派生')
    expect(combo('109002', '第二型').note).toContain('满蓄力突刺派生')
    expect(combo('109002', '第二型').note).toContain(
      '持有2枚水/光印记时投枪伤害提高，星鸣技/星决技后8秒内额外提高',
    )
    expect(combo('109002', '第二型').note).not.toContain('改为 +630%')
    expect(combo('101008', '强化').note).toContain('长按重击蓄力')
  })

  it('splits 阿比 heavy attack into base / second / third forms', () => {
    const forms = character('107003').combos?.filter((entry) => entry.category === '重击') ?? []
    expect(forms.map((entry) => entry.name)).toEqual([
      '重击 · 基础',
      '重击 · 第二型',
      '重击 · 第三型',
    ])
    expect(forms.map((entry) => entry.multipliers.at(-1))).toEqual([252, 336, 1302])
    expect(forms[2].markMax).toBe(2)
  })

  it('splits mixed elements and applies burst mark-hold conditionals', () => {
    const pepe = character('101008')
    const pepeStats = characterStats(pepe, 0, 100, 'max')
    const ultimate = combo('101008', '佩佩元气弹')
    const ultimateDamage = comboDamage(pepeStats, pepe, 100, ultimate, 12, [])
    expect(ultimateDamage.elements.map((entry) => entry.element)).toEqual(['地', '光'])
    expect(ultimateDamage.elements[0].share).toBeCloseTo(0.7169, 3)
    expect(ultimateDamage.conditionals).toHaveLength(1)
    expect(ultimateDamage.buffs.some((buff) => buff.source === '技能条件')).toBe(false)
    expect(ultimateDamage.buffs.some((buff) => /持有\d+枚/.test(buff.label))).toBe(false)
    expect(ultimateDamage.fullDamage).toBeGreaterThan(ultimateDamage.baseDamage)
    expect(ultimateDamage.fullElements[0].damage).toBeGreaterThan(
      ultimateDamage.elements[0].damage,
    )

    const heavy = combo('101008', '强化')
    expect(heavy.multipliers.at(-1)).toBe(3034.5)
    expect(heavy.elements.map((entry) => entry[0])).toEqual(['地', '光'])
    const heavyDamage = comboDamage(pepeStats, pepe, 100, heavy, 12, [])
    expect(heavyDamage.fullDamage).toBeGreaterThan(heavyDamage.baseDamage)

    const shalle = character('109002')
    const second = combo('109002', '第二型')
    const secondDamage = comboDamage(
      characterStats(shalle, 0, 100, 'max'),
      shalle,
      100,
      second,
      12,
      [],
    )
    // 2 water/light marks add +210%; within 8s after star/ultimate this
    // upgraded branch replaces it with +630%.
    expect(secondDamage.fullMultiplier).toBe(1365)
    expect(secondDamage.conditionals[0]).toContain('改为 +630%')
    expect(secondDamage.fullDamage).toBeGreaterThan(secondDamage.baseDamage)
    const secondLevel11 = comboDamage(
      characterStats(shalle, 0, 100, 'max'),
      shalle,
      100,
      second,
      11,
      [],
    )
    expect(secondLevel11.fullMultiplier).toBe(1300)
    expect(secondLevel11.conditionals[0]).toContain('+200%')
    expect(secondLevel11.conditionals[0]).toContain('改为 +600%')
    expect(secondLevel11.conditionals[0]).not.toContain('+210%')
    expect(secondLevel11.conditionals[0]).not.toContain('+630%')
    const secondLevel1 = comboDamage(
      characterStats(shalle, 0, 100, 'max'),
      shalle,
      100,
      second,
      1,
      [],
    )
    expect(secondLevel1.conditionals[0]).toContain('+100%')
    expect(secondLevel1.conditionals[0]).toContain('改为 +300%')
  })

  it('adds overload damage for a full-mark cast but not for mark generation', () => {
    const hero = character('107003')
    const stats = characterStats(hero, 0, 100, 'max')
    const third = combo('107003', '第三型')
    const result = comboDamage(stats, hero, 100, third, 12)
    expect(result.multiplier).toBe(1302)
    expect(result.fullDamage).toBeGreaterThan(result.baseDamage)

    const wind = character('101010')
    const normal = combo('101010', '画扇春')
    const normalResult = comboDamage(characterStats(wind, 0, 100, 'max'), wind, 100, normal, 12)
    expect(normalResult.fullDamage).toBe(normalResult.baseDamage)
    expect(normalResult.markGain).toBe(1)
  })

  it('settles each consumed mark with its own element', () => {
    const tushanXiaoyuXiaoyu = character('101010')
    const tushanXiaoyuStats = characterStats(tushanXiaoyuXiaoyu, 0, 100, 'max')
    const ultimate = combo('101010', '世间缘')
    const result = comboDamage(tushanXiaoyuStats, tushanXiaoyuXiaoyu, 100, ultimate, 12)
    expect(result.markPlans).toHaveLength(1)
    expect(result.markPlan.map((part) => `${part.count}${part.element}`)).toEqual([
      '3风',
      '3光',
    ])
    expect(result.markBreakdown).toHaveLength(2)
    expect(result.markBreakdown.map((part) => part.element).sort()).toEqual(['光', '风'])
    expect(
      result.markBreakdown.reduce((sum, part) => sum + part.damage, 0),
    ).toBeCloseTo(result.markDamage, 5)

    const abi = character('107003')
    const abiResult = comboDamage(
      characterStats(abi, 0, 100, 'max'),
      abi,
      100,
      combo('107003', '饿龙吐息'),
      12,
    )
    expect(abiResult.markPlans).toHaveLength(2)
    expect(abiResult.markPlan).toHaveLength(1)
    expect(abiResult.markPlan[0].count).toBe(2)

    const anise = character('112002')
    const aniseResult = comboDamage(
      characterStats(anise, 0, 100, 'max'),
      anise,
      100,
      combo('112002', '治疗时间到'),
      12,
    )
    expect(aniseResult.markDamage).toBe(0)
    expect(aniseResult.fullDamage).toBeCloseTo(aniseResult.baseDamage, 5)
  })
})

describe('multiplier zone overview', () => {
  it('splits additive zone totals between self and teammate sources', () => {
    const hero = character('101003')
    const selfRaw = newStats()
    selfRaw[IDX['11001']] = 30
    selfRaw[IDX['1001']] = 15
    selfRaw[IDX['7']] = 35
    selfRaw[IDX['8']] = 180
    selfRaw[IDX['21']] = 20
    selfRaw[IDX['125']] = 12
    selfRaw[EXTRA.overloadDmg] = 3
    selfRaw[EXTRA.vuln] = 5
    selfRaw[ALL_ELEMENT_INDEX] = 10
    for (let id = 51; id <= 60; id += 1) selfRaw[IDX[String(id)]] = 10
    const mainId = Object.entries(ELEMENT_NAMES).find(([, name]) => name === hero.mainElement)?.[0]
    expect(mainId).toBeDefined()
    selfRaw[IDX[mainId!]] += 25

    const totalRaw = Float64Array.from(selfRaw)
    totalRaw[IDX['11001']] += 12
    totalRaw[IDX['1001']] += 20
    totalRaw[IDX['8']] += 50
    totalRaw[IDX['21']] += 30
    totalRaw[IDX['125']] += 8
    totalRaw[EXTRA.overloadDmg] += 4
    totalRaw[EXTRA.vuln] += 6
    totalRaw[EXTRA.enemyDef] = 20
    totalRaw[IDX['29']] = 15
    totalRaw[IDX[mainId!]] += 20

    const rows = multiplierZoneRows(hero, selfRaw, totalRaw)
    const row = (label: string) => rows.find((entry) => entry.label === label)!
    expect(row('局外攻击')).toMatchObject({ self: 30, team: 12, total: 42, format: 'percent' })
    expect(rows.findIndex((entry) => entry.label === '局外攻击')).toBe(
      rows.findIndex((entry) => entry.label === '局内攻击') - 1,
    )
    expect(row('局内攻击')).toMatchObject({ self: 15, team: 20, total: 35, format: 'percent' })
    expect(row('爆伤')).toMatchObject({ self: 180, team: 50, total: 230 })
    expect(row('减防')).toMatchObject({ self: 0, team: 20, total: 20 })
    expect(row('穿透')).toMatchObject({ self: 0, team: 15, total: 15 })
    expect(row('通用增伤')).toMatchObject({ self: 40, team: 48, total: 88 })
    expect(row('属性增伤')).toMatchObject({
      self: 35,
      team: 20,
      total: 55,
    })
    expect(
      rows.some((entry) =>
        ['全属性增伤', `${hero.mainElement}属性增伤`, '普攻增伤', '超限增伤', '易伤'].includes(
          entry.label,
        ),
      ),
    ).toBe(false)
    expect(rows.every((entry) => Math.abs(entry.self + entry.team - entry.total) < 1e-9)).toBe(true)
    expect(rows.every((entry) => Math.abs(entry.total) > 1e-9)).toBe(true)
    expect(rows.some((entry) => entry.label === '固定穿透')).toBe(false)
    expect(multiplierZoneRows(hero, newStats(), newStats())).toEqual([])
  })

  it('keeps self-originated team buffs in the self column for solos', () => {
    const solved = solveTeam(dataset, [
      {
        characterId: '108002',
        grade: 0,
        soulId: null,
        level: 100,
        mode: 'max',
      },
    ])
    const member = solved.solutions[0]?.members[0]
    expect(member).toBeDefined()
    expect(member?.candidate.teamBuffs).toEqual([])
    const rows = multiplierZoneRows(
      character('108002'),
      member!.candidate.baseRawStats!,
      member!.candidate.rawStats!,
    )
    expect(rows.some((row) => row.team > 0.0001)).toBe(false)
    expect(rows.some((row) => Math.abs(row.self) > 0.0001)).toBe(true)
  }, 60_000)

  it('parses enemy 易伤 into its own zone without duplicating a self stat', () => {
    const anise = character('101003')
    const aniseBefore = characterStats(anise, 0, 100, 'max')
    const aniseGrade1 = characterStats(anise, 1, 100, 'max')
    expect(aniseGrade1[IDX['52']] - aniseBefore[IDX['52']]).toBeCloseTo(12, 4)

    const franta = character('111001')
    const frantaBefore = characterStats(franta, 3, 100, 'max')
    const frantaGrade4 = characterStats(franta, 4, 100, 'max')
    expect(frantaGrade4[IDX['21']] - frantaBefore[IDX['21']]).toBeCloseTo(0, 5)
    expect(frantaGrade4[EXTRA.vuln] - frantaBefore[EXTRA.vuln]).toBeCloseTo(15, 5)
    const frantaFinal = finalStats(frantaGrade4)
    expect(frantaFinal.damageBonus).toBeCloseTo(0, 5)
    expect(frantaFinal.vulnerability).toBeCloseTo(0.15, 5)
  })
})

describe('optimizer', () => {
  it('restricts candidates to loadouts activating a four-piece set when forced', () => {
    const result = optimize(dataset, {
      characterId: '101003',
      grade: 0,
      soulId: '10149',
      level: 100,
      mode: 'max',
      forceFourPiece: true,
    })
    expect(result.candidates.length).toBeGreaterThan(0)
    for (const candidate of [...result.candidates, ...result.top, ...result.diverse]) {
      expect(candidate.setBonuses.some((entry) => entry.pieces >= 4)).toBe(true)
    }
    expect(result.diverse.length).toBeGreaterThan(0)
  }, 60_000)

  it('applies forceFourPiece only to the flagged members of a team solve', () => {
    const request = (characterId: string, forceFourPiece: boolean): OptimizeRequest => ({
      characterId,
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
      forceFourPiece,
    })
    const solved = solveTeam(dataset, [
      request('101008', false),
      request('108002', true),
    ])
    expect(solved.solutions.length).toBeGreaterThan(0)
    for (const solution of solved.solutions) {
      const luruka = solution.members.find((member) => member.characterId === '108002')
      expect(luruka?.candidate.setBonuses.some((entry) => entry.pieces >= 4)).toBe(true)
    }
    expect(
      solved.solutions.some((solution) => {
        const pepe = solution.members.find((member) => member.characterId === '101008')
        return !pepe?.candidate.setBonuses.some((entry) => entry.pieces >= 4)
      }),
    ).toBe(true)
    expect(
      solved.members[1].result.candidates.every((candidate) =>
        candidate.setBonuses.some((entry) => entry.pieces >= 4),
      ),
    ).toBe(true)
  }, 60_000)

  it('returns five distinct set signatures for a full run', () => {
    const result = optimize(dataset, {
      characterId: '101003',
      grade: 0,
      soulId: '10149',
      level: 100,
      mode: 'max',
    })
    expect(result.combos).toBeGreaterThan(0)
    expect(result.combos).toBeLessThan(1_440_000)
    expect(result.candidates).toHaveLength(5)
    expect(result.candidates[0].items).toHaveLength(5)
    expect(result.candidates[0].score).toBeGreaterThan(0)
    expect(result.candidates[0].score).toBeGreaterThanOrEqual(result.candidates[1].score)
    expect(result.candidates[0].signature).not.toBe(result.candidates[1].signature)
    for (const candidate of result.candidates) {
      expect(candidate.equippedSets.every((entry) => entry.pieces >= 1)).toBe(true)
      expect(candidate.setBonuses.every((entry) => entry.pieces >= 2)).toBe(true)
      expect(candidate.equippedSets.length).toBeGreaterThanOrEqual(
        candidate.setBonuses.length,
      )
    }
    expect(
      result.candidates.some((candidate) =>
        candidate.equippedSets.some((entry) => entry.pieces === 1),
      ),
    ).toBe(true)
  }, 60_000)

  it('threads the selected grade into 104001 combo details for solo and team solves', () => {
    const solo = optimize(dataset, {
      characterId: '104001',
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
    })
    const soloCombos = solo.candidates[0].combos
    const soloStage3 = soloCombos.find((entry) => entry.id === '104001-normal-3')
    // At rank 12 / Lv100 every active skill is Lv11, not the legacy rankLimit 12.
    expect(soloStage3?.multiplier).toBeCloseTo(1220, 4)
    expect(soloStage3?.gradeBonus).toBeCloseTo(610, 4)
    expect(
      soloCombos.find((entry) => entry.id === '104001-normal-2')?.multiplier,
    ).toBeCloseTo(100, 4)
    const soloBuffs = solo.candidates[0].comboBuffs ?? solo.candidates[0].buffs ?? []
    const stage6Cards = soloBuffs.filter((buff) =>
      buff.comboIds?.includes('104001-normal-3'),
    )
    expect(stage6Cards).toHaveLength(1)
    expect(stage6Cards[0]).toMatchObject({
      label: '普攻第三段伤害倍率',
      value: '100%',
      source: '定弦·第六步：相伴而行',
      kind: 'mult',
      comboIds: ['104001-normal-3'],
    })
    const hero = character('104001')
    const heroStats = characterStats(hero, 6, 100, 'max')
    const stage3 = (hero.combos ?? []).find((entry) => entry.id === '104001-normal-3')!
    const heavy = (hero.combos ?? []).find((entry) => entry.id === '104001-heavy')!
    const stage3Detail = comboDamage(heroStats, hero, 100, stage3, 12, soloBuffs, 100, false, 6)
    expect(
      stage3Detail.buffs.find((buff) => buff.label === '普攻第三段伤害倍率')?.value,
    ).toBe('100%')
    const heavyDetail = comboDamage(heroStats, hero, 100, heavy, 12, soloBuffs, 100, false, 6)
    expect(heavyDetail.buffs.some((buff) => buff.label === '普攻第三段伤害倍率')).toBe(false)

    const request = (characterId: string): OptimizeRequest => ({
      characterId,
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
    })
    const solved = solveTeam(dataset, [request('104001'), request('101003')])
    for (const solution of solved.solutions) {
      const member = solution.members.find((entry) => entry.characterId === '104001')
      const stage3 = member?.candidate.combos.find((entry) => entry.id === '104001-normal-3')
      expect(stage3?.multiplier).toBeCloseTo(1220, 4)
      expect(stage3?.gradeBonus).toBeCloseTo(610, 4)
    }
  }, 60_000)

  it('shows 红宝石 grade 6 强化普攻 bonus only on the enhanced combo', () => {
    const solo = optimize(dataset, {
      characterId: '103002',
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
    })
    const candidate = solo.candidates[0]
    const cards = (candidate.comboBuffs ?? candidate.buffs ?? []).filter((buff) =>
      buff.comboIds?.includes('103002-normal-enhanced'),
    )
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({
      label: '强化普攻伤害倍率',
      value: '15%',
      kind: 'mult',
      comboIds: ['103002-normal-enhanced'],
    })
    expect(
      (candidate.comboBuffs ?? candidate.buffs ?? []).some((buff) =>
        buff.comboIds?.includes('103002-normal'),
      ),
    ).toBe(false)
    const enhanced = candidate.combos.find((entry) => entry.id === '103002-normal-enhanced')
    const normal = candidate.combos.find((entry) => entry.id === '103002-normal')
    expect(enhanced?.gradeBonusLabels).toEqual(['强化普攻伤害倍率'])
    expect(normal?.gradeBonusLabels).toEqual([])
  }, 60_000)

  it('drops off-element equipment but keeps neutral parts', () => {
    const result = optimize(dataset, {
      characterId: '101003',
      grade: 0,
      soulId: null,
      level: 100,
      mode: 'max',
    })
    const allowed = new Set(['火', '木'])
    for (const candidate of [...result.candidates, ...result.diverse]) {
      for (const { item } of candidate.items) {
        for (const main of item.main) {
          const element = ELEMENT_NAMES[main.stat]
          if (element) expect(allowed.has(element)).toBe(true)
        }
      }
    }
    expect(
      result.candidates.some((candidate) =>
        candidate.items.some(({ item }) =>
          item.main.every((main) => !ELEMENT_NAMES[main.stat]),
        ),
      ),
    ).toBe(true)
    expect(
      new Set(
        result.diverse.flatMap((candidate) =>
          candidate.setBonuses
            .filter((bonus) => bonus.pieces >= 4)
            .map((bonus) => bonus.setId),
        ),
      ).size,
    ).toBeGreaterThan(0)
  }, 60_000)

  it('keeps every eligible four-piece set in the team candidate pool', () => {
    const ids = ['红宝石', '姬瑟贝露', '璐璐卡'].map(
      (name) => dataset.characters.find((entry) => entry.name === name)!.id,
    )
    const solved = solveTeam(
      dataset,
      ids.map((id) => ({
        characterId: id,
        grade: 6,
        soulId: null,
        level: 100,
        mode: 'max' as const,
      })),
    )
    const set = dataset.sets.find((entry) => entry.name === '愈伤的慈悲')!
    const hasFourPiece = (candidate: Candidate) =>
      candidate.setBonuses.some((bonus) => bonus.setId === set.id && bonus.pieces >= 4)
    expect(solved.members[2].result.diverse.some(hasFourPiece)).toBe(true)
    expect(
      solved.solutions.some((solution) => hasFourPiece(solution.members[2].candidate)),
    ).toBe(true)
  }, 60_000)

  it('applies support buffs to both damage dealers and the support', () => {
    const pepe = character('101008')
    const hanYouyou = character('101003')
    const pepeRaw = characterStats(pepe, 6, 100, 'max')
    const hanYouyouRaw = characterStats(hanYouyou, 6, 100, 'max')
    const fake = (raw: Float64Array): Candidate =>
      ({ rawStats: Array.from(raw), score: 0 } as Candidate)
    const request = (id: string): OptimizeRequest => ({
      characterId: id,
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
    })
    const solo =
      scoreFast(pepeRaw, pepe, 100) + scoreFast(hanYouyouRaw, hanYouyou, 100)
    const team = teamDamage(
      [
        { request: request(pepe.id), character: pepe, candidate: fake(pepeRaw) },
        { request: request(hanYouyou.id), character: hanYouyou, candidate: fake(hanYouyouRaw) },
      ],
      dataset,
    )
    expect(team).toBeGreaterThan(solo)
    expect(team / solo).toBeLessThan(1.5)
  })

  it('uses the highest member level as the shared target', () => {
    const pepe = character('101008')
    const hanYouyou = character('101003')
    const pepeRaw = characterStats(pepe, 6, 100, 'max')
    const hanYouyouRaw = characterStats(hanYouyou, 6, 100, 'max')
    const fake = (raw: Float64Array): Candidate =>
      ({ rawStats: Array.from(raw), score: 0 } as Candidate)
    const request = (
      id: string,
      level: number,
      targetLevel?: number,
    ): OptimizeRequest => ({
      characterId: id,
      grade: 6,
      soulId: null,
      level,
      targetLevel,
      mode: 'max',
    })
    const mixed = teamDamage(
      [
        { request: request(pepe.id, 60), character: pepe, candidate: fake(pepeRaw) },
        { request: request(hanYouyou.id, 100), character: hanYouyou, candidate: fake(hanYouyouRaw) },
      ],
      dataset,
    )
    const explicitShared = teamDamage(
      [
        { request: request(pepe.id, 60, 100), character: pepe, candidate: fake(pepeRaw) },
        {
          request: request(hanYouyou.id, 100, 100),
          character: hanYouyou,
          candidate: fake(hanYouyouRaw),
        },
      ],
      dataset,
    )
    const allHigh = teamDamage(
      [
        { request: request(pepe.id, 100), character: pepe, candidate: fake(pepeRaw) },
        { request: request(hanYouyou.id, 100), character: hanYouyou, candidate: fake(hanYouyouRaw) },
      ],
      dataset,
    )
    expect(mixed).toBeCloseTo(explicitShared, 6)
    expect(mixed).toBeLessThan(allHigh)
  })

  it('does not stack the same party set from multiple members', () => {
    const pepe = character('101008')
    const hanYouyou = character('101003')
    const pepeRaw = characterStats(pepe, 6, 100, 'max')
    const hanYouyouRaw = characterStats(hanYouyou, 6, 100, 'max')
    const request = (id: string): OptimizeRequest => ({
      characterId: id,
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
    })
    const setFour = [{ setId: '11', name: '行旅磨锋', pieces: 4 }]
    const fake = (raw: Float64Array, sets: typeof setFour): Candidate =>
      ({ rawStats: Array.from(raw), equippedSets: sets, score: 0 } as Candidate)
    const noSet = teamDamage(
      [
        { request: request(pepe.id), character: pepe, candidate: fake(pepeRaw, []) },
        { request: request(hanYouyou.id), character: hanYouyou, candidate: fake(hanYouyouRaw, []) },
      ],
      dataset,
    )
    const oneSet = teamDamage(
      [
        { request: request(pepe.id), character: pepe, candidate: fake(pepeRaw, setFour) },
        { request: request(hanYouyou.id), character: hanYouyou, candidate: fake(hanYouyouRaw, []) },
      ],
      dataset,
    )
    expect(oneSet).toBeGreaterThan(noSet)
    const twoSets = teamDamage(
      [
        { request: request(pepe.id), character: pepe, candidate: fake(pepeRaw, setFour) },
        { request: request(hanYouyou.id), character: hanYouyou, candidate: fake(hanYouyouRaw, setFour) },
      ],
      dataset,
    )
    expect(twoSets).toBeCloseTo(oneSet, 8)
  })

  it('keeps all-element set bonuses in the all-element accumulator', () => {
    const pepe = character('101008')
    const stats = finalStats(characterStats(pepe, 6, 100, 'max'))
    const ops = supportOps(dataset, pepe, stats, {
      grade: 6,
      sets: [{ setId: '11', pieces: 4 }],
    })
    const allElement = ops.find((op) => op.index === ALL_ELEMENT_INDEX)
    expect(allElement?.delta).toBe(25)
    expect(
      ops.filter((op) => op.index === ALL_ELEMENT_INDEX),
    ).toHaveLength(1)
  })

  it('applies all-element bonuses to 无 attribute damage', () => {
    const star = character('199001')
    const stats = characterStats(star, 0, 100, 'max')
    const final = finalStats(stats)
    expect(final.allElement).toBeCloseTo(0.1, 5)
    expect(final.elements['无']).toBeCloseTo(0.1, 5)

    const combo = star.combos?.find((entry) => entry.category === '普攻')
    expect(combo?.elements).toEqual([['无', 1]])
    const result = comboDamage(stats, star, 100, combo!, 12)
    expect(result.elements[0].element).toBe('无')
    expect(result.elements[0].elementFactor).toBeCloseTo(1.1, 5)

    const stable = finalStats(characterStats(star, 0, 100, 'stable'))
    expect(stable.elements['无'] ?? 0).toBeCloseTo(0, 5)
  })

  it('lists soul/set team effects and evaluates explicit thresholds', () => {
    const luruka = character('108002')
    const stats = finalStats(characterStats(luruka, 6, 100, 'max'))
    const views = providedBuffViews(dataset, luruka, stats, {
      soulId: '10011',
      soulStar: 0,
      sets: [{ setId: '11', pieces: 4 }],
    })
    const soulView = views.find((view) => view.source.includes('灵子·'))
    expect(soulView).toBeDefined()
    expect(soulView?.source).toContain('璐璐卡')
    expect(views.some((view) => view.source.includes('套装·'))).toBe(true)
    const fourPiece = views.find((view) => view.source.includes('4件'))
    expect(fourPiece?.permanent).toBe(true)

    expect(views.some((view) => view.label === '暴击率')).toBe(true)
    expect(views.find((view) => view.label === '暴击率')?.maxValue).toBe('40%')
    expect(views.find((view) => view.label === '暴击伤害')?.value).toBe('30%')
    expect(views.find((view) => view.label === '暴击伤害')?.maxValue).toBe('30%')
    const grade6Views = providedBuffViews(dataset, luruka, stats, {
      grade: 6,
      soulId: '10011',
      soulStar: 0,
      sets: [{ setId: '11', pieces: 4 }],
    })
    expect(grade6Views.find((view) => view.label === '暴击伤害')?.value).toBe('60%')
    expect(grade6Views.find((view) => view.label === '暴击伤害')?.maxValue).toBe('60%')

    const rows = supportThresholds('108002', stats)
    expect(rows).toHaveLength(2)
    expect(rows[0].current).toBeGreaterThan(0)
    expect(rows[0].detail).toContain('1600')
    // 智慧之灵总上限 20%：基础 10%，生命只补额外 10%。
    expect(rows[0].cap).toBe(10)
    expect(rows[0].bonus).toBeLessThanOrEqual(10)
    // 星携技治疗总上限 30%：基础 15%，生命只补额外 15%。
    expect(rows[1].cap).toBe(15)
    expect(rows[1].bonus).toBeLessThanOrEqual(15)
  })

  it('folds all-element team buffs and keeps the owner in the source', () => {
    const star = character('199001')
    const stats = finalStats(characterStats(star, 6, 100, 'max'))
    const views = providedBuffViews(dataset, star, stats, { grade: 6 })
    const all = views.filter((view) => view.label === '全属性伤害增幅')
    expect(all).toHaveLength(1)
    expect(all[0].value).toBe('15%')
    expect(all[0].source).toContain('星临者')
    expect(all[0].source).toContain('定弦6')
    expect(all[0].source).toContain('星序微明')
    const ops = supportOps(dataset, star, stats, { grade: 6 })
    expect(ops.some((op) => op.index === IDX['51'] && op.delta === 15)).toBe(true)

    const vuln = views.filter((view) => view.label === '全属性易伤')
    expect(vuln).toHaveLength(1)
    expect(vuln[0].value).toBe('20%')

    const starLow = providedBuffViews(dataset, star, stats, { grade: 0 })
    expect(starLow.some((view) => view.label === '全属性伤害增幅')).toBe(false)
    expect(
      starLow.find((view) => view.label === '全属性易伤')?.value,
    ).toBe('10%')

    const lanz = character('101014')
    const lanzStats = finalStats(characterStats(lanz, 6, 100, 'max'))
    const lanzViews = providedBuffViews(dataset, lanz, lanzStats, {
      grade: 6,
    })
    expect(
      lanzViews.find((view) => view.label === '超限会心率')?.source,
    ).toContain('百毒不侵')
    const lanzLow = providedBuffViews(dataset, lanz, lanzStats, { grade: 0 })
    expect(lanzLow.some((view) => view.label === '超限会心率')).toBe(false)

    const star4 = providedBuffViews(dataset, star, stats, { grade: 4 })
    expect(
      star4.find((view) => view.label === '防御穿透')?.value,
    ).toBe('15%')

    const luruka = character('108002')
    const lurukaStats = finalStats(characterStats(luruka, 6, 100, 'max'))
    const luruka0 = providedBuffViews(dataset, luruka, lurukaStats, { grade: 0 })
    expect(luruka0.some((view) => view.source.includes('祖灵啊'))).toBe(false)
    expect(
      luruka0.find((view) => view.label === '敌方防御降低')?.source,
    ).toContain('流水之灵')
    const luruka1 = providedBuffViews(dataset, luruka, lurukaStats, { grade: 1 })
    const lurukaCrit = luruka1.find((view) => view.source.includes('祖灵啊'))
    expect(lurukaCrit?.value).toBe('20%')
    expect(lurukaCrit?.permanent).toBeFalsy()
    const luruka6 = providedBuffViews(dataset, luruka, lurukaStats, { grade: 6 })
    const lurukaDef = luruka6.find((view) => view.label === '敌方防御降低')
    expect(lurukaDef?.value).toBe('20%')
    expect(lurukaDef?.source).toContain('直到一切安宁')
    expect(lurukaDef?.permanent).toBeFalsy()
  })

  it('uses Lv11 skill values for hand-written support buffs', () => {
    const views = (id: string, grade = 0) => {
      const hero = character(id)
      return providedBuffViews(
        dataset,
        hero,
        finalStats(characterStats(hero, grade, 100, 'max')),
        { grade },
      )
    }
    for (const id of ['199001', '199002']) {
      const attack = views(id).find((view) => view.source.includes('星辉之环'))
      expect(attack?.value).toBe('10%')
    }
    expect(
      views('101014').find((view) => view.source.includes('深窟幽兰'))?.value,
    ).toBe('30%')
    const luruka = character('108002')
    const lurukaStats = finalStats(characterStats(luruka, 0, 100, 'max'))
    const lurukaCrit = views('108002').find((view) => view.label === '暴击率')
    const expectedCrit = 10 + Math.min(10, Math.floor(lurukaStats.hp / 1600)) + 20
    expect(lurukaCrit?.value).toBe(`${expectedCrit}%`)
    expect(lurukaCrit?.maxValue).toBe('40%')
    expect(
      views('107002').find((view) => view.source.includes('荆棘'))?.value,
    ).toBe('20%')
  })

  it('applies 米砂 荆棘 as real defense reduction against target defense', () => {
    const mi = character('107002')
    const build = (grade: number, level = 100) => {
      const raw = characterStats(mi, grade, level, 'max')
      const final = finalStats(raw)
      return {
        raw,
        ops: supportOps(dataset, mi, final, { grade }),
        views: providedBuffViews(dataset, mi, final, { grade }),
      }
    }
    const g0 = build(0)
    const thorns0 = g0.ops.find((op) => op.source?.includes('荆棘'))
    expect(thorns0?.index).toBe(EXTRA.enemyDef)
    expect(thorns0?.delta).toBe(20)
    const g1 = build(1)
    const thorns1 = g1.ops.find((op) => op.source?.includes('荆棘'))
    expect(thorns1?.index).toBe(EXTRA.enemyDef)
    expect(thorns1?.delta).toBe(40)
    expect(g1.ops.some((op) => op.index === EXTRA.vuln)).toBe(false)
    const view = g1.views.find((entry) => entry.source.includes('荆棘'))
    expect(view?.label).toBe('敌方防御降低')
    expect(view?.value).toBe('40%')
    expect(view?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
    expect(view?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
    expect(view?.key).toBeTruthy()

    const raw = g1.raw
    const candidate = { rawStats: Array.from(raw), soulId: null, score: 0 } as Candidate
    const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
      characterId: mi.id,
      grade: 1,
      soulId: null,
      level: 100,
      targetLevel: 100,
      mode: 'max',
      ...extra,
    })
    const damage = (candidateRaw: Candidate, extra: Partial<OptimizeRequest> = {}) =>
      teamDamage([{ request: request(extra), character: mi, candidate: candidateRaw }], dataset)
    const selected = {
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [view!.key!],
    }
    const baseline = damage(candidate, { includeConditionalBuffs: false })
    const reduced = damage(candidate, selected)
    // S = 1000, target DEF = 1000, 40% down -> max(0, 1000*0.6) = 600.
    expect(reduced / baseline).toBeCloseTo((1000 + 1000) / (1000 + 600), 8)

    const candidate0 = { rawStats: Array.from(g0.raw), soulId: null, score: 0 } as Candidate
    const baseline0 = damage(candidate0, { grade: 0, includeConditionalBuffs: false })
    const reduced0 = damage(candidate0, {
      grade: 0,
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [g0.views.find((entry) => entry.source.includes('荆棘'))!.key!],
    })
    expect(reduced0 / baseline0).toBeCloseTo((1000 + 1000) / (1000 + 800), 8)

    const low = build(1, 90)
    const candidate90 = { rawStats: Array.from(low.raw), soulId: null, score: 0 } as Candidate
    const baseline90 = damage(candidate90, {
      level: 90,
      targetLevel: 100,
      includeConditionalBuffs: false,
    })
    const reduced90 = damage(candidate90, {
      level: 90,
      targetLevel: 100,
      ...selected,
    })
    // S = targetDefense(90) = 950, target DEF = targetDefense(100) = 1000.
    expect(reduced90 / baseline90).toBeCloseTo(
      (targetDefense(90) + targetDefense(100)) /
        (targetDefense(90) + targetDefense(100) * 0.6),
      8,
    )
  })

  it('does not double-count grade-sourced defense reductions on their owner', () => {
    const cases = [
      { id: '101014', source: '魂安身宁', delta: 12 },
      { id: '108002', source: '直到一切安宁', delta: 20 },
    ]
    const noSelection = {
      includeConditionalBuffs: false,
    } as const
    const policy = { include: false, fullCoverage: new Set<string>() }
    for (const entry of cases) {
      const hero = character(entry.id)
      const raw = characterStats(hero, 6, 100, 'max', 12, false, policy)
      // The grade effect in the data set is already part of the owner's raw.
      expect(raw[EXTRA.enemyDef]).toBeCloseTo(entry.delta, 6)
      const views = providedBuffViews(dataset, hero, finalStats(raw), { grade: 6 })
      const defView = views.find(
        (view) =>
          view.label === '敌方防御降低' && view.source.includes(entry.source),
      )
      expect(defView?.value).toBe(`${entry.delta}%`)
      expect(defView?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
      expect(defView?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
      expect(defView?.key).toBeTruthy()

      const candidate = { rawStats: Array.from(raw), soulId: null, score: 0 } as Candidate
      const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
        characterId: hero.id,
        grade: 6,
        soulId: null,
        level: 100,
        mode: 'max',
        ...extra,
      })
      const own = (extra: Partial<OptimizeRequest>) =>
        teamDamage(
          [{ request: request(extra), character: hero, candidate }],
          dataset,
        )
      const ownBaseline = own(noSelection)
      const ownSelected = own({
        includeConditionalBuffs: true,
        fullCoverageBuffKeys: [defView!.key!],
      })
      // selfApplied: the owner already has the full reduction from raw and must
      // not receive the profile copy a second time when it is selected.
      expect(ownSelected).toBeCloseTo(ownBaseline, 6)

      const ally = character('101008')
      const allyRaw = characterStats(ally, 0, 100, 'max', 12, false, policy)
      expect(allyRaw[EXTRA.enemyDef]).toBeCloseTo(0, 6)
      const pair = (extra: Partial<OptimizeRequest>) =>
        teamDamage(
          [
            { request: request(extra), character: hero, candidate },
            {
              request: {
                characterId: ally.id,
                grade: 0,
                soulId: null,
                level: 100,
                mode: 'max',
                ...extra,
              },
              character: ally,
              candidate: {
                rawStats: Array.from(allyRaw),
                soulId: null,
                score: 0,
              } as Candidate,
            },
          ],
          dataset,
        )
      const pairBaseline = pair(noSelection)
      const pairSelected = pair({
        includeConditionalBuffs: true,
        fullCoverageBuffKeys: [defView!.key!],
      })
      expect(pairSelected).toBeGreaterThan(pairBaseline)
    }
  })

  it('does not apply conditional defense reductions in stable mode', () => {
    const policy = { include: false, fullCoverage: new Set<string>() }
    for (const entry of [
      { id: '101014', source: '魂安身宁' },
      { id: '108002', source: '直到一切安宁' },
    ]) {
      const hero = character(entry.id)
      const raw = characterStats(hero, 6, 100, 'stable', 12, false, policy)
      expect(raw[EXTRA.enemyDef]).toBe(0)
      const views = providedBuffViews(dataset, hero, finalStats(raw), { grade: 6 })
      const key = views.find(
        (view) => view.label === '敌方防御降低' && view.source.includes(entry.source),
      )?.key
      expect(key).toBeTruthy()

      const ally = character('101008')
      const allyRaw = characterStats(ally, 0, 100, 'stable', 12, false, policy)
      const pair = (extra: Partial<OptimizeRequest>) =>
        teamDamage(
          [
            {
              request: {
                characterId: hero.id,
                grade: 6,
                soulId: null,
                level: 100,
                mode: 'stable',
                ...extra,
              },
              character: hero,
              candidate: { rawStats: Array.from(raw), soulId: null, score: 0 } as Candidate,
            },
            {
              request: {
                characterId: ally.id,
                grade: 0,
                soulId: null,
                level: 100,
                mode: 'stable',
              },
              character: ally,
              candidate: {
                rawStats: Array.from(allyRaw),
                soulId: null,
                score: 0,
              } as Candidate,
            },
          ],
          dataset,
        )
      const excluded = pair({ includeConditionalBuffs: false })
      const selected = pair({
        includeConditionalBuffs: true,
        fullCoverageBuffKeys: [key!],
      })
      // "仅常驻" never counts yellow-tagged conditions, including profile ops
      // on teammates; the switch only takes effect in max mode.
      expect(selected).toBeCloseTo(excluded, 6)
    }
  })

  it('materializes selfApplied defense reductions once for owner and teammate', () => {
    const hero = character('101014')
    const raw = characterStats(hero, 6, 100, 'max')
    const key = providedBuffViews(dataset, hero, finalStats(raw), { grade: 6 }).find(
      (view) => view.label === '敌方防御降低' && view.source.includes('魂安身宁'),
    )?.key
    expect(key).toBeTruthy()
    const solved = solveTeam(dataset, [
      {
        characterId: hero.id,
        grade: 6,
        soulId: null,
        level: 100,
        mode: 'max',
        includeConditionalBuffs: true,
        fullCoverageBuffKeys: [key!],
      },
      {
        characterId: '101008',
        grade: 0,
        soulId: null,
        level: 100,
        mode: 'max',
        includeConditionalBuffs: false,
      },
    ])
    const owner = solved.solutions[0].members.find(
      (member) => member.characterId === '101014',
    )!
    const ally = solved.solutions[0].members.find(
      (member) => member.characterId === '101008',
    )!
    expect(owner.candidate.rawStats?.[EXTRA.enemyDef]).toBeCloseTo(12, 6)
    expect(owner.candidate.baseRawStats?.[EXTRA.enemyDef]).toBeCloseTo(12, 6)
    expect(ally.candidate.rawStats?.[EXTRA.enemyDef]).toBeCloseTo(12, 6)
    expect(ally.candidate.baseRawStats?.[EXTRA.enemyDef] ?? 0).toBeCloseTo(0, 6)
    expect(
      ally.teamBuffs.some(
        (view) => view.source.includes('魂安身宁') && view.label === '敌方防御降低',
      ),
    ).toBe(true)
  }, 60_000)

  it('adds 佩佩 定弦1 抱竹吐纳 as selectable defense and self attack', () => {
    const pepe = character('101008')
    const raw = characterStats(pepe, 1, 100, 'max')
    // The data-set grade effect is an onHit effect and is not part of raw.
    expect(raw[EXTRA.enemyDef]).toBe(0)
    const views = providedBuffViews(dataset, pepe, finalStats(raw), { grade: 1 })
    const view = views.find(
      (entry) =>
        entry.label === '敌方防御降低' && entry.source.includes('抱竹吐纳'),
    )
    expect(view?.label).toBe('敌方防御降低')
    expect(view?.value).toBe('20%')
    expect(view?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
    expect(view?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
    expect(view?.key).toBeTruthy()
    const attackView = views.find(
      (entry) => entry.label === '攻击%' && entry.source.includes('抱竹吐纳'),
    )
    expect(attackView?.value).toBe('20%')
    expect(attackView?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
    expect(attackView?.tags?.some((tag) => tag.kind === 'target')).toBe(false)
    expect(attackView?.key).toBeTruthy()
    expect(attackView?.key).not.toBe(view?.key)
    expect(
      providedBuffViews(dataset, pepe, finalStats(raw), { grade: 0 }).some(
        (entry) => entry.source.includes('抱竹吐纳'),
      ),
    ).toBe(false)

    const candidate = { rawStats: Array.from(raw), soulId: null, score: 0 } as Candidate
    const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
      characterId: pepe.id,
      grade: 1,
      soulId: null,
      level: 100,
      targetLevel: 100,
      mode: 'max',
      ...extra,
    })
    const damage = (extra: Partial<OptimizeRequest>) =>
      teamDamage([{ request: request(extra), character: pepe, candidate }], dataset)
    const baseline = damage({ includeConditionalBuffs: false })
    const selected = damage({
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [view!.key!],
    })
    const scale = targetDefense(100)
    const targetDef = targetDefense(100)
    const flatPen = Math.max(0, raw[IDX['107']])
    const pen = Math.max(0, raw[IDX['29']] / 100)
    const defenseFactor = (multiplier: number) => {
      const effective = Math.max(0, targetDef * multiplier - flatPen) * (1 - pen)
      return scale / (scale + effective)
    }
    expect(selected / baseline).toBeCloseTo(
      defenseFactor(0.8) / defenseFactor(1),
      8,
    )

    // 自身攻击只作用于佩佩：两人队里选择攻击项的团队增伤必须等于
    // 佩佩单人的增伤，不能把 +20% 攻击传播给队友。
    const ally = character('104001')
    const allyRaw = characterStats(ally, 0, 100, 'max')
    const allyCandidate = {
      rawStats: Array.from(allyRaw),
      soulId: null,
      score: 0,
    } as Candidate
    const pairDamage = (extra: Partial<OptimizeRequest>) =>
      teamDamage(
        [
          { request: request(extra), character: pepe, candidate },
          {
            request: {
              characterId: ally.id,
              grade: 0,
              soulId: null,
              level: 100,
              targetLevel: 100,
              mode: 'max',
              ...extra,
            },
            character: ally,
            candidate: allyCandidate,
          },
        ],
        dataset,
      )
    const attackOnly = {
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [attackView!.key!],
    }
    const soloBaseline = damage({ includeConditionalBuffs: false })
    const soloAttack = damage(attackOnly)
    const pairBaseline = pairDamage({ includeConditionalBuffs: false })
    const pairAttack = pairDamage(attackOnly)
    expect(soloAttack).toBeGreaterThan(soloBaseline)
    expect(pairAttack - pairBaseline).toBeCloseTo(
      soloAttack - soloBaseline,
      4,
    )
  })

  it('models 璐璐卡 流水之灵 as a selectable heavy-attack defense reduction', () => {
    const luruka = character('108002')
    for (const grade of [0, 5]) {
      const raw = characterStats(luruka, grade, 100, 'max')
      expect(raw[EXTRA.enemyDef]).toBe(0)
      const views = providedBuffViews(dataset, luruka, finalStats(raw), { grade })
      const view = views.find((entry) => entry.source.includes('流水之灵'))
      expect(view?.label).toBe('敌方防御降低')
      expect(view?.value).toBe('20%')
      expect(view?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
      expect(view?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
      expect(view?.key).toBeTruthy()

      const candidate = { rawStats: Array.from(raw), soulId: null, score: 0 } as Candidate
      const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
        characterId: luruka.id,
        grade,
        soulId: null,
        level: 100,
        targetLevel: 100,
        mode: 'max',
        ...extra,
      })
      const damage = (extra: Partial<OptimizeRequest>) =>
        teamDamage([{ request: request(extra), character: luruka, candidate }], dataset)
      const baseline = damage({ includeConditionalBuffs: false })
      const selected = damage({
        includeConditionalBuffs: true,
        fullCoverageBuffKeys: [view!.key!],
      })
      expect(selected / baseline).toBeCloseTo(
        (targetDefense(100) + targetDefense(100)) /
          (targetDefense(100) + targetDefense(100) * 0.8),
        8,
      )
    }

    // 定弦6 的勇气之灵使用独立召唤物 310963 的减防元素 310963008；流水之灵
    // 的 TBuff 108002239 注入 108002235。两者 elementConfigId 不同、
    // mutuallyExclusiveId 均为 0，客户端不会互相 Cover，Percent 减防直接累加。
    const raw6 = characterStats(luruka, 6, 100, 'max')
    expect(raw6[EXTRA.enemyDef]).toBeCloseTo(20, 6)
    const views6 = providedBuffViews(dataset, luruka, finalStats(raw6), { grade: 6 })
    const waterView6 = views6.find((entry) => entry.source.includes('流水之灵'))
    expect(waterView6?.value).toBe('20%')
    expect(waterView6?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
    expect(waterView6?.tags?.some((tag) => tag.kind === 'target')).toBe(true)
    expect(waterView6?.key).toBeTruthy()
    const g6View = views6.find(
      (entry) =>
        entry.label === '敌方防御降低' && entry.source.includes('直到一切安宁'),
    )
    expect(g6View?.value).toBe('20%')
    expect(g6View?.key).toBeTruthy()
    const candidate6 = { rawStats: Array.from(raw6), soulId: null, score: 0 } as Candidate
    const request6 = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
      characterId: luruka.id,
      grade: 6,
      soulId: null,
      level: 100,
      targetLevel: 100,
      mode: 'max',
      ...extra,
    })
    const damage6 = (extra: Partial<OptimizeRequest>) =>
      teamDamage([{ request: request6(extra), character: luruka, candidate: candidate6 }], dataset)
    const baseline6 = damage6({ includeConditionalBuffs: false })
    const selected6 = damage6({
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [g6View!.key!],
    })
    expect(selected6).toBeCloseTo(baseline6, 6)
    const selectedWater6 = damage6({
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [waterView6!.key!],
    })
    expect(selectedWater6 / baseline6).toBeCloseTo(
      (targetDefense(100) + targetDefense(100) * 0.8) /
        (targetDefense(100) + targetDefense(100) * 0.6),
      8,
    )
  })

  it('shows grade-bonus buff cards at the selected skill level', () => {
    const shalle = character('109002')
    const maxBuffs = characterIntrinsicBuffs(
      dataset,
      shalle,
      null,
      1,
      0,
      'max',
      false,
      skillLevelsAtRank(shalle, 100, 12),
    )
    expect(
      maxBuffs.find((buff) => buff.label === '重击第二型追加连击')?.value,
    ).toBe('400%')
    const lowBuffs = characterIntrinsicBuffs(
      dataset,
      shalle,
      null,
      1,
      0,
      'max',
      false,
      skillLevelsAtRank(shalle, 100, 0),
    )
    expect(
      lowBuffs.find((buff) => buff.label === '重击第二型追加连击')?.value,
    ).toBe('200%')
  })

  it('normalizes damage-component shares within the character own total', () => {
    const component = (damage: number) => ({ damage }) as DamageComponentResult
    expect(componentShares([])).toEqual([])
    expect(componentShares([component(0), component(0)])).toEqual([0, 0])
    const shares = componentShares([component(60), component(40)])
    expect(shares[0]).toBeCloseTo(0.6, 12)
    expect(shares[1]).toBeCloseTo(0.4, 12)
  })

  it(
    'recomputes each alternative result from its own raw stats',
    () => {
      const request = (id: string): OptimizeRequest => ({
        characterId: id,
        grade: 6,
        soulId: null,
        level: 100,
        mode: 'max',
      })
      const solved = solveTeam(dataset, [request('101008'), request('108002')])
      const luruka = solved.members[1]
      const split = luruka.result.candidates.find((candidate) => {
        const mains = candidate.items.flatMap(({ item }) => item.main)
        const water = mains.filter(
          (main) => main.stat === '57' && main.value === 3600,
        ).length
        const ice = mains.filter(
          (main) => main.stat === '56' && main.value === 3600,
        ).length
        return water === 2 && ice === 1
      })
      expect(split).toBeDefined()
      expect(split?.stats.elements['水']).toBeCloseTo(0.72, 3)
      expect(split?.stats.elements['冰']).toBeCloseTo(0.36, 3)
      expect(solved.solutions).toHaveLength(5)
      expect(solved.solutions[0].damage).toBeGreaterThanOrEqual(
        solved.solutions[1].damage,
      )
      for (const solution of solved.solutions) {
        expect(solution.members).toHaveLength(2)
        expect(solution.members[0].candidate.teamScore).toBeCloseTo(solution.damage, 0)
        for (const member of solution.members) {
          const total = member.candidate.components.reduce(
            (sum, component) => sum + component.damage,
            0,
          )
          expect(total).toBeCloseTo(member.buffedDamage, 3)
          expect(
            componentShares(member.candidate.components).reduce(
              (sum, share) => sum + share,
              0,
            ),
          ).toBeCloseTo(1, 8)
          expect(total).toBeLessThan(member.candidate.teamScore ?? Infinity)
        }
        const pepeCandidate = solution.members[0].candidate
        expect(pepeCandidate.baseRawStats?.length).toBe(pepeCandidate.rawStats?.length)
        const zoneRows = multiplierZoneRows(
          character('101008'),
          pepeCandidate.baseRawStats!,
          pepeCandidate.rawStats!,
        )
        expect(zoneRows.some((row) => row.team > 0)).toBe(true)
      }
    },
    60_000,
  )
})

describe('buff tags', () => {
  const cooldowns = { cooldowns: { 星鸣技: 20, 星携技: 24 } } as unknown as Character
  const effect = (text: string, patch: Partial<Effect> = {}): Effect => ({
    kind: 'stat',
    stat: '1001',
    value: 10,
    condition: 'self',
    stacks: 1,
    triggered: true,
    text,
    ...patch,
  })
  const labels = (text: string, patch: Partial<Effect> = {}) =>
    classifyEffectTags(effect(text, patch), cooldowns).map((tag) => tag.label)
  const labelsFor = (text: string, character: Character, patch: Partial<Effect> = {}) =>
    classifyEffectTags(effect(text, patch), character).map((tag) => tag.label)

  it('marks battle-end effects as sustainable', () => {
    expect(labels('防御穿透提高0.6%，持续至战斗结束')).toContain('可永续')
  })

  it('marks unconditional static effects as always-on', () => {
    expect(labels('全队攻击力提高10%', { triggered: false })).toEqual(['常驻'])
  })

  it('keeps mark conditions out of the sustainable bucket', () => {
    expect(labels('拥有2枚及以上水印记时，重击暴击率提高10%')).toEqual(['条件'])
  })

  it('treats long stacking windows as sustainable', () => {
    expect(
      labels('每次造成伤害，攻击力提高1.2%，持续15秒，可叠加10层', { stacks: 10 }),
    ).toEqual(['可永续'])
  })

  it('uses coverage or short-trigger labels against skill cooldown', () => {
    expect(labels('施放星鸣技后，攻击力提高10%，持续10秒')).toEqual([
      '短时触发（10s）',
    ])
    expect(labels('施放星鸣技后，攻击力提高10%，持续12秒')).toEqual(['60%覆盖'])
    expect(labels('施放星鸣技后，攻击力提高10%，持续24秒')).toEqual(['可永续'])
  })

  it('gives stacking windows the permanent default before condition', () => {
    expect(
      labels('每次造成伤害后，攻击力提高2.8%，持续12秒，可叠加5层', { stacks: 5 }),
    ).toEqual(['可永续'])
  })

  it('gives heavy-attack and guard triggers a conditional tag', () => {
    expect(labels('施放重击命中后，暴击率提高10%，持续10秒')).toEqual(['条件'])
    expect(labels('精准防御后，攻击力提高10%，持续15秒')).toEqual(['条件'])
    expect(labels('完美招架后，攻击力提高10%，持续15秒')).toEqual(['条件'])
    expect(
      labels('拥有2枚雷印记时，每次重击命中敌方，雷伤提高2.8%，持续12秒，可叠加5层', {
        stacks: 5,
      }),
    ).toEqual(['条件'])
  })

  it('uses star-skill only when it is the sole trigger', () => {
    const hanYouyou = character('101003')
    const hanYouyouG6 = hanYouyou.grades
      .find((grade) => grade.grade === 6)
      ?.effects?.find((item) => item.text?.includes('星决技命中'))
    expect(hanYouyouG6).toBeDefined()
    expect(
      classifyEffectTags(hanYouyouG6!, hanYouyou).map((tag) => [tag.kind, tag.label]),
    ).toEqual([['star-skill', '星决（24s）']])
    expect(labels('施放星决技后，全队攻击力提高10%，持续12秒')).toEqual(['星决（12s）'])

    const abi = character('107003')
    const abiG6 = abi.grades
      .find((grade) => grade.grade === 6)
      ?.effects?.find((item) => item.text?.includes('施放重击或星决技'))
    expect(abiG6).toBeDefined()
    // Multi-trigger buffs do not get the star tag: other trigger rules win.
    expect(classifyEffectTags(abiG6!, abi).map((tag) => tag.label)).toEqual(['条件'])

    const metsa = character('107002')
    const metsaG6 = metsa.grades.find((grade) => grade.grade === 6)?.effects?.[0]
    expect(metsaG6).toBeDefined()
    expect(classifyEffectTags(metsaG6!, metsa).map((tag) => tag.label)).toEqual(['可永续'])

    const tang = character('199008')
    const tangPassive = tang.passives
      .find((passive) => passive.title.includes('喵呜斗志'))
      ?.effects?.[0]
    expect(tangPassive).toBeDefined()
    expect(classifyEffectTags(tangPassive!, tang).map((tag) => tag.label)).toEqual(['可永续'])

    const yushu = character('101010')
    const yushuPassive = yushu.passives
      .find((passive) => passive.title.includes('玉未央'))
      ?.effects?.[0]
    expect(yushuPassive).toBeDefined()
    expect(classifyEffectTags(yushuPassive!, yushu).map((tag) => tag.label)).toEqual(['条件'])

    for (const soulName of ['折纸寄情', '斩尽妖影']) {
      const soulEntry = dataset.souls.find((item) => item.name === soulName)
      expect(soulEntry, soulName).toBeDefined()
      expect(
        classifyEffectTags(soulEntry!.grades[0].effects[0], hanYouyou).map((tag) => tag.label),
      ).toEqual(['条件'])
    }
  })

  it('infers dependency buff uptime from the skill that grants or detonates it', () => {
    const labelsAt = (characterId: string, grade: number, contains: string) => {
      const owner = character(characterId)
      const gradeData = owner.grades.find((item) => item.grade === grade)
      const found = gradeData?.effects?.find((item) => item.text?.includes(contains))
      expect(found, `${characterId} G${grade} ${contains}`).toBeDefined()
      return classifyEffectTags(found!, owner).map((tag) => tag.label)
    }
    expect(labelsAt('109002', 2, '获得「勇毅」')).toEqual(['94%覆盖'])
    expect(labelsAt('107001', 2, '获得「风息」')).toEqual(['63%覆盖'])
    expect(labelsAt('108001', 2, '获得「炽腾」')).toEqual(['94%覆盖'])
    expect(labelsAt('101003', 1, '被引爆「焰火」')).toEqual(['可永续', '目标减益'])
  })

  it('does not time a standalone leading stat clause', () => {
    expect(
      labels('生命值上限提高100%，攻击命中后使敌方防御降低20%，持续6秒'),
    ).toEqual(['常驻'])
  })

  it('keeps target debuffs as a separate blue tag', () => {
    expect(
      labels('施放星鸣技后使敌方防御力降低20%，持续10秒', { kind: 'enemyDef' }),
    ).toEqual(['短时触发（10s）', '目标减益'])
  })

  it('uses a separate green entrance tag', () => {
    expect(labels('携带者入场时，攻击力提高10%，持续15秒')).toEqual(['入场 (15s)'])
  })

  it('inherits the summoning skill cooldown', () => {
    expect(
      labelsFor(
        '召唤木棺上场时，使全队超限会心率提高15%，持续24秒',
        character('101014'),
      ),
    ).toEqual(['可永续'])
    expect(
      labelsFor(
        '召唤「智慧之灵」时，全队暴击伤害提高20%，持续24秒',
        character('108002'),
      ),
    ).toEqual(['可永续'])
  })

  it('treats reachable elemental or mark triggers as sustainable', () => {
    expect(
      labelsFor(
        '造成超限伤害时，自身超限会心率提高15%，持续15秒',
        character('101010'),
      ),
    ).toEqual(['可永续'])
    expect(
      labelsFor('造成风属性伤害后，风伤提高10%，持续12秒', character('102001')),
    ).toEqual(['可永续'])
    expect(
      labels('造成火属性伤害后，火伤提高10%，持续12秒'),
    ).toEqual([])
  })

  it('keeps break triggers as an independent tag with raw duration labels', () => {
    expect(
      labelsFor(
        '破坏敌方架势槽后，全队攻击力提高15%，持续24秒',
        character('102001'),
      ),
    ).toEqual(['24秒', '失衡'])
    expect(
      classifyEffectTags(
        effect('破坏敌方架势槽后，全队攻击力提高15%，持续24秒'),
        cooldowns,
      ).map((tag) => [tag.kind, tag.label]),
    ).toEqual([
      ['break-long', '24秒'],
      ['break', '失衡'],
    ])
    expect(
      labels('命中失衡目标时，使敌方防御力降低20%，持续10秒', { kind: 'enemyDef' }),
    ).toEqual(['10秒', '失衡', '目标减益'])
    expect(
      classifyEffectTags(
        effect('命中失衡目标时，使敌方防御力降低20%，持续10秒', { kind: 'enemyDef' }),
        cooldowns,
      ).map((tag) => [tag.kind, tag.label]),
    ).toEqual([
      ['break-short', '10秒'],
      ['break', '失衡'],
      ['target', '目标减益'],
    ])
    expect(
      classifyEffectTags(
        effect('命中失衡目标时，使敌方防御力降低20%，持续11秒'),
        cooldowns,
      ).map((tag) => [tag.kind, tag.label]),
    ).toEqual([
      ['break-long', '11秒'],
      ['break', '失衡'],
    ])
  })

  it('shows no tag when the uptime is genuinely unclear', () => {
    expect(
      labelsFor(
        '获得「风息」效果时，超限强度提高150点，持续15秒',
        character('102001'),
      ),
    ).toEqual([])
  })

  it('uses the healer star-skill cooldown for healing-triggered buffs', () => {
    expect(
      labels('携带者进行治疗后，受治疗角色攻击力提高15%，持续30秒', {
        stat: '1001',
        condition: 'onHeal',
      }),
    ).toEqual(['可永续'])
  })
})

describe('conditional buff gating', () => {
  it('excludes yellow-tagged buffs from panel stats unless selected', () => {
    // 姬瑟贝露 G6 has two sole-star-skill yellow buffs: crit rate +8% and
    // crit damage +16%. Her G2 is also yellow (conditional), but affects
    // lightning damage, not the crit stats checked here.
    const ji = character('112001')
    const g6 = ji.grades.find((grade) => grade.grade === 6)?.effects ?? []
    const rate = g6.find((effect) => effect.stat === '7')
    const damage = g6.find((effect) => effect.stat === '8')
    expect(rate && damage).toBeTruthy()
    const rateKey = effectBuffKey(rate!)
    const damageKey = effectBuffKey(damage!)
    const legacy = characterStats(ji, 6, 100, 'max')
    const excluded = characterStats(ji, 6, 100, 'max', 12, false, {
      include: false,
      fullCoverage: new Set(),
    })
    const onlyRate = characterStats(ji, 6, 100, 'max', 12, false, {
      include: true,
      fullCoverage: new Set([rateKey]),
    })
    const both = characterStats(ji, 6, 100, 'max', 12, false, {
      include: true,
      fullCoverage: new Set([rateKey, damageKey]),
    })
    expect(legacy[IDX['7']] - excluded[IDX['7']]).toBeCloseTo(8, 6)
    expect(legacy[IDX['8']] - excluded[IDX['8']]).toBeCloseTo(16, 6)
    expect(onlyRate[IDX['7']]).toBeCloseTo(legacy[IDX['7']], 6)
    expect(onlyRate[IDX['8']]).toBeCloseTo(excluded[IDX['8']], 6)
    expect(both[IDX['7']]).toBeCloseTo(legacy[IDX['7']], 6)
    expect(both[IDX['8']]).toBeCloseTo(legacy[IDX['8']], 6)
  })

  it('gates optimize results, keeps the buffs listed and restores them when selected', () => {
    const mi = character('107002')
    const g6 = mi.grades.find((grade) => grade.grade === 6)?.effects?.[0]
    expect(g6).toBeDefined()
    const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
      characterId: mi.id,
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
      ...extra,
    })
    const legacy = optimize(dataset, request())
    const excluded = optimize(dataset, request({ includeConditionalBuffs: false }))
    expect(excluded.candidates[0].score).toBeLessThan(legacy.candidates[0].score)
    const yellowKeys = [
      ...new Set(
        (legacy.candidates[0].buffs ?? [])
          .filter((buff) => hasDefaultNonFullCoverageTag(buff.tags ?? []))
          .map((buff) => buff.key)
          .filter((key): key is string => Boolean(key)),
      ),
    ]
    expect(yellowKeys.length).toBeGreaterThanOrEqual(2)
    const listed = excluded.candidates[0].buffs?.find((buff) => buff.key === effectBuffKey(g6!))
    expect(listed).toBeDefined()
    expect(listed?.tags?.some((tag) => tag.kind === 'permanent')).toBe(true)
    const restored = optimize(
      dataset,
      request({ includeConditionalBuffs: true, fullCoverageBuffKeys: yellowKeys }),
    )
    expect(restored.candidates[0].score).toBeCloseTo(legacy.candidates[0].score, 3)
  }, 30_000)

  it('gates hand-written team buffs and restores selected ones', () => {
    const hanYouyou = character('101003')
    const raw = characterStats(hanYouyou, 1, 100, 'max')
    const views = providedBuffViews(dataset, hanYouyou, finalStats(raw), { grade: 1 })
    const vuln = views.find((view) => view.source.includes('谜图指向'))
    expect(vuln?.tags?.some((tag) => tag.kind === 'conditional')).toBe(true)
    expect(vuln?.key).toBeTruthy()
    const candidate = { rawStats: Array.from(raw), soulId: null, score: 0 } as Candidate
    const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
      characterId: hanYouyou.id,
      grade: 1,
      soulId: null,
      level: 100,
      mode: 'max',
      ...extra,
    })
    const damage = (extra: Partial<OptimizeRequest> = {}) =>
      teamDamage([{ request: request(extra), character: hanYouyou, candidate }], dataset)
    const legacy = damage()
    const excluded = damage({ includeConditionalBuffs: false })
    const noneSelected = damage({ includeConditionalBuffs: true, fullCoverageBuffKeys: [] })
    const selected = damage({
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [vuln!.key!],
    })
    expect(excluded).toBeLessThan(legacy)
    expect(noneSelected).toBeCloseTo(excluded, 6)
    expect(selected).toBeCloseTo(legacy, 6)
  })

  it('gates whole-team solve results and restores a selected team buff', () => {
    const request = (extra: Partial<OptimizeRequest> = {}): OptimizeRequest => ({
      characterId: '101003',
      grade: 1,
      soulId: null,
      level: 100,
      mode: 'max',
      ...extra,
    })
    const legacy = solveTeam(dataset, [request()])
    const excluded = solveTeam(dataset, [request({ includeConditionalBuffs: false })])
    expect(excluded.solutions[0].damage).toBeLessThan(legacy.solutions[0].damage)
    const yellow = legacy.members[0].providedBuffs.filter((view) =>
      hasDefaultNonFullCoverageTag(view.tags ?? []),
    )
    expect(yellow.length).toBeGreaterThan(0)
    const restored = solveTeam(dataset, [
      request({
        includeConditionalBuffs: true,
        fullCoverageBuffKeys: yellow.map((view) => view.key!),
      }),
    ])
    expect(restored.solutions[0].damage).toBeCloseTo(legacy.solutions[0].damage, 3)
  })

  it('counts a selected break-short buff at full coverage', () => {
    const shortDataset = structuredClone(dataset)
    const shortSoul = shortDataset.souls.find((entry) => entry.id === '10238')
    expect(shortSoul).toBeDefined()
    for (const grade of shortSoul!.grades) {
      for (const effect of grade.effects) {
        effect.text = effect.text?.replace('持续24秒', '持续5秒')
      }
    }
    const hero = character('111001')
    const effect = shortSoul!.grades[0].effects[0]
    const key = effectBuffKey(effect)
    const legacy = soulStats(shortSoul!, 100, 'max', hero, 0, true)
    const excluded = soulStats(shortSoul!, 100, 'max', hero, 0, true, {
      include: false,
      fullCoverage: new Set(),
    })
    const selected = soulStats(shortSoul!, 100, 'max', hero, 0, true, {
      include: true,
      fullCoverage: new Set([key]),
    })
    expect(legacy[IDX['1001']]).toBeCloseTo(15 * (5 / 11), 6)
    expect(excluded[IDX['1001']]).toBeCloseTo(0, 6)
    expect(selected[IDX['1001']]).toBeCloseTo(15, 6)
  })

  it('builds the conditional buff list from character, soul and grade only', () => {
    const mi = character('107002')
    const soulId = mi.signatureSoulId ?? null
    const soulEntry = soulId ? soul(soulId) : null
    const level = 100
    const skillLevels = skillLevelsAtRank(mi, level, 12)
    const intrinsic = characterIntrinsicBuffs(
      dataset,
      mi,
      soulEntry,
      6,
      0,
      'max',
      false,
      skillLevels,
    )
    const preview = providedBuffViews(
      dataset,
      mi,
      finalStats(fixedStats(mi, soulEntry, 6, level, 'max', 0, 12, false)),
      { grade: 6, soulId, soulStar: 0, skillLevels },
    )
    const yellowKeys = (buffs: Array<{ key?: string; tags?: BuffTag[] }>) =>
      buffs
        .filter((buff) => buff.key && hasDefaultNonFullCoverageTag(buff.tags ?? []))
        .map((buff) => buff.key!)
    const keys = new Set([...yellowKeys(intrinsic), ...yellowKeys(preview)])
    expect(keys.size).toBeGreaterThan(0)
    // Grade-only team effects (米砂 G4/G6 木/风增幅, G2 易伤) come from the
    // preview provided views, which use only character/soul/grade stats.
    const g4 = preview.filter(
      (view) =>
        view.key &&
        hasDefaultNonFullCoverageTag(view.tags ?? []) &&
        view.source.includes('树冠于风语'),
    )
    expect(g4).toHaveLength(2)
    for (const view of g4) expect(keys.has(view.key!)).toBe(true)
    // Equipment affixes and set effects are deliberately not part of the list.
    const entryKey = effectBuffKey(dataset.entryTables.find((table) => table.id === '1024')!.levels[2].effects[0])
    const setKey = effectBuffKey(
      dataset.sets.find((set) => set.id === '12')!.effects.find((bundle) => bundle.pieces === 4)!.effects[0],
    )
    expect(keys.has(entryKey)).toBe(false)
    expect(keys.has(setKey)).toBe(false)
  })

  it('keeps stat-scaled profile keys stable between preview and solved stats', () => {
    const katelu = character('108005')
    const soulId = katelu.signatureSoulId ?? null
    const preview = providedBuffViews(
      dataset,
      katelu,
      finalStats(characterStats(katelu, 6, 100, 'max')),
      { grade: 6, soulId, soulStar: 0 },
    )
    const solved = optimize(dataset, {
      characterId: katelu.id,
      grade: 6,
      soulId,
      soulStar: 0,
      level: 100,
      mode: 'max',
      includeConditionalBuffs: false,
    })
    const candidate = solved.candidates[0]
    const solvedViews = providedBuffViews(dataset, katelu, candidate.stats, {
      grade: 6,
      soulId: candidate.soulId ?? soulId,
      soulStar: candidate.soulStar ?? 0,
      sets: candidate.equippedSets,
      skillLevels: candidate.skillLevels,
    })
    const previewAttack = preview.find((view) => view.label === '攻击')
    const solvedAttack = solvedViews.find((view) => view.label === '攻击')
    expect(previewAttack && solvedAttack).toBeTruthy()
    expect(previewAttack!.value).not.toBe(solvedAttack!.value)
    expect(previewAttack!.key).toBe(solvedAttack!.key)
  }, 30_000)

  it('gives the two elements of a profile buff distinct selectable keys', () => {
    const mi = character('107002')
    const views = providedBuffViews(
      dataset,
      mi,
      finalStats(characterStats(mi, 6, 100, 'max')),
      { grade: 6 },
    )
    const g4 = views.filter((view) => view.source.includes('树冠于风语'))
    expect(g4).toHaveLength(2)
    expect(new Set(g4.map((view) => view.key)).size).toBe(2)
  })

  it('applies a selected break-short team buff at full coverage to teammates', () => {
    const shortDataset = structuredClone(dataset)
    const shortSoul = shortDataset.souls.find((entry) => entry.id === '10238')!
    for (const grade of shortSoul.grades) {
      for (const effect of grade.effects) {
        effect.text = effect.text?.replace('持续24秒', '持续5秒')
      }
    }
    const holder = shortDataset.characters.find((entry) => entry.id === '101003')!
    const teammate = shortDataset.characters.find((entry) => entry.id === '101008')!
    const breakKey = effectBuffKey(shortSoul.grades[0].effects[0])
    // Keep the carrier's raw stats on the legacy (6.82%) values, so the only
    // change under test is the team op delta applied to the teammate.
    const rawHolder = fixedStats(holder, shortSoul, 0, 100, 'max', 0, 12, true)
    const holderCandidate = {
      rawStats: Array.from(rawHolder),
      soulId: '10238',
      soulStar: 0,
      score: 0,
    } as Candidate
    const teammateCandidate = {
      rawStats: Array.from(characterStats(teammate, 0, 100, 'max')),
      soulId: null,
      score: 0,
    } as Candidate
    const build = (extra: Partial<OptimizeRequest>) =>
      teamDamage(
        [
          {
            request: {
              characterId: holder.id,
              grade: 0,
              soulId: '10238',
              soulStar: 0,
              level: 100,
              mode: 'max',
              breakBurst: true,
              ...extra,
            },
            character: holder,
            candidate: holderCandidate,
          },
          {
            request: {
              characterId: teammate.id,
              grade: 0,
              soulId: null,
              level: 100,
              mode: 'max',
              breakBurst: true,
              includeConditionalBuffs: false,
            },
            character: teammate,
            candidate: teammateCandidate,
          },
        ],
        shortDataset,
      )
    const legacy = build({})
    const selected = build({
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [breakKey],
    })
    // With 100% coverage the teammate receives 15% attack instead of 6.82%.
    expect(selected).toBeGreaterThan(legacy)
  })

  it('lets a selected shared-set copy count even if the first wearer excluded it', () => {
    const set = dataset.sets.find((entry) => entry.id === '12')!
    const bundle = set.effects.find((entry) => entry.pieces === 4)!
    const setKey = effectBuffKey(bundle.effects[0])
    const first = character('101003')
    const second = character('101008')
    const equippedSets = [{ setId: set.id, name: set.name, pieces: 4 }]
    const candidate = (raw: Float64Array): Candidate =>
      ({
        rawStats: Array.from(raw),
        soulId: null,
        score: 0,
        equippedSets,
      }) as Candidate
    const request = (
      id: string,
      extra: Partial<OptimizeRequest> = {},
    ): OptimizeRequest => ({
      characterId: id,
      grade: 0,
      soulId: null,
      level: 100,
      mode: 'max',
      includeConditionalBuffs: true,
      fullCoverageBuffKeys: [],
      ...extra,
    })
    const run = (selected: boolean) =>
      teamDamage(
        [
          {
            request: request(first.id),
            character: first,
            candidate: candidate(characterStats(first, 0, 100, 'max')),
          },
          {
            request: request(
              second.id,
              selected ? { fullCoverageBuffKeys: [setKey] } : {},
            ),
            character: second,
            candidate: candidate(characterStats(second, 0, 100, 'max')),
          },
        ],
        dataset,
      )
    expect(run(true)).toBeGreaterThan(run(false))
  })
})

describe('stance break burst', () => {
  it('applies the 1.5x break damage multiplier when enabled', () => {
    const hero = character('101003')
    const stats = characterStats(hero, 0, 100, 'max')
    expect(scoreFast(stats, hero, 100, 100, true)).toBeCloseTo(
      scoreFast(stats, hero, 100, 100, false) * 1.5,
      6,
    )
    const combo = hero.combos![0]
    const normal = comboDamage(stats, hero, 100, combo, 12)
    const burst = comboDamage(stats, hero, 100, combo, 12, [], 100, true)
    expect(burst.baseDamage).toBeCloseTo(normal.baseDamage * 1.5, 6)
    expect(burst.breakBurst).toBe(true)
    expect(normal.breakBurst).toBe(false)
  })

  it('includes break-conditioned buffs with an 11-second coverage window', () => {
    const hero = character('101003')
    const breakSoul = soul('10238')
    const off = soulStats(breakSoul, 100, 'max', hero, 0, false)
    const on = soulStats(breakSoul, 100, 'max', hero, 0, true)
    expect(off[IDX['1001']]).toBeCloseTo(0, 5)
    expect(on[IDX['1001']]).toBeCloseTo(15, 5)
    const effect = breakSoul.grades[0].effects[0]
    expect(breakWindowCoverage(effect)).toBe(1)
    expect(breakWindowCoverage({ ...effect, text: '全队攻击力提高15%，持续5秒' })).toBeCloseTo(
      5 / 11,
      6,
    )
  })

  it('uses full break coverage for skill details while equipment keeps coverage', () => {
    const shortDataset = structuredClone(dataset)
    const shortSoul = shortDataset.souls.find((entry) => entry.id === '10238')
    expect(shortSoul).toBeDefined()
    for (const grade of shortSoul!.grades) {
      for (const effect of grade.effects) {
        effect.text = effect.text?.replace('持续24秒', '持续5秒')
      }
    }
    const result = optimize(shortDataset, {
      characterId: '111001',
      grade: 0,
      soulId: '10238',
      soulStar: 0,
      level: 100,
      mode: 'max',
      breakBurst: true,
    })
    const candidate = result.candidates[0]
    const discounted = candidate.buffs?.find((buff) => buff.source.includes('破坏大王'))
    const full = candidate.comboBuffs?.find((buff) => buff.source.includes('破坏大王'))
    expect(discounted?.value).toBe('6.82%')
    expect(full?.value).toBe('15%')
    expect(candidate.comboRawStats).toBeDefined()
    expect(
      (candidate.comboRawStats?.[IDX['1001']] ?? 0) -
        (candidate.rawStats?.[IDX['1001']] ?? 0),
    ).toBeCloseTo(15 * (1 - 5 / 11), 5)
  }, 60_000)

  it('uses full break coverage for team skill details while team cards keep coverage', () => {
    const shortDataset = structuredClone(dataset)
    const shortSoul = shortDataset.souls.find((entry) => entry.id === '10238')
    expect(shortSoul).toBeDefined()
    for (const grade of shortSoul!.grades) {
      for (const effect of grade.effects) {
        effect.text = effect.text?.replace('持续24秒', '持续5秒')
      }
    }
    const solved = solveTeam(shortDataset, [
      {
        characterId: '111001',
        grade: 0,
        soulId: '10238',
        soulStar: 0,
        level: 100,
        mode: 'max',
        breakBurst: true,
      },
      {
        characterId: '101003',
        grade: 0,
        soulId: null,
        level: 100,
        mode: 'max',
        breakBurst: true,
      },
    ])
    const target = solved.solutions[0].members[1]
    const card = target.teamBuffs.find(
      (view) => view.source.includes('破坏大王') && view.label.includes('攻击'),
    )
    const skill = target.candidate.combos[0].teamBuffs?.find(
      (view) => view.source.includes('破坏大王') && view.label.includes('攻击'),
    )
    expect(card?.value).toBe('6.82%')
    expect(skill?.value).toBe('15%')
    expect(
      (target.candidate.comboRawStats?.[IDX['1001']] ?? 0) -
        (target.candidate.rawStats?.[IDX['1001']] ?? 0),
    ).toBeCloseTo(15 * (1 - 5 / 11), 5)
  }, 60_000)

  it('keeps break buffs listed while gating their team contribution', () => {
    const pepe = character('101008')
    const hanYouyou = character('101003')
    const pepeRaw = characterStats(pepe, 6, 100, 'max')
    const hanYouyouRaw = characterStats(hanYouyou, 6, 100, 'max')
    const fake = (raw: Float64Array, soulId: string | null = null): Candidate =>
      ({ rawStats: Array.from(raw), soulId, score: 0 } as Candidate)
    const request = (id: string, breakBurst = false): OptimizeRequest => ({
      characterId: id,
      grade: 6,
      soulId: null,
      level: 100,
      mode: 'max',
      breakBurst,
    })
    const damage = (breakBurst: boolean, breakSoul: boolean) =>
      teamDamage(
        [
          {
            request: request(pepe.id, breakBurst),
            character: pepe,
            candidate: fake(pepeRaw),
          },
          {
            request: request(hanYouyou.id, false),
            character: hanYouyou,
            candidate: fake(hanYouyouRaw, breakSoul ? '10238' : null),
          },
        ],
        dataset,
      )
    expect(damage(false, true)).toBeCloseTo(damage(false, false), 8)
    expect(damage(true, true)).toBeGreaterThan(damage(true, false))

    const views = providedBuffViews(dataset, hanYouyou, finalStats(hanYouyouRaw), {
      soulId: '10238',
      soulStar: 0,
    })
    const breakView = views.find((view) =>
      view.tags?.some((tag) => tag.kind === 'break'),
    )
    expect(breakView).toBeDefined()
    expect(breakView?.value).toBe('15%')
  })
})

describe('three-stage panel', () => {
  it('applies out-of-combat percent before in-combat percent', () => {
    const stats = newStats()
    stats[IDX['1']] = 100
    stats[IDX['11001']] = 100
    stats[IDX['1001']] = 50
    expect(finalStats(stats).atk).toBeCloseTo(300, 5)
  })

  it('moves equipment main ATK% into the out-of-combat pool', () => {
    const item = dataset.equipment.find((entry) => entry.id === '1460311')
    expect(item).toBeDefined()
    const stats = equipmentMainStats(item!)
    expect(stats[IDX['11001']]).toBeCloseTo(30, 5)
    expect(stats[IDX['1001']]).toBeCloseTo(0, 5)
  })
})

describe('healing team set', () => {
  it('propagates the healed-target attack buff and marks it sustainable', () => {
    const luruka = character('108002')
    const stats = finalStats(characterStats(luruka, 6, 100, 'max'))
    const views = providedBuffViews(dataset, luruka, stats, {
      grade: 6,
      sets: [{ setId: '15', pieces: 4 }],
    })
    const buff = views.find(
      (entry) => entry.label === '攻击%' && entry.value === '15%' && entry.source.includes('愈伤'),
    )
    expect(buff).toBeDefined()
    expect(buff?.tags?.some((tag) => tag.label === '可永续')).toBe(true)
  })

  it('drops healing-triggered buffs when the character and soul cannot heal', () => {
    const nonHealer = character('101003')
    const stats = finalStats(characterStats(nonHealer, 6, 100, 'max'))
    const sets = [{ setId: '15', pieces: 4 }]
    const plain = supportOps(dataset, nonHealer, stats, { grade: 6, soulId: null, sets })
    expect(plain.some((op) => op.source?.includes('愈伤'))).toBe(false)

    const healingTriggerSoul = supportOps(dataset, nonHealer, stats, {
      grade: 6,
      soulId: '10132',
      soulStar: 4,
      sets,
    })
    expect(healingTriggerSoul.some((op) => op.source?.includes('愈伤'))).toBe(false)
    expect(healingTriggerSoul.some((op) => op.source?.includes('暗中观察'))).toBe(false)

    const healingSoul = supportOps(dataset, nonHealer, stats, {
      grade: 6,
      soulId: '10107',
      soulStar: 4,
      sets,
    })
    expect(healingSoul.some((op) => op.source?.includes('愈伤'))).toBe(true)
    expect(healingSoul.some((op) => op.source?.includes('药草大丰收'))).toBe(true)
  })
})
