/// <reference lib="webworker" />

import { loadDataset } from '../model/dataset'
import { optimize } from '../model/optimize'
import type { OptimizeRequest } from '../model/types'

const worker = self as unknown as DedicatedWorkerGlobalScope
const datasetPromise = loadDataset()

worker.onmessage = async (event: MessageEvent<OptimizeRequest>) => {
  const request = event.data
  try {
    const dataset = await datasetPromise
    const result = optimize(dataset, request, (done, total) => {
      worker.postMessage({ type: 'progress', done, total, seq: request.seq })
    })
    worker.postMessage({ type: 'result', result, seq: request.seq })
  } catch (error) {
    worker.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
      seq: request.seq,
    })
  }
}
