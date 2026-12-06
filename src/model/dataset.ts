import type { Dataset } from './types'

let cached: Promise<Dataset> | null = null

export function loadDataset(): Promise<Dataset> {
  if (!cached) {
    cached = fetch(`${import.meta.env.BASE_URL}data/dataset.json`).then((response) => {
      if (!response.ok) throw new Error(`数据加载失败：HTTP ${response.status}`)
      return response.json() as Promise<Dataset>
    })
  }
  return cached
}
