/// <reference lib="webworker" />

import { loadDataset } from '../model/dataset'
import { optimize } from '../model/optimize'
import { validateSolveMessage } from '../model/requestValidation'
import { solveTeam } from '../model/team'

const worker = self as unknown as DedicatedWorkerGlobalScope
const datasetPromise = loadDataset()

function safeSeq(value: unknown): number | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const seq = (value as Record<string, unknown>).seq
  return typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0 ? seq : undefined
}

worker.onmessage = async (event: MessageEvent<unknown>) => {
  const seq = safeSeq(event.data)
  try {
    const message = validateSolveMessage(event.data)
    const dataset = await datasetPromise
    if ('members' in message) {
      const result = solveTeam(
        dataset,
        message.members,
        (slot, done, total) => {
          worker.postMessage({
            type: 'team-progress',
            slot,
            done,
            total,
            seq: message.seq,
          })
        },
        message.customRotation,
      )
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
      ...(seq === undefined ? {} : { seq }),
    })
  }
}
