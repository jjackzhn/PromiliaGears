import { describe, expect, it } from 'vitest'
import actionDataJson from '../../public/data/actiondata.json'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset } from './types'

const actionData = actionDataJson as unknown as {
  schema: string
  meta: { source: string; sourceVersion: string; fetchedAt?: string }
  constants: Record<string, number>
  roster: Record<
    string,
    {
      id: string
      name: string
      eCooldown?: {
        seconds: number
        maxCharges: number
        initialCharges: number
        secondCast?: {
          state: string
          grantKinds: string[]
          durationSeconds: number
          windowSeconds: number
        }
      }
      forms?: Array<{ id: string; comboId?: string | null }>
    }
  >
  hitFrames: Record<string, number[]>
  actualNormal: Record<string, Array<{ multipliers: number[]; hitCount: number; hitParts: unknown[] }>>
  actualHeavyStages: Record<string, Array<Record<string, unknown>>>
  exactFormCombos: Record<string, { baseId: string; multipliers: number[]; hitCount: number; hitParts: unknown[] }>
  approximateForms: Record<string, { baseId: string; lv12: number; hitCount: number; name: string }>
}
const dataset = datasetJson as unknown as Dataset

describe('public actiondata.json contract', () => {
  it('matches the dataset source version and covers all characters with one roster each', () => {
    expect(actionData.schema).toBe('promilia-gears/actiondata/1')
    expect(actionData.meta.source).toBe(dataset.meta.source)
    expect(actionData.meta.sourceVersion).toBe(dataset.meta.sourceVersion)
    expect(Object.keys(actionData.roster).sort()).toEqual(
      dataset.characters.map((character) => character.id).sort(),
    )
    for (const character of dataset.characters) {
      expect(actionData.roster[character.id].id).toBe(character.id)
      expect(actionData.roster[character.id].name).toBeTruthy()
    }
  })

  it('deduplicates stage multipliers that already exist as dataset combos', () => {
    // 104001 uses the five dataset -normal-N combos directly.
    expect(actionData.actualNormal['104001']).toBeUndefined()
    for (const [id, stages] of Object.entries(actionData.actualNormal)) {
      const character = dataset.characters.find((entry) => entry.id === id)
      expect(character, id).toBeTruthy()
      expect(stages.length).toBeGreaterThan(0)
    }

    const refs: Record<string, string> = {}
    for (const [id, stages] of Object.entries(actionData.actualHeavyStages)) {
      for (const [index, stage] of stages.entries()) {
        if (typeof stage.datasetCombo === 'string') {
          refs[`${id}#${index + 1}`] = stage.datasetCombo
          const combo = dataset.characters
            .find((entry) => entry.id === id)
            ?.combos?.find((entry) => entry.id === stage.datasetCombo)
          expect(combo, `${id}#${index + 1}`).toBeTruthy()
        } else {
          expect(Array.isArray(stage.multipliers)).toBe(true)
        }
      }
    }
    expect(refs).toEqual({
      '104001#2': '104001-heavy',
      '108002#1': '108002-heavy',
      '108003#3': '108003-heavy',
      '199003#1': '199003-heavy',
    })
    const minamotoNormals = dataset.characters
      .find((character) => character.id === '104001')
      ?.combos?.filter((combo) => /^104001-normal-[1-5]$/.test(combo.id))
    expect(minamotoNormals).toHaveLength(5)
  })

  it('keeps exact and approximated forms disjoint and all form references resolvable', () => {
    const exact = new Set(Object.keys(actionData.exactFormCombos))
    for (const id of Object.keys(actionData.approximateForms)) {
      expect(exact.has(id)).toBe(false)
    }
    const knownDatasetCombos = new Set(
      dataset.characters.flatMap((character) => (character.combos ?? []).map((combo) => combo.id)),
    )
    const knownFormRefs = new Set([...knownDatasetCombos, ...exact, ...Object.keys(actionData.approximateForms)])
    for (const [formId, form] of Object.entries(actionData.exactFormCombos)) {
      expect(form.hitParts.length, formId).toBeGreaterThan(0)
      expect(form.multipliers).toHaveLength(12)
      expect(knownDatasetCombos.has(form.baseId), formId).toBe(true)
    }
    for (const [formId, form] of Object.entries(actionData.approximateForms)) {
      expect(knownDatasetCombos.has(form.baseId), formId).toBe(true)
    }
    for (const forms of Object.values(actionData.roster)) {
      for (const form of forms.forms ?? []) {
        if (!form.comboId) continue
        expect(knownFormRefs.has(form.comboId), form.id).toBe(true)
      }
    }
  })

  it('carries a positive constant for every timeline cooldown and resource cap', () => {
    for (const key of [
      'breakWindowSeconds',
      'switchCooldownFrames',
      'dodgeMaxCharges',
      'dodgeCooldownFrames',
      'dodgeChainFrames',
      'markCap',
      'pursuitStackCap',
      'pursuitDamagePerStack',
    ]) {
      expect(actionData.constants[key], key).toBeGreaterThan(0)
    }
    expect(actionData.hitFrames).toBeTruthy()
  })

  it('records 星鸣技 cooldown and charge data for every character', () => {
    for (const [id, character] of Object.entries(actionData.roster)) {
      const cooldown = character.eCooldown
      expect(cooldown, id).toBeTruthy()
      expect(cooldown!.seconds, id).toBeGreaterThan(0)
      expect(cooldown!.maxCharges, id).toBeGreaterThanOrEqual(1)
      expect(cooldown!.initialCharges, id).toBe(cooldown!.maxCharges)
    }
    expect(actionData.roster['108002'].eCooldown).toMatchObject({
      seconds: 24,
      maxCharges: 2,
      initialCharges: 2,
    })
    expect(actionData.roster['109001'].eCooldown).toMatchObject({
      seconds: 15,
      maxCharges: 2,
      initialCharges: 2,
    })
    expect(actionData.roster['199008'].eCooldown?.secondCast).toMatchObject({
      state: '喵喵连击',
      grantKinds: ['z', 'r'],
      durationSeconds: 10,
      grade1DurationSeconds: 24,
      windowSeconds: 10,
    })
    expect(actionData.roster['199003'].eCooldown?.seconds).toBe(16)
    expect(actionData.roster['104001'].eCooldown?.seconds).toBe(10)
  })
})
