import { describe, expect, it } from 'vitest'
import datasetJson from '../../public/data/dataset.json'
import type { Dataset } from './types'
import { ROTATION_RESOURCE_CLASSES } from './rotationResourceData'

const dataset = datasetJson as unknown as Dataset

describe('rotation resource classification', () => {
  it('records the classified exclusive resources for every character', () => {
    expect(Object.keys(ROTATION_RESOURCE_CLASSES).sort()).toEqual(
      dataset.characters.map((character) => character.id).sort(),
    )
    const resources = Object.values(ROTATION_RESOURCE_CLASSES).flat()
    expect(resources).toHaveLength(78)
    expect(new Set(resources.map((resource) => resource.type))).toEqual(
      new Set(['A', 'B', 'C', 'D']),
    )
    for (const resource of resources) {
      expect(resource.name.length).toBeGreaterThan(0)
      expect(resource.kind.length).toBeGreaterThan(0)
    }
    expect(ROTATION_RESOURCE_CLASSES['101010'].map((resource) => resource.name)).toEqual([
      '缘结值',
      '与君结缘',
      '玉未央（天赋层数）',
    ])
  })
})
