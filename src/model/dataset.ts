import type { Dataset } from './types'
import { validateDataset } from './datasetValidation'

const MAX_DATASET_BYTES = 4 * 1024 * 1024
const FETCH_TIMEOUT_MS = 30_000

let cached: Promise<Dataset> | null = null

async function readJsonLimited(response: Response): Promise<unknown> {
  const declared = response.headers.get('Content-Length')
  if (declared !== null) {
    const size = Number(declared)
    if (!Number.isFinite(size) || size < 0) throw new Error('响应头中的文件大小无效')
    if (size > MAX_DATASET_BYTES) throw new Error('数据文件超过大小限制')
  }
  if (!response.body) {
    const data = await response.arrayBuffer()
    if (data.byteLength > MAX_DATASET_BYTES) throw new Error('数据文件超过大小限制')
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data))
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > MAX_DATASET_BYTES) {
        await reader.cancel()
        throw new Error('数据文件超过大小限制')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  return JSON.parse(text) as unknown
}

async function fetchDataset(): Promise<Dataset> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/dataset.json`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`数据加载失败：HTTP ${response.status}`)
    const value = await readJsonLimited(response)
    try {
      return validateDataset(value)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`数据校验失败：${message}`)
    }
  } finally {
    clearTimeout(timer)
  }
}

export function loadDataset(): Promise<Dataset> {
  if (!cached) {
    cached = fetchDataset().catch((error: unknown) => {
      cached = null
      throw error
    })
  }
  return cached
}
