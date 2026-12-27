import type { OptimizeMode, OptimizeRequest, TeamSolveRequest } from './types'

/** Defensive validation for messages received by the solver Web Worker. */
export class RequestValidationError extends Error {
  readonly path: string

  constructor(path: string, message: string) {
    super(`${path}: ${message}`)
    this.name = 'RequestValidationError'
    this.path = path
  }
}

type Obj = Record<string, unknown>

const MAX_MEMBERS = 3
const MODES: readonly OptimizeMode[] = ['max', 'stable']

function fail(path: string, message: string): never {
  throw new RequestValidationError(path, message)
}

function object(value: unknown, path: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, 'expected an object')
  }
  return value as Obj
}

function text(value: unknown, path: string, min: number, max: number): string {
  if (typeof value !== 'string' || value.length < min || value.length > max) {
    fail(path, `expected a string of length ${min}-${max}`)
  }
  return value
}

function finite(
  value: unknown,
  path: string,
  min: number,
  max: number,
  integer = false,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'expected a finite number')
  if (integer && !Number.isInteger(value)) fail(path, 'expected an integer')
  if (value < min || value > max) fail(path, `number outside [${min}, ${max}]`)
  return value
}

function optionalFinite(
  value: unknown,
  path: string,
  min: number,
  max: number,
  integer = false,
): number | undefined {
  if (value === undefined) return undefined
  return finite(value, path, min, max, integer)
}

export function validateOptimizeRequest(value: unknown): OptimizeRequest {
  const source = object(value, 'request')
  const characterId = text(source.characterId, 'request.characterId', 1, 64)
  const grade = finite(source.grade, 'request.grade', 0, 6, true)
  let soulId: string | null
  if (source.soulId === null) {
    soulId = null
  } else {
    soulId = text(source.soulId, 'request.soulId', 1, 64)
  }
  const level = finite(source.level, 'request.level', 1, 100)
  if (typeof source.mode !== 'string' || !MODES.includes(source.mode as OptimizeMode)) {
    fail('request.mode', 'expected "max" or "stable"')
  }
  const mode = source.mode as OptimizeMode
  const request: OptimizeRequest = { characterId, grade, soulId, level, mode }

  const soulStar = optionalFinite(source.soulStar, 'request.soulStar', 0, 4, true)
  if (soulStar !== undefined) request.soulStar = soulStar
  const targetLevel = optionalFinite(source.targetLevel, 'request.targetLevel', 1, 1000)
  if (targetLevel !== undefined) request.targetLevel = targetLevel
  const rankLimit = optionalFinite(source.rankLimit, 'request.rankLimit', 1, 12, true)
  if (rankLimit !== undefined) request.rankLimit = rankLimit
  if (source.breakBurst !== undefined) {
    if (typeof source.breakBurst !== 'boolean') fail('request.breakBurst', 'expected a boolean')
    request.breakBurst = source.breakBurst
  }
  if (source.forceFourPiece !== undefined) {
    if (typeof source.forceFourPiece !== 'boolean') {
      fail('request.forceFourPiece', 'expected a boolean')
    }
    request.forceFourPiece = source.forceFourPiece
  }
  if (source.includeConditionalBuffs !== undefined) {
    if (typeof source.includeConditionalBuffs !== 'boolean') {
      fail('request.includeConditionalBuffs', 'expected a boolean')
    }
    request.includeConditionalBuffs = source.includeConditionalBuffs
  }
  if (source.fullCoverageBuffKeys !== undefined) {
    if (!Array.isArray(source.fullCoverageBuffKeys)) {
      fail('request.fullCoverageBuffKeys', 'expected an array')
    }
    if (source.fullCoverageBuffKeys.length > 256) {
      fail('request.fullCoverageBuffKeys', 'expected at most 256 keys')
    }
    request.fullCoverageBuffKeys = source.fullCoverageBuffKeys.map((key, index) =>
      text(key, `request.fullCoverageBuffKeys[${index}]`, 1, 512),
    )
  }
  const seq = optionalFinite(source.seq, 'request.seq', 0, Number.MAX_SAFE_INTEGER, true)
  if (seq !== undefined) request.seq = seq
  return request
}

export function validateSolveMessage(value: unknown): OptimizeRequest | TeamSolveRequest {
  const source = object(value, 'message')
  if ('members' in source) {
    if (!Array.isArray(source.members)) fail('message.members', 'expected an array')
    if (source.members.length < 1 || source.members.length > MAX_MEMBERS) {
      fail('message.members', `expected 1-${MAX_MEMBERS} members`)
    }
    const members = source.members.map((member, index) =>
      validateOptimizeRequestMember(member, `message.members[${index}]`),
    )
    const seq = optionalFinite(source.seq, 'message.seq', 0, Number.MAX_SAFE_INTEGER, true)
    const result: TeamSolveRequest = { members }
    if (source.customRotation !== undefined) {
      result.customRotation = text(source.customRotation, 'message.customRotation', 1, 512)
    }
    if (seq !== undefined) result.seq = seq
    return result
  }
  return validateOptimizeRequest(source)
}

function validateOptimizeRequestMember(value: unknown, path: string): OptimizeRequest {
  try {
    return validateOptimizeRequest(value)
  } catch (error) {
    if (error instanceof RequestValidationError) {
      throw new RequestValidationError(path, error.message)
    }
    throw error
  }
}
