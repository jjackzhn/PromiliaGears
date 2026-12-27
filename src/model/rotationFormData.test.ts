import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset } from './types'
import {
  ROTATION_FORM_AUDIT,
  ROTATION_FORM_AUDIT_SUMMARY,
} from './rotationFormData'

const dataset = datasetJson as unknown as Dataset

describe('rotation form audit data', () => {
  it('records all 24 characters and 296 forms with their modeled status', () => {
    expect(Object.keys(ROTATION_FORM_AUDIT).sort()).toEqual(
      dataset.characters.map((character) => character.id).sort(),
    )
    expect(ROTATION_FORM_AUDIT_SUMMARY.forms).toBe(296)
    expect(ROTATION_FORM_AUDIT_SUMMARY.counts).toMatchObject({
      modeled: 118,
      modeled_approx: 35,
      not_modeled: 16,
      manual_only: 127,
    })
    expect(ROTATION_FORM_AUDIT_SUMMARY.unusedCombos).toEqual(['101003-heavy', '103002-normal-enhanced'])
    const forms = Object.values(ROTATION_FORM_AUDIT).flat()
    expect(forms).toHaveLength(296)
    expect(forms.filter((form) => form.derivedFrom !== null)).toHaveLength(59)
    for (const form of forms) {
      expect(form.id.length).toBeGreaterThan(0)
      expect(form.triggerInput.length).toBeGreaterThan(0)
    }
    expect(ROTATION_FORM_AUDIT['101010']).toHaveLength(15)
  })
})
