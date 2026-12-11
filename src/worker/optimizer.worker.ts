/// <reference lib="webworker" />

import { loadDataset } from '../model/dataset'
import { optimize } from '../model/optimize'
import { solveTeam } from '../model/team'
import type { OptimizeRequest, TeamSolveRequest } from '../model/types'

const worker = self as unknown as DedicatedWorkerGlobalScope
const datasetPromise = loadDataset()

worker.onmessage = async (event: MessageEvent<OptimizeRequest | TeamSolveRequest>) => {
  const message = event.data
  try {
    const dataset = await datasetPromise
    if ('members' in message) {
      const result = solveTeam(dataset, message.members, (slot, done, total) => {
        worker.postMessage({
          type: 'team-progress',
          slot,
          done,
          total,
          seq: message.seq,
        })
      })
      worker.postMessage({ type: 'team-result', result, seq: message.seq })
      return
    }
    const result = optimize(dataset, message, (done, total) => {
      worker.postMessage({ type: 'progress', done, total, seq: message.seq })
    })
    worker.postMessage({ type: 'result', result, seq: message.seq })
  } catch (error) {
    worker.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
      seq: message.seq,
    })
  }
}
