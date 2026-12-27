import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset } from './types'
import {
  ROTATION_FORM_AUDIT,
  ROTATION_FORM_AUDIT_SUMMARY,
} from './rotationFormData'

const dataset = datasetJson as unknown as Dataset

describe('rotation form audit data', () => {
  it('records all 24 characters and 294 forms with their modeled status', () => {
    expect(Object.keys(ROTATION_FORM_AUDIT).sort()).toEqual(
      dataset.characters.map((character) => character.id).sort(),
    )
    expect(ROTATION_FORM_AUDIT_SUMMARY.forms).toBe(294)
    expect(ROTATION_FORM_AUDIT_SUMMARY.counts).toMatchObject({
      modeled: 96,
      modeled_approx: 30,
      not_modeled: 41,
      manual_only: 127,
    })
    expect(ROTATION_FORM_AUDIT_SUMMARY.unusedCombos).toEqual([
      '103002-normal-enhanced',
      '107003-heavy-第三型',
    ])
    const forms = Object.values(ROTATION_FORM_AUDIT).flat()
    expect(forms).toHaveLength(294)
    expect(forms.filter((form) => form.derivedFrom !== null)).toHaveLength(57)
    for (const form of forms) {
      expect(form.id.length).toBeGreaterThan(0)
      expect(form.triggerInput.length).toBeGreaterThan(0)
    }
    expect(ROTATION_FORM_AUDIT['101010']).toHaveLength(15)
  })
})
